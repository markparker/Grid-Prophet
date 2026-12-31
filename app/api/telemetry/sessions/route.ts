import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { fetchSessions } from "@/lib/openf1"
import { cacheGet, cacheSet } from "@/lib/openf1-cache"

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const requestedYear = Number.parseInt(searchParams.get("year") || "", 10)
  const currentYear = new Date().getFullYear()
  const targetYear = Number.isFinite(requestedYear) ? requestedYear : currentYear

  const cacheKey = `openf1:sessions:${targetYear}:Race`
  const cached = cacheGet<Array<{
    session_key: number
    country_name: string
    circuit_short_name: string
    location: string
    date_start: string
    date_end: string
  }>>(cacheKey)
  if (cached && cached.length > 0) {
    return NextResponse.json({ sessions: cached, year: targetYear })
  }

  let yearUsed = targetYear
  let sessions = await fetchSessions(targetYear, "Race")

  // During pre-season (e.g. Jan–Feb 2027), fall back to previous year's completed sessions
  if ((!sessions || sessions.length === 0) && !Number.isFinite(requestedYear)) {
    yearUsed = targetYear - 1
    sessions = await fetchSessions(yearUsed, "Race")
  }

  if (!sessions || sessions.length === 0) {
    return NextResponse.json({ sessions: [], year: yearUsed })
  }

  const result = sessions.map((s) => ({
    session_key: s.session_key,
    country_name: s.country_name,
    circuit_short_name: s.circuit_short_name,
    location: s.location,
    date_start: s.date_start,
    date_end: s.date_end,
  }))

  // Only cache permanently when the season has finished or already has sessions
  cacheSet(`openf1:sessions:${yearUsed}:Race`, result, yearUsed < currentYear ? null : 60 * 60 * 1000)

  return NextResponse.json({ sessions: result, year: yearUsed })
}
