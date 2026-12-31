import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getSession } from "@/lib/session"
import { ACTIVE_SEASON, SEASON_CONFIG, parseSeason } from "@/lib/seasons"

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
      { error: `WDC predictions are locked for the ${season} season.` },
      { status: 403 }
    )
  }

  const supabase = await createClient()

  const { data: seasonDrivers } = await supabase
    .from("drivers")
    .select("id")
    .contains("seasons", [season])

  const expectedCount = seasonDrivers?.length || 22
  const validIds = new Set((seasonDrivers || []).map((d) => d.id))

  if (!positions || !Array.isArray(positions) || positions.length !== expectedCount) {
    return NextResponse.json(
      { error: `Must predict all ${expectedCount} drivers` },
      { status: 400 }
    )
  }

  const seenDrivers = new Set<string>()
  const seenPositions = new Set<number>()
  for (const p of positions as Array<{ driver_id: string; position: number }>) {
    if (!validIds.has(p.driver_id) || seenDrivers.has(p.driver_id)) {
      return NextResponse.json({ error: "Invalid or duplicate driver in prediction" }, { status: 400 })
    }
    if (p.position < 1 || p.position > expectedCount || seenPositions.has(p.position)) {
      return NextResponse.json({ error: "Invalid or duplicate position in prediction" }, { status: 400 })
    }
    seenDrivers.add(p.driver_id)
    seenPositions.add(p.position)
  }

  const { data: prediction, error: predError } = await supabase
    .from("wdc_predictions")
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
    .from("wdc_prediction_positions")
    .delete()
    .eq("prediction_id", prediction.id)

  const positionRows = (positions as Array<{ driver_id: string; position: number }>).map(
    (p) => ({
      prediction_id: prediction.id,
      driver_id: p.driver_id,
      predicted_position: p.position,
    })
  )

  const { error: posError } = await supabase
    .from("wdc_prediction_positions")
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
    .from("wdc_predictions")
    .select("*, wdc_prediction_positions(*)")
    .eq("player_id", session.playerId)
    .eq("season", season)
    .maybeSingle()

  return NextResponse.json({ prediction, season })
}
