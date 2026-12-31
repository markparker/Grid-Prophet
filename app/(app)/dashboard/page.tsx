import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/session"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Countdown } from "@/components/countdown"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Flag, Trophy, ArrowRight, Users } from "lucide-react"
import { InviteCodeDisplay } from "@/components/invite-code-display"
import { SyncButton } from "@/components/sync-button"
import { DashboardLastRace } from "@/components/dashboard-last-race"
import { DashboardSeasonStats } from "@/components/dashboard-season-stats"
import { SeasonSelector } from "@/components/season-selector"
import { HistoricalBanner } from "@/components/historical-banner"
import {
  ACTIVE_SEASON,
  SEASON_CONFIG,
  parseSeason,
  withSeasonHref,
} from "@/lib/seasons"

export default async function DashboardPage({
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
  const today = new Date().toISOString().split("T")[0]

  // Fetch all season-scoped data in parallel
  const [
    { data: nextRace },
    { data: lastRace },
    { data: players },
    { data: scores },
    { data: group },
    { data: myScores },
    { data: seasonRaces },
    { data: wdcPred },
    { data: wccPred },
    { data: myPredictions },
  ] = await Promise.all([
    supabase
      .from("races")
      .select("*")
      .eq("season", season)
      .gte("race_date", today)
      .neq("status", "canceled")
      .order("race_date", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("races")
      .select("*")
      .eq("season", season)
      .lt("race_date", today)
      .eq("results_fetched", true)
      .neq("status", "canceled")
      .order("race_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("players")
      .select("id, name")
      .eq("group_id", session.groupId),
    supabase
      .from("player_scores")
      .select("*")
      .eq("season", season),
    supabase
      .from("groups")
      .select("invite_code")
      .eq("id", session.groupId)
      .single(),
    supabase
      .from("player_scores")
      .select("*")
      .eq("player_id", session.playerId)
      .eq("season", season),
    supabase
      .from("races")
      .select("id, status, results_fetched")
      .eq("season", season),
    supabase
      .from("wdc_predictions")
      .select("id")
      .eq("player_id", session.playerId)
      .eq("season", season)
      .maybeSingle(),
    supabase
      .from("wcc_predictions")
      .select("id")
      .eq("player_id", session.playerId)
      .eq("season", season)
      .maybeSingle(),
    supabase
      .from("race_predictions")
      .select("race_id")
      .eq("player_id", session.playerId),
  ])

  const hasPrediction = nextRace
    ? (myPredictions || []).some((p: { race_id: string }) => p.race_id === nextRace.id)
    : false

  const totalRaces =
    (seasonRaces || []).filter((r) => r.status !== "canceled").length ||
    seasonMeta.totalRaces
  const completed = (seasonRaces || []).filter(
    (r) => r.results_fetched && r.status !== "canceled"
  ).length
  const progressPercent = totalRaces > 0 ? (completed / totalRaces) * 100 : 0

  // Build league leaderboard for selected season
  const leaderboard = (players || [])
    .map((player) => {
      const playerScores = (scores || []).filter(
        (s) => s.player_id === player.id
      )
      const total = playerScores.reduce(
        (sum, s) => sum + (s.points || 0),
        0
      )
      return { name: player.name, total, isMe: player.id === session.playerId }
    })
    .sort((a, b) => b.total - a.total)

  const myRank = leaderboard.findIndex((p) => p.isMe) + 1

  // Find my scores for last race (combining race + pole scores)
  const myLastRaceScores = (() => {
    if (!lastRace) return null
    const raceScores = (myScores || []).filter(
      (s) => (s as { race_id?: string }).race_id === lastRace.id
    )
    if (raceScores.length === 0) return null

    const raceScore = raceScores.find((s) => (s as { score_type?: string }).score_type === "race")
    const poleScore = raceScores.find((s) => (s as { score_type?: string }).score_type === "pole")

    const raceBreakdown = (raceScore as { breakdown?: { exact?: number; close?: number; total?: number } })?.breakdown
    const poleBreakdown = (poleScore as { breakdown?: { correct?: boolean } })?.breakdown

    const totalPoints =
      ((raceScore as { points?: number })?.points || 0) +
      ((poleScore as { points?: number })?.points || 0)

    return {
      points: totalPoints,
      breakdown: {
        exact: raceBreakdown?.exact ?? 0,
        close: raceBreakdown?.close ?? 0,
        total: raceBreakdown?.total ?? 0,
        pole_correct: poleBreakdown?.correct ?? false,
      },
    }
  })()

  const rankBadgeColor = (index: number) => {
    if (index === 0) return "bg-yellow-500/20 text-yellow-500"
    if (index === 1) return "bg-gray-400/20 text-gray-400"
    if (index === 2) return "bg-amber-700/20 text-amber-700"
    return "bg-muted text-muted-foreground"
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Season {season} &middot; {completed}/{totalRaces} races
          </p>
          <Progress value={progressPercent} className="h-1.5 w-48" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeasonSelector currentSeason={season} />
          {season === ACTIVE_SEASON && <SyncButton />}
        </div>
      </div>

      <HistoricalBanner
        season={season}
        returnPath="/dashboard"
        leagueName={session.groupName}
      />

      {/* Next Race Hero */}
      {nextRace && (
        <Card className="overflow-hidden border-l-4 border-l-primary border-border/30 bg-card/50">
          <CardContent className="p-0">
            <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-medium text-primary">
                    ROUND {nextRace.round}
                  </span>
                  {nextRace.is_sprint && (
                    <span className="rounded bg-f1-yellow/10 px-2 py-0.5 text-xs font-medium text-f1-yellow">
                      SPRINT
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold">{nextRace.race_name}</h2>
                <p className="text-sm text-muted-foreground">
                  {nextRace.city}, {nextRace.country} &middot;{" "}
                  {new Date(nextRace.race_date).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
              <div className="flex flex-col items-start gap-3 sm:items-end">
                <Countdown
                  targetDate={nextRace.qualifying_date || nextRace.race_date}
                  label="Predictions lock in"
                />
                <Link href={withSeasonHref(`/races/${nextRace.round}`, season)}>
                  <Button size="sm" className="gap-1.5">
                    {hasPrediction ? "View Prediction" : "Make Prediction"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Last Race + Season Stats */}
      <div className="grid gap-8 lg:grid-cols-2">
        {lastRace ? (
          <DashboardLastRace
            lastRace={lastRace}
            myLastRaceScores={myLastRaceScores}
            season={season}
          />
        ) : (
          <Card className="border-border/30 bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Flag className="h-4 w-4 text-primary" />
                Last Race
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                No {season} races completed yet. Results will appear here after the first race.
              </p>
              {season === ACTIVE_SEASON && (
                <Link href="/dashboard?season=2026" className="w-fit">
                  <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                    Browse 2026 Season Archive
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        )}

        <DashboardSeasonStats
          myScores={(() => {
            type ScoreRecord = { race_id?: string; score_type?: string; points?: number; breakdown?: Record<string, unknown> }
            const scoresByRace = new Map<string, { race?: ScoreRecord; pole?: ScoreRecord }>()
            for (const s of (myScores || []) as ScoreRecord[]) {
              const raceId = s.race_id
              const scoreType = s.score_type
              if (!raceId) continue
              if (!scoresByRace.has(raceId)) scoresByRace.set(raceId, {})
              const entry = scoresByRace.get(raceId)!
              if (scoreType === "race") entry.race = s
              if (scoreType === "pole") entry.pole = s
            }
            return Array.from(scoresByRace.values()).map(({ race, pole }) => {
              const raceBreakdown = race?.breakdown as { exact?: number; close?: number; total?: number } | undefined
              const poleBreakdown = pole?.breakdown as { correct?: boolean } | undefined
              return {
                points: (race?.points || 0) + (pole?.points || 0),
                breakdown: {
                  exact: raceBreakdown?.exact ?? 0,
                  close: raceBreakdown?.close ?? 0,
                  total: raceBreakdown?.total ?? 0,
                  pole_correct: poleBreakdown?.correct === true,
                },
              }
            })
          })()}
          rank={myRank || leaderboard.length}
          completedRaces={completed}
        />
      </div>

      {/* 3-col: Standings, Quick Actions, Your League */}
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {/* Standings */}
        <Card className="border-border/30 bg-card/50 sm:col-span-2 lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-primary" />
              {season} Standings
            </CardTitle>
          </CardHeader>
          <CardContent>
            {leaderboard.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No scores yet. Make predictions to start scoring!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {leaderboard.slice(0, 5).map((player, i) => (
                  <div
                    key={player.name}
                    className="flex items-center justify-between rounded-md bg-secondary/50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${rankBadgeColor(i)}`}
                      >
                        {i + 1}
                      </span>
                      <span
                        className={`text-sm font-medium ${
                          player.isMe ? "text-primary" : "text-foreground"
                        }`}
                      >
                        {player.name}
                        {player.isMe && (
                          <span className="ml-1 text-xs text-muted-foreground">
                            (you)
                          </span>
                        )}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {player.total}
                    </span>
                  </div>
                ))}
                <Link href={withSeasonHref("/leaderboard", season)}>
                  <Button variant="ghost" size="sm" className="mt-1 w-full gap-1 text-xs">
                    Full {season} Leaderboard
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="border-border/30 bg-card/50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="h-4 w-4 text-primary" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Link href={withSeasonHref("/races", season)}>
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start gap-2"
              >
                <Flag className="h-3.5 w-3.5" />
                View All {season} Races
              </Button>
            </Link>
            <Link href={withSeasonHref("/wdc", season)}>
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start gap-2"
              >
                <Trophy className="h-3.5 w-3.5" />
                {seasonMeta.isHistorical
                  ? `${season} WDC & WCC Archive`
                  : wdcPred && wccPred
                  ? "Update WDC & WCC Predictions"
                  : "Make WDC & WCC Predictions"}
              </Button>
            </Link>
            {lastRace && (
              <Link href={withSeasonHref(`/races/${lastRace.round}`, season)}>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-start gap-2"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  Last Race Results
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>

        {/* Your League */}
        <Card className="border-border/30 bg-card/50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" />
              Your League
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <p className="text-sm text-muted-foreground">League</p>
              <p className="font-medium">{session.groupName}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Members</p>
              <p className="font-medium">{players?.length || 0} players</p>
            </div>
            {group?.invite_code && (
              <InviteCodeDisplay code={group.invite_code} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
