import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/session"
import { redirect } from "next/navigation"
import {
  ChampionshipsClient,
  type ChampionshipDriver,
  type DriverStanding,
  type TeamStanding,
} from "@/components/championships-client"
import { WdcCountdown } from "@/components/wdc-countdown"
import { SeasonSelector } from "@/components/season-selector"
import { HistoricalBanner } from "@/components/historical-banner"
import {
  CONSTRUCTOR_TEAMS,
  SEASON_CONFIG,
  parseSeason,
} from "@/lib/seasons"

export default async function WdcPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>
}) {
  const session = await getSession()
  if (!session) redirect("/")

  const params = await searchParams
  const season = parseSeason(params.season)
  const seasonMeta = SEASON_CONFIG[season]
  const supabase = await createClient()
  const isLocked =
    seasonMeta.isHistorical ||
    new Date() >= new Date(seasonMeta.championshipLockDate)

  // Fetch season drivers, WDC & WCC predictions, and season races in parallel
  const [
    { data: drivers },
    { data: wdcPrediction },
    { data: wccPrediction },
    { data: seasonRaces },
    { data: prevRaces },
  ] = await Promise.all([
    supabase
      .from("drivers")
      .select("id, name, surname, short_name, number, team_name, team_id, headshot_url, seasons")
      .order("team_name, surname"),
    supabase
      .from("wdc_predictions")
      .select("*, wdc_prediction_positions(*)")
      .eq("player_id", session.playerId)
      .eq("season", season)
      .maybeSingle(),
    supabase
      .from("wcc_predictions")
      .select("*, wcc_prediction_positions(*)")
      .eq("player_id", session.playerId)
      .eq("season", season)
      .maybeSingle(),
    supabase
      .from("races")
      .select("id")
      .eq("season", season),
    season > 2026
      ? supabase.from("races").select("id").eq("season", season - 1)
      : Promise.resolve({ data: [] as Array<{ id: string }> }),
  ])

  const seasonRaceIds = (seasonRaces || []).map((r) => r.id)
  const prevRaceIds = (prevRaces || []).map((r) => r.id)

  const [{ data: seasonResults }, { data: prevResults }] = await Promise.all([
    seasonRaceIds.length > 0
      ? supabase
          .from("race_results")
          .select("driver_id, points")
          .in("race_id", seasonRaceIds)
      : Promise.resolve({ data: [] as Array<{ driver_id: string; points: number | null }> }),
    prevRaceIds.length > 0
      ? supabase
          .from("race_results")
          .select("driver_id, points")
          .in("race_id", prevRaceIds)
      : Promise.resolve({ data: [] as Array<{ driver_id: string; points: number | null }> }),
  ])

  const allDrivers = (drivers || []) as Array<ChampionshipDriver & { seasons?: number[] }>
  const typedDrivers: ChampionshipDriver[] = allDrivers.filter(
    (d) => !d.seasons || d.seasons.includes(season)
  )
  const allDriverTeamMap = new Map(allDrivers.map((d) => [d.id, d.team_id]))

  // Compute current season driver & team standings
  const driverPoints = new Map<string, number>()
  for (const r of seasonResults || []) {
    driverPoints.set(r.driver_id, (driverPoints.get(r.driver_id) || 0) + Number(r.points || 0))
  }

  const currentDriverStandings: DriverStanding[] = typedDrivers
    .map((d) => ({
      driver_id: d.id,
      points: driverPoints.get(d.id) || 0,
      position: 0,
    }))
    .sort((a, b) => b.points - a.points)
    .map((s, i) => ({ ...s, position: i + 1 }))

  const teamPoints = new Map<string, number>()
  for (const team of CONSTRUCTOR_TEAMS) {
    teamPoints.set(team.id, 0)
  }
  for (const [driverId, pts] of driverPoints.entries()) {
    const teamId = allDriverTeamMap.get(driverId)
    if (teamId) {
      teamPoints.set(teamId, (teamPoints.get(teamId) || 0) + pts)
    }
  }

  const currentTeamStandings: TeamStanding[] = CONSTRUCTOR_TEAMS
    .map((t) => ({
      team_id: t.id,
      points: teamPoints.get(t.id) || 0,
      position: 0,
    }))
    .sort((a, b) => b.points - a.points)
    .map((s, i) => ({ ...s, position: i + 1 }))

  // Compute previous season finish order as a helpful default seeding for 2027 predictions
  let previousSeasonDriverOrder: string[] | undefined
  let previousSeasonTeamOrder: string[] | undefined
  if (prevResults && prevResults.length > 0) {
    const prevDriverPts = new Map<string, number>()
    for (const r of prevResults) {
      prevDriverPts.set(r.driver_id, (prevDriverPts.get(r.driver_id) || 0) + Number(r.points || 0))
    }
    previousSeasonDriverOrder = [...typedDrivers]
      .sort((a, b) => (prevDriverPts.get(b.id) || 0) - (prevDriverPts.get(a.id) || 0))
      .map((d) => d.id)

    const prevTeamPts = new Map<string, number>()
    for (const team of CONSTRUCTOR_TEAMS) prevTeamPts.set(team.id, 0)
    for (const [driverId, pts] of prevDriverPts.entries()) {
      const teamId = allDriverTeamMap.get(driverId)
      if (teamId) prevTeamPts.set(teamId, (prevTeamPts.get(teamId) || 0) + pts)
    }
    previousSeasonTeamOrder = [...CONSTRUCTOR_TEAMS]
      .sort((a, b) => (prevTeamPts.get(b.id) || 0) - (prevTeamPts.get(a.id) || 0))
      .map((t) => t.id)
  }

  const hasLiveData = currentDriverStandings.some((s) => s.points > 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {season} Championships
          </h1>
          <p className="text-sm text-muted-foreground">
            {seasonMeta.isHistorical
              ? `Final ${season} World Drivers' & Constructors' Championship standings and archived predictions.`
              : isLocked
              ? `The ${season} season is underway. Compare your WDC & WCC predictions against live standings.`
              : `Predict both the ${season} Drivers' (WDC) and Constructors' (WCC) Championships before ${seasonMeta.lockLabel}.`}
          </p>
        </div>
        <SeasonSelector currentSeason={season} />
      </div>

      <HistoricalBanner
        season={season}
        returnPath="/wdc"
        leagueName={session.groupName}
      />

      {!isLocked && (
        <WdcCountdown
          lockDate={seasonMeta.championshipLockDate}
          season={season}
          lockLabel={seasonMeta.lockLabel}
        />
      )}

      <ChampionshipsClient
        key={season}
        season={season}
        isHistorical={seasonMeta.isHistorical}
        drivers={typedDrivers}
        existingWdcPrediction={wdcPrediction}
        existingWccPrediction={wccPrediction}
        currentDriverStandings={currentDriverStandings}
        currentTeamStandings={currentTeamStandings}
        previousSeasonDriverOrder={previousSeasonDriverOrder}
        previousSeasonTeamOrder={previousSeasonTeamOrder}
        isLocked={isLocked}
        hasLiveData={hasLiveData}
      />
    </div>
  )
}
