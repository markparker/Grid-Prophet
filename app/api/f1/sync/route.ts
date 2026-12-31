import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
  fetchRaceResultsDetailed,
  fetchQualifyingResultsDetailed,
  fetchSeasonCalendar,
  fetchSessionDrivers,
  resolveCalendarEntry,
  type F1Fetch,
  type F1CalendarEntry,
} from "@/lib/f1-api"
import {
  scoreRacePrediction,
  scorePolePrediction,
} from "@/lib/scoring"
import { ACTIVE_SEASON } from "@/lib/seasons"

const SEASON = ACTIVE_SEASON

/** Short human-readable explanation of why an upstream fetch produced no usable data. */
function describeFailure(outcome: Extract<F1Fetch<unknown>, { ok: false }>): string {
  switch (outcome.reason) {
    case "http":
      return `upstream HTTP ${outcome.status} — ${outcome.detail}`
    case "network":
      return `upstream unreachable — ${outcome.detail}`
    case "empty":
      return `upstream returned no data — ${outcome.detail}`
    case "mismatch":
      return `wrong race returned — ${outcome.detail}`
  }
}

const NOT_IN_CALENDAR =
  "not present in the upstream season calendar — this race is missing from the feed, so results cannot be sourced from it"

interface StoredRace {
  round: number
  race_name: string
  race_date: string
  status: string
  qualifying_date: string | null
}

/** Our qualifying time may differ from the feed's by this much before it is reported. */
const QUALIFYING_DRIFT_TOLERANCE_MINUTES = 15

/**
 * Compares our stored calendar against the upstream one. Our schedule is a
 * snapshot, and real calendars move: the 2026 Bahrain GP was postponed from
 * April and rerun in Malaysia in October, which left our row pointing at a
 * date six months stale and flagged canceled, so the race vanished from the
 * app. Nothing reported here is applied automatically — a schedule is not
 * worth rewriting from a feed unattended — but drift stops being invisible.
 */
function scheduleDrift(stored: StoredRace[], entries: F1CalendarEntry[]) {
  const drift: Array<{
    round: number | null
    name: string
    issue: string
    ours: string | null
    upstream: string | null
  }> = []

  const matched = new Set<number>()
  for (const race of stored) {
    const entry = resolveCalendarEntry(entries, race.race_date)
    if (entry) {
      matched.add(entry.raceSessionKey)
      if (entry.date && entry.date !== race.race_date) {
        drift.push({
          round: race.round,
          name: race.race_name,
          issue: "race date differs from upstream",
          ours: race.race_date,
          upstream: entry.date,
        })
      }
      if (race.status === "canceled") {
        drift.push({
          round: race.round,
          name: race.race_name,
          issue: "marked canceled here but present in the upstream calendar",
          ours: race.race_date,
          upstream: entry.date,
        })
      }

      // Predictions lock at qualifying, so a wrong time here is not cosmetic:
      // the 2026 Mexico GP was seeded three hours early and locked the league
      // out before qualifying had started.
      if (entry.qualifyingStart && race.qualifying_date) {
        const ours = new Date(race.qualifying_date).getTime()
        const theirs = new Date(entry.qualifyingStart).getTime()
        if (!Number.isNaN(ours) && !Number.isNaN(theirs)) {
          const minutesOff = Math.round((theirs - ours) / 60000)
          if (Math.abs(minutesOff) > QUALIFYING_DRIFT_TOLERANCE_MINUTES) {
            drift.push({
              round: race.round,
              name: race.race_name,
              issue:
                minutesOff > 0
                  ? `predictions lock ${(minutesOff / 60).toFixed(1)}h BEFORE qualifying starts`
                  : `predictions lock ${(-minutesOff / 60).toFixed(1)}h AFTER qualifying starts`,
              ours: race.qualifying_date,
              upstream: entry.qualifyingStart,
            })
          }
        }
      } else if (!race.qualifying_date && entry.qualifyingStart) {
        drift.push({
          round: race.round,
          name: race.race_name,
          issue: "no qualifying time stored, so predictions lock at midnight UTC on race day",
          ours: null,
          upstream: entry.qualifyingStart,
        })
      }
      continue
    }

    // No upstream race within the matching window. Genuinely canceled races
    // are expected to be absent, so only flag ones we still show as scheduled.
    if (race.status !== "canceled") {
      drift.push({
        round: race.round,
        name: race.race_name,
        issue: "scheduled here but absent from the upstream calendar",
        ours: race.race_date,
        upstream: null,
      })
    }
  }

  // Upstream races we have no row for at all, including ones that reappeared
  // on a new date after being postponed.
  for (const entry of entries) {
    if (matched.has(entry.raceSessionKey)) continue
    drift.push({
      round: null,
      name: entry.raceName ?? entry.raceId ?? `upstream session ${entry.raceSessionKey}`,
      issue: "in the upstream calendar but missing from our schedule",
      ours: null,
      upstream: entry.date,
    })
  }

  return drift
}

interface ScheduleRepair {
  round: number
  name: string
  change: string
  from: string | null
  to: string | null
}

/** Strips accents and punctuation so a name becomes one of our driver ids. */
function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

/**
 * Brings our calendar back in line with the upstream one.
 *
 * Applied rather than only reported, because every drift so far has been
 * silent and costly: the Mexico qualifying time was three hours out and locked
 * the league before the session began, and the Las Vegas one was eighteen
 * hours late, which would have let people predict pole after watching it.
 *
 * Dates and session times are corrected, and a race the feed marks cancelled is
 * cancelled here. The reverse is deliberately not automatic: un-cancelling
 * would resurrect a race somebody hid on purpose, so that is reported instead.
 */
async function repairSchedule(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entries: F1CalendarEntry[]
): Promise<ScheduleRepair[]> {
  const { data: races } = await supabase
    .from("races")
    .select("id, round, race_name, race_date, qualifying_date, status")
    .eq("season", SEASON)

  const repairs: ScheduleRepair[] = []
  const toleranceMs = QUALIFYING_DRIFT_TOLERANCE_MINUTES * 60_000

  for (const race of races || []) {
    const entry = resolveCalendarEntry(entries, race.race_date)
    if (!entry) continue

    const patch: Record<string, unknown> = {}

    if (entry.date && entry.date !== race.race_date) {
      patch.race_date = entry.date
      repairs.push({
        round: race.round,
        name: race.race_name,
        change: "race date",
        from: race.race_date,
        to: entry.date,
      })
    }

    if (entry.qualifyingStart) {
      const ours = race.qualifying_date ? new Date(race.qualifying_date).getTime() : null
      const theirs = new Date(entry.qualifyingStart).getTime()
      if (ours === null || Math.abs(theirs - ours) > toleranceMs) {
        patch.qualifying_date = entry.qualifyingStart
        repairs.push({
          round: race.round,
          name: race.race_name,
          change: "qualifying time (predictions lock on this)",
          from: race.qualifying_date,
          to: entry.qualifyingStart,
        })
      }
    }

    if (entry.cancelled && race.status !== "canceled") {
      patch.status = "canceled"
      repairs.push({
        round: race.round,
        name: race.race_name,
        change: "status",
        from: race.status,
        to: "canceled",
      })
    }

    if (Object.keys(patch).length > 0) {
      await supabase.from("races").update(patch).eq("id", race.id)
    }
  }

  return repairs
}

/**
 * Adds any driver who appeared in the session but is missing from our table.
 *
 * race_results.driver_id is a foreign key, so an unknown driver does not just
 * skip a row, it fails the whole race. A mid-season replacement is exactly
 * when that bites: Rafael Camara taking the second Haas seat blocked the
 * Brazilian GP entirely until he was added by hand.
 */
async function ensureDriversExist(
  supabase: Awaited<ReturnType<typeof createClient>>,
  sessionKey: number
): Promise<{ added: string[]; problem?: string }> {
  const session = await fetchSessionDrivers(sessionKey)
  if (!session.ok) return { added: [], problem: describeFailure(session) }

  const { data: existing } = await supabase
    .from("drivers")
    .select("id, short_name, team_id, team_name")

  const known = new Set((existing || []).map((d) => (d.short_name || "").toUpperCase()))

  // Reuse our own team ids where the names line up, so a new driver lands on
  // the same team as their team-mate rather than inventing a second id for it.
  const teams = new Map<string, string>()
  for (const d of existing || []) {
    if (d.team_name && d.team_id) teams.set(slugify(d.team_name), d.team_id)
  }
  const resolveTeamId = (teamName: string | null): string => {
    if (!teamName) return "unknown"
    const slug = slugify(teamName)
    for (const [knownSlug, id] of teams) {
      if (slug === knownSlug || slug.startsWith(knownSlug) || knownSlug.startsWith(slug)) return id
    }
    return slug
  }

  const added: string[] = []
  for (const d of session.drivers) {
    if (known.has(d.acronym.toUpperCase())) continue

    const first = d.firstName ?? d.acronym
    const last = d.lastName ?? d.acronym
    const row = {
      id: slugify(`${first} ${last}`),
      name: first,
      surname: last,
      short_name: d.acronym.toUpperCase(),
      number: d.driverNumber,
      team_id: resolveTeamId(d.teamName),
      team_name: d.teamName ?? "Unknown",
      headshot_url: d.headshotUrl,
      seasons: [SEASON],
    }

    const { error } = await supabase.from("drivers").insert(row)
    if (!error) added.push(`${row.short_name} (${row.name} ${row.surname}, #${row.number})`)
  }

  return { added }
}

/**
 * Dry-run probe. Reports exactly what the upstream F1 API returns for every
 * race that is due a sync, plus any drift between our calendar and the
 * upstream one, without writing anything. Use this to tell "results aren't
 * published yet" apart from "the feed is broken" apart from "our schedule
 * is out of date".
 */
export async function GET() {
  const supabase = await createClient()
  const today = new Date().toISOString().split("T")[0]

  const [{ data: pendingRaces }, { data: allRaces }] = await Promise.all([
    supabase
      .from("races")
      .select("*")
      .eq("season", SEASON)
      .lte("race_date", today)
      .eq("results_fetched", false)
      .order("round", { ascending: true }),
    supabase
      .from("races")
      .select("round, race_name, race_date, status, qualifying_date")
      .eq("season", SEASON)
      .order("race_date", { ascending: true }),
  ])

  const calendar = await fetchSeasonCalendar(SEASON)
  if (!calendar.ok) {
    return NextResponse.json(
      { season: SEASON, today, error: `calendar unavailable: ${describeFailure(calendar)}` },
      { status: 502 }
    )
  }

  const drift = scheduleDrift((allRaces as StoredRace[]) || [], calendar.entries)

  const probes = []
  for (const race of pendingRaces || []) {
    const entry = resolveCalendarEntry(calendar.entries, race.race_date)
    if (!entry) {
      probes.push({
        round: race.round,
        name: race.race_name,
        raceDate: race.race_date,
        upstreamSession: null,
        problem: NOT_IN_CALENDAR,
      })
      continue
    }

    const [raceOutcome, qualyOutcome] = await Promise.all([
      fetchRaceResultsDetailed(entry, race.race_date),
      fetchQualifyingResultsDetailed(entry, race.race_date),
    ])
    probes.push({
      round: race.round,
      name: race.race_name,
      raceDate: race.race_date,
      upstreamSession: entry.raceSessionKey,
      race: raceOutcome.ok
        ? { ok: true, count: raceOutcome.data.length }
        : { ok: false, problem: describeFailure(raceOutcome) },
      qualifying: qualyOutcome.ok
        ? { ok: true, count: qualyOutcome.data.length }
        : { ok: false, problem: describeFailure(qualyOutcome) },
    })
  }

  return NextResponse.json({
    season: SEASON,
    today,
    upstreamRaces: calendar.entries.length,
    scheduleDrift: drift,
    pending: probes.length,
    probes,
  })
}

export async function POST() {
  const supabase = await createClient()

  const today = new Date().toISOString().split("T")[0]

  const calendar = await fetchSeasonCalendar(SEASON)
  if (!calendar.ok) {
    return NextResponse.json(
      {
        message: `Could not load the upstream season calendar: ${describeFailure(calendar)}`,
        synced: 0,
        repaired: [],
        checked: [],
        today,
      },
      { status: 502 }
    )
  }

  // Repair before deciding what is pending: correcting a race date can change
  // which races have been run, and correcting a qualifying time changes when
  // predictions lock, which is the more urgent of the two.
  const repaired = await repairSchedule(supabase, calendar.entries)

  const { data: pendingRaces } = await supabase
    .from("races")
    .select("*")
    .eq("season", SEASON)
    .lte("race_date", today)
    .eq("results_fetched", false)
    .neq("status", "canceled")
    .order("round", { ascending: true })

  if (!pendingRaces || pendingRaces.length === 0) {
    return NextResponse.json({
      message: repaired.length
        ? `No pending races to sync. Repaired ${repaired.length} schedule issue(s).`
        : "No pending races to sync",
      synced: 0,
      repaired,
      checked: [],
      today,
    })
  }

  let synced = 0
  const driversAdded: string[] = []
  const checked: Array<{
    round: number
    name: string
    upstreamSession: number | null
    qualyFetched: boolean
    resultsFetched: boolean
    apiHasResults: boolean
    problem?: string
  }> = []

  for (const race of pendingRaces) {
    let qualyFetchedThisRun = false
    let apiHasResults = false
    let problem: string | undefined

    // Our round numbers do not address the same races upstream — resolve by date.
    const entry = resolveCalendarEntry(calendar.entries, race.race_date)
    if (!entry) {
      checked.push({
        round: race.round,
        name: race.race_name,
        upstreamSession: null,
        qualyFetched: race.qualifying_fetched,
        resultsFetched: false,
        apiHasResults: false,
        problem: NOT_IN_CALENDAR,
      })
      continue
    }

    // Add anyone new on the grid before writing results that reference them.
    const driverCheck = await ensureDriversExist(supabase, entry.raceSessionKey)
    driversAdded.push(...driverCheck.added)
    if (driverCheck.problem) problem = driverCheck.problem

    // Fetch qualifying results
    if (!race.qualifying_fetched) {
      const qualyOutcome = await fetchQualifyingResultsDetailed(entry, race.race_date)
      const qualyResults = qualyOutcome.ok ? qualyOutcome.data : null
      if (qualyResults && qualyResults.length > 0) {
        // Map F1 API driver IDs to our driver IDs
        const { data: drivers } = await supabase.from("drivers").select("id, short_name, surname")
        const driverMap = createDriverMap(drivers || [])

        // Clear first: upserting alone would leave behind rows for drivers that
        // are not in the incoming set, so any stale classification would survive.
        await supabase.from("qualifying_results").delete().eq("race_id", race.id)

        for (const qr of qualyResults) {
          const driverId = driverMap.get(qr.driverId.toLowerCase()) || qr.driverId
          await supabase
            .from("qualifying_results")
            .upsert(
              {
                race_id: race.id,
                driver_id: driverId,
                grid_position: qr.gridPosition,
              },
              { onConflict: "race_id,driver_id" }
            )
        }
        await supabase
          .from("races")
          .update({ qualifying_fetched: true })
          .eq("id", race.id)
        qualyFetchedThisRun = true
      }
    }

    // Fetch race results
    const raceOutcome = await fetchRaceResultsDetailed(entry, race.race_date)
    const raceResults = raceOutcome.ok ? raceOutcome.data : null
    apiHasResults = !!(raceResults && raceResults.length > 0)
    if (!raceOutcome.ok) problem = describeFailure(raceOutcome)

    if (apiHasResults && raceResults) {
      const { data: drivers } = await supabase.from("drivers").select("id, short_name, surname")
      const driverMap = createDriverMap(drivers || [])

      // Clear first, for the same reason as qualifying above.
      await supabase.from("race_results").delete().eq("race_id", race.id)

      for (const rr of raceResults) {
        const driverId = driverMap.get(rr.driverId.toLowerCase()) || rr.driverId
        await supabase
          .from("race_results")
          .upsert(
            {
              race_id: race.id,
              driver_id: driverId,
              position: rr.position,
              points: rr.points,
            },
            { onConflict: "race_id,driver_id" }
          )
      }

      await supabase
        .from("races")
        .update({ results_fetched: true })
        .eq("id", race.id)

      // Now score all predictions for this race
      await scoreAllPredictions(supabase, race.id)
      synced++
    }

    checked.push({
      round: race.round,
      name: race.race_name,
      upstreamSession: entry.raceSessionKey,
      qualyFetched: race.qualifying_fetched || qualyFetchedThisRun,
      resultsFetched: apiHasResults,
      apiHasResults,
      ...(problem ? { problem } : {}),
    })
  }

  const failures = checked.filter((c) => c.problem)
  let message: string
  if (synced > 0) {
    message = `Synced ${synced} race(s)`
  } else if (failures.length > 0) {
    // Surface the actual upstream reason instead of always blaming timing.
    message = `Could not sync ${failures.length} race(s). ${failures
      .map((f) => `Round ${f.round} (${f.name}): ${f.problem}`)
      .join(" | ")}`
  } else {
    message = `Checked ${checked.length} race(s) but the timing feed has no classification yet. Results usually appear within a couple of hours of the flag.`
  }

  // Repairs happen whether or not anything synced, so report them either way.
  const notes: string[] = []
  if (repaired.length > 0) notes.push(`repaired ${repaired.length} schedule issue(s)`)
  if (driversAdded.length > 0) notes.push(`added ${driversAdded.length} driver(s): ${driversAdded.join(", ")}`)
  if (notes.length > 0) message += ` — ${notes.join("; ")}.`

  return NextResponse.json({ message, synced, repaired, driversAdded, checked, today })
}

function createDriverMap(
  drivers: Array<{ id: string; short_name: string; surname: string }>
): Map<string, string> {
  const map = new Map<string, string>()
  for (const d of drivers) {
    map.set(d.id, d.id)
    map.set(d.short_name.toLowerCase(), d.id)
    map.set(d.surname.toLowerCase(), d.id)
    // Also map common f1api formats like "max_verstappen"
    const nameKey = d.id.replace(/_/g, "").toLowerCase()
    map.set(nameKey, d.id)
  }
  return map
}

async function scoreAllPredictions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  raceId: string
) {
  // Get all race results
  const { data: results } = await supabase
    .from("race_results")
    .select("driver_id, position")
    .eq("race_id", raceId)
    .order("position")

  // Get qualifying results for pole
  const { data: qualyResults } = await supabase
    .from("qualifying_results")
    .select("driver_id, grid_position")
    .eq("race_id", raceId)
    .order("grid_position")

  if (!results || results.length === 0) return

  const pole = qualyResults?.[0]?.driver_id || null

  // Get all predictions for this race
  const { data: predictions } = await supabase
    .from("race_predictions")
    .select("*, race_prediction_positions(*)")
    .eq("race_id", raceId)

  if (!predictions) return

  for (const pred of predictions) {
    const positions = pred.race_prediction_positions || []
    const raceScore = scoreRacePrediction(
      positions.map((p: { driver_id: string; predicted_position: number }) => ({
        driver_id: p.driver_id,
        predicted_position: p.predicted_position,
      })),
      results.map((r: { driver_id: string; position: number }) => ({
        driver_id: r.driver_id,
        position: r.position,
      }))
    )

    const poleScore = scorePolePrediction(pred.pole_prediction, pole)

    // Upsert race score
    await supabase.from("player_scores").upsert(
      {
        player_id: pred.player_id,
        race_id: raceId,
        season: SEASON,
        score_type: "race",
        points: raceScore.total,
        breakdown: raceScore,
      },
      { onConflict: "player_id,race_id,score_type" }
    )

    // Upsert pole score
    await supabase.from("player_scores").upsert(
      {
        player_id: pred.player_id,
        race_id: raceId,
        season: SEASON,
        score_type: "pole",
        points: poleScore,
        breakdown: { correct: poleScore > 0, predicted: pred.pole_prediction, actual: pole },
      },
      { onConflict: "player_id,race_id,score_type" }
    )
  }
}
