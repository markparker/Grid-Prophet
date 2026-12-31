export const ACTIVE_SEASON = 2027 as const
export const AVAILABLE_SEASONS = [2027, 2026] as const

export type Season = (typeof AVAILABLE_SEASONS)[number]

export interface SeasonMeta {
  year: Season
  label: string
  shortLabel: string
  isHistorical: boolean
  championshipLockDate: string
  lockLabel: string
  totalRaces: number
}

export const SEASON_CONFIG: Record<Season, SeasonMeta> = {
  2027: {
    year: 2027,
    label: "2027 Season",
    shortLabel: "2027",
    isHistorical: false,
    championshipLockDate: "2027-03-13T16:00:00Z", // Bahrain GP Qualifying
    lockLabel: "Bahrain GP qualifying (Mar 13, 2027)",
    totalRaces: 24,
  },
  2026: {
    year: 2026,
    label: "2026 Season (Archive)",
    shortLabel: "2026",
    isHistorical: true,
    championshipLockDate: "2026-03-07T05:00:00Z", // Australian GP Qualifying
    lockLabel: "Australian GP qualifying (Mar 7, 2026)",
    totalRaces: 24,
  },
}

export function parseSeason(raw?: string | string[] | null): Season {
  const value = Array.isArray(raw) ? raw[0] : raw
  const parsed = value ? Number.parseInt(value, 10) : NaN
  if ((AVAILABLE_SEASONS as readonly number[]).includes(parsed)) {
    return parsed as Season
  }
  return ACTIVE_SEASON
}

export function withSeasonHref(path: string, season: Season): string {
  if (season === ACTIVE_SEASON) return path
  const separator = path.includes("?") ? "&" : "?"
  return `${path}${separator}season=${season}`
}

export interface ConstructorTeam {
  id: string
  name: string
  shortName: string
  color: string
  accentBg: string
  base: string
}

export const CONSTRUCTOR_TEAMS: ConstructorTeam[] = [
  {
    id: "mercedes",
    name: "Mercedes-AMG Petronas",
    shortName: "Mercedes",
    color: "#27F4D2",
    accentBg: "rgba(39, 244, 210, 0.12)",
    base: "Brackley, UK",
  },
  {
    id: "ferrari",
    name: "Scuderia Ferrari",
    shortName: "Ferrari",
    color: "#E8002D",
    accentBg: "rgba(232, 0, 45, 0.12)",
    base: "Maranello, Italy",
  },
  {
    id: "red_bull",
    name: "Oracle Red Bull Racing",
    shortName: "Red Bull",
    color: "#3671C6",
    accentBg: "rgba(54, 113, 198, 0.14)",
    base: "Milton Keynes, UK",
  },
  {
    id: "mclaren",
    name: "McLaren Formula 1 Team",
    shortName: "McLaren",
    color: "#FF8000",
    accentBg: "rgba(255, 128, 0, 0.12)",
    base: "Woking, UK",
  },
  {
    id: "racing_bulls",
    name: "Visa Cash App Racing Bulls",
    shortName: "Racing Bulls",
    color: "#6692FF",
    accentBg: "rgba(102, 146, 255, 0.12)",
    base: "Faenza, Italy",
  },
  {
    id: "alpine",
    name: "BWT Alpine Formula One Team",
    shortName: "Alpine",
    color: "#0093CC",
    accentBg: "rgba(0, 147, 204, 0.12)",
    base: "Enstone, UK",
  },
  {
    id: "haas",
    name: "MoneyGram Haas F1 Team",
    shortName: "Haas",
    color: "#B6BABD",
    accentBg: "rgba(182, 186, 189, 0.12)",
    base: "Kannapolis, USA",
  },
  {
    id: "audi",
    name: "Audi Revolut F1 Team",
    shortName: "Audi",
    color: "#C1C700",
    accentBg: "rgba(193, 199, 0, 0.12)",
    base: "Hinwil, Switzerland",
  },
  {
    id: "williams",
    name: "Atlassian Williams Racing",
    shortName: "Williams",
    color: "#64C4FF",
    accentBg: "rgba(100, 196, 255, 0.12)",
    base: "Grove, UK",
  },
  {
    id: "aston_martin",
    name: "Aston Martin Aramco",
    shortName: "Aston Martin",
    color: "#229971",
    accentBg: "rgba(34, 153, 113, 0.12)",
    base: "Silverstone, UK",
  },
  {
    id: "cadillac",
    name: "Cadillac Formula 1 Team",
    shortName: "Cadillac",
    color: "#E5E7EB",
    accentBg: "rgba(229, 231, 235, 0.12)",
    base: "Fishers, USA",
  },
]

export const CONSTRUCTOR_TEAM_MAP = new Map<string, ConstructorTeam>(
  CONSTRUCTOR_TEAMS.map((t) => [t.id, t])
)
