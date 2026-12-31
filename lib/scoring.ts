export interface PositionPrediction {
  driver_id: string
  predicted_position: number
}

export interface ActualResult {
  driver_id: string
  position: number
}

export interface ScoreBreakdown {
  exact: number
  close: number
  total: number
  details: Array<{
    driver_id: string
    predicted: number
    actual: number | null
    points: number
    type: "exact" | "close" | "miss" | "not_in_top_10"
  }>
}

export interface WccPositionPrediction {
  team_id: string
  predicted_position: number
}

export interface ActualTeamStanding {
  team_id: string
  position: number
}

export interface WccScoreBreakdown {
  exact: number
  total: number
  details: Array<{
    team_id: string
    predicted: number
    actual: number | null
    points: number
    type: "exact" | "miss"
  }>
}

function scorePositions(
  predictions: PositionPrediction[],
  actuals: ActualResult[],
  excludeOutsideTop10 = false
): ScoreBreakdown {
  const resultMap = new Map<string, number>()
  actuals.forEach((r) => resultMap.set(r.driver_id, r.position))

  let exact = 0
  let close = 0
  let total = 0
  const details: ScoreBreakdown["details"] = []

  for (const pred of predictions) {
    const actual = resultMap.get(pred.driver_id)
    if (actual === undefined || (excludeOutsideTop10 && actual > 10)) {
      details.push({
        driver_id: pred.driver_id,
        predicted: pred.predicted_position,
        actual: actual ?? null,
        points: 0,
        type: "not_in_top_10",
      })
      continue
    }

    const diff = Math.abs(pred.predicted_position - actual)
    if (diff === 0) {
      exact++
      total += 3
      details.push({ driver_id: pred.driver_id, predicted: pred.predicted_position, actual, points: 3, type: "exact" })
    } else if (diff === 1) {
      close++
      total += 1
      details.push({ driver_id: pred.driver_id, predicted: pred.predicted_position, actual, points: 1, type: "close" })
    } else {
      details.push({ driver_id: pred.driver_id, predicted: pred.predicted_position, actual, points: 0, type: "miss" })
    }
  }

  return { exact, close, total, details }
}

export function scoreRacePrediction(
  predictions: PositionPrediction[],
  actualResults: ActualResult[]
): ScoreBreakdown {
  return scorePositions(predictions, actualResults, true)
}

export function scorePolePrediction(
  predicted: string | null,
  actualPole: string | null
): number {
  if (!predicted || !actualPole) return 0
  return predicted === actualPole ? 5 : 0
}

export function scoreWdcPrediction(
  predictions: PositionPrediction[],
  actualStandings: ActualResult[]
): ScoreBreakdown {
  return scorePositions(predictions, actualStandings, false)
}

/**
 * Constructors' Championship (WCC) scoring:
 * Exact position match only -> +5 pts per team (max 55 pts across 11 teams).
 */
export function scoreWccPrediction(
  predictions: WccPositionPrediction[],
  actualStandings: ActualTeamStanding[]
): WccScoreBreakdown {
  const resultMap = new Map<string, number>()
  actualStandings.forEach((r) => resultMap.set(r.team_id, r.position))

  let exact = 0
  let total = 0
  const details: WccScoreBreakdown["details"] = []

  for (const pred of predictions) {
    const actual = resultMap.get(pred.team_id)
    if (actual !== undefined && actual === pred.predicted_position) {
      exact++
      total += 5
      details.push({
        team_id: pred.team_id,
        predicted: pred.predicted_position,
        actual,
        points: 5,
        type: "exact",
      })
    } else {
      details.push({
        team_id: pred.team_id,
        predicted: pred.predicted_position,
        actual: actual ?? null,
        points: 0,
        type: "miss",
      })
    }
  }

  return { exact, total, details }
}
