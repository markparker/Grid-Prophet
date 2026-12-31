import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/session"
import { redirect, notFound } from "next/navigation"
import { RacePredictionForm } from "@/components/race-prediction-form"
import { ResultComparison } from "@/components/result-comparison"
import { Countdown } from "@/components/countdown"
import { HistoricalBanner } from "@/components/historical-banner"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { parseSeason, SEASON_CONFIG, withSeasonHref } from "@/lib/seasons"

export default async function RaceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ round: string }>
  searchParams: Promise<{ season?: string }>
}) {
  const [{ round }, resolvedSearch] = await Promise.all([params, searchParams])
  const session = await getSession()
  if (!session) redirect("/")

  const season = parseSeason(resolvedSearch.season)
  const seasonMeta = SEASON_CONFIG[season]
  const roundNum = parseInt(round, 10)
  if (Number.isNaN(roundNum)) notFound()

  const supabase = await createClient()

  // Get race for the requested season + round
  const { data: race } = await supabase
    .from("races")
    .select("*")
    .eq("season", season)
    .eq("round", roundNum)
    .maybeSingle()

  if (!race) notFound()

  const backHref = withSeasonHref("/races", season)

  // Show canceled state
  if (race.status === "canceled") {
    return (
      <div className="flex flex-col gap-6">
        <Link
          href={backHref}
          className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          All {season} Races
        </Link>
        <HistoricalBanner
          season={season}
          returnPath="/races"
          leagueName={session.groupName}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12">
            <Badge className="border-red-500/20 bg-red-500/10 text-red-500">
              RACE CANCELED
            </Badge>
            <h2 className="text-lg font-semibold">{race.race_name}</h2>
            <p className="max-w-sm text-center text-sm text-muted-foreground">
              This race has been canceled. No predictions are being accepted.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Fetch season drivers, prediction, race results, and qualifying results in parallel
  const [
    { data: drivers },
    { data: prediction },
    { data: raceResults },
    { data: qualyResults },
  ] = await Promise.all([
    supabase
      .from("drivers")
      .select("*")
      .contains("seasons", [season])
      .order("team_name, surname"),
    supabase
      .from("race_predictions")
      .select("*, race_prediction_positions(*)")
      .eq("player_id", session.playerId)
      .eq("race_id", race.id)
      .maybeSingle(),
    supabase
      .from("race_results")
      .select("*")
      .eq("race_id", race.id)
      .order("position"),
    supabase
      .from("qualifying_results")
      .select("*")
      .eq("race_id", race.id)
      .order("grid_position"),
  ])

  // Get all group predictions (if results are in)
  let groupPredictions: Array<{
    playerName: string
    playerId: string
    polePrediction: string | null
    positions: Array<{ driver_id: string; predicted_position: number }>
    score: number
    poleScore: number
  }> = []

  if (race.results_fetched) {
    const [{ data: players }, { data: allPredictions }, { data: allScores }] =
      await Promise.all([
        supabase
          .from("players")
          .select("id, name")
          .eq("group_id", session.groupId),
        supabase
          .from("race_predictions")
          .select("*, race_prediction_positions(*)")
          .eq("race_id", race.id),
        supabase
          .from("player_scores")
          .select("*")
          .eq("race_id", race.id),
      ])

    groupPredictions = (players || [])
      .map((player) => {
        const pred = (allPredictions || []).find(
          (p) => p.player_id === player.id
        )
        const raceScore = (allScores || []).find(
          (s) => s.player_id === player.id && s.score_type === "race"
        )
        const poleScore = (allScores || []).find(
          (s) => s.player_id === player.id && s.score_type === "pole"
        )
        return {
          playerName: player.name,
          playerId: player.id,
          polePrediction: pred?.pole_prediction || null,
          positions: (pred?.race_prediction_positions || []).map(
            (p: { driver_id: string; predicted_position: number }) => ({
              driver_id: p.driver_id,
              predicted_position: p.predicted_position,
            })
          ),
          score: raceScore?.points || 0,
          poleScore: poleScore?.points || 0,
        }
      })
      .filter((p) => p.positions.length > 0)
      .sort(
        (a, b) =>
          b.score + b.poleScore - (a.score + a.poleScore)
      )
  }

  const now = new Date()
  const qualyDate = race.qualifying_date
    ? new Date(race.qualifying_date)
    : new Date(race.race_date)
  const isLocked = seasonMeta.isHistorical || qualyDate < now
  const hasResults = race.results_fetched && raceResults && raceResults.length > 0

  const driverMap = new Map(
    (drivers || []).map((d) => [d.id, d])
  )

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={backHref}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" />
        All {season} Races
      </Link>

      <HistoricalBanner
        season={season}
        returnPath="/races"
        leagueName={session.groupName}
      />

      {/* Race Header */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono">
            {season} &middot; ROUND {race.round}
          </Badge>
          {race.is_sprint && (
            <Badge className="border-f1-yellow/20 bg-f1-yellow/10 text-f1-yellow">
              SPRINT WEEKEND
            </Badge>
          )}
          {hasResults && (
            <Badge className="border-f1-green/20 bg-f1-green/10 text-f1-green">
              RESULTS IN
            </Badge>
          )}
          {!isLocked && !hasResults && (
            <Badge className="border-f1-green/20 bg-f1-green/10 text-f1-green">
              PREDICTIONS OPEN
            </Badge>
          )}
          {isLocked && !hasResults && (
            <Badge className="border-f1-yellow/20 bg-f1-yellow/10 text-f1-yellow">
              LOCKED
            </Badge>
          )}
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          {race.race_name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {race.city}, {race.country} &middot;{" "}
          {new Date(race.race_date).toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
        </p>
        {!isLocked && (
          <div className="pt-1">
            <Countdown
              targetDate={race.qualifying_date || race.race_date}
              label="Predictions lock in"
            />
          </div>
        )}
      </div>

      {/* Results View */}
      {hasResults && (
        <ResultComparison
          raceResults={raceResults}
          qualyResults={qualyResults || []}
          driverMap={driverMap}
          groupPredictions={groupPredictions}
          currentPlayerId={session.playerId}
        />
      )}

      {/* Prediction Form (if not locked or showing existing) */}
      {!hasResults && (
        <RacePredictionForm
          raceId={race.id}
          drivers={drivers || []}
          existingPrediction={prediction}
          isLocked={isLocked}
        />
      )}
    </div>
  )
}
