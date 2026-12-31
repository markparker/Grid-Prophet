import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/session"
import {
  ACTIVE_SEASON,
  CONSTRUCTOR_TEAMS,
  SEASON_CONFIG,
  parseSeason,
} from "@/lib/seasons"

const VALID_TEAM_IDS = new Set(CONSTRUCTOR_TEAMS.map((t) => t.id))

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 })
  }

  const body = await request.json()
  const { positions, season: rawSeason } = body
  const season = parseSeason(rawSeason ? String(rawSeason) : String(ACTIVE_SEASON))
  const seasonMeta = SEASON_CONFIG[season]

  if (seasonMeta.isHistorical || new Date() >= new Date(seasonMeta.championshipLockDate)) {
    return NextResponse.json(
      { error: `Constructors' Championship predictions are locked for the ${season} season.` },
      { status: 403 }
    )
  }

  const expectedCount = CONSTRUCTOR_TEAMS.length
  if (!positions || !Array.isArray(positions) || positions.length !== expectedCount) {
    return NextResponse.json(
      { error: `Must predict all ${expectedCount} constructors` },
      { status: 400 }
    )
  }

  const seenTeams = new Set<string>()
  const seenPositions = new Set<number>()
  for (const p of positions as Array<{ team_id: string; position: number }>) {
    if (!VALID_TEAM_IDS.has(p.team_id) || seenTeams.has(p.team_id)) {
      return NextResponse.json({ error: "Invalid or duplicate constructor in prediction" }, { status: 400 })
    }
    if (p.position < 1 || p.position > expectedCount || seenPositions.has(p.position)) {
      return NextResponse.json({ error: "Invalid or duplicate position in prediction" }, { status: 400 })
    }
    seenTeams.add(p.team_id)
    seenPositions.add(p.position)
  }

  const supabase = await createClient()

  const { data: prediction, error: predError } = await supabase
    .from("wcc_predictions")
    .upsert(
      {
        player_id: session.playerId,
        season,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "player_id,season" }
    )
    .select()
    .single()

  if (predError) {
    return NextResponse.json({ error: predError.message }, { status: 500 })
  }

  await supabase
    .from("wcc_prediction_positions")
    .delete()
    .eq("prediction_id", prediction.id)

  const positionRows = (positions as Array<{ team_id: string; position: number }>).map(
    (p) => ({
      prediction_id: prediction.id,
      team_id: p.team_id,
      predicted_position: p.position,
    })
  )

  const { error: posError } = await supabase
    .from("wcc_prediction_positions")
    .insert(positionRows)

  if (posError) {
    return NextResponse.json({ error: posError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, prediction })
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const season = parseSeason(searchParams.get("season"))
  const supabase = await createClient()

  const { data: prediction } = await supabase
    .from("wcc_predictions")
    .select("*, wcc_prediction_positions(*)")
    .eq("player_id", session.playerId)
    .eq("season", season)
    .maybeSingle()

  return NextResponse.json({ prediction, season })
}
