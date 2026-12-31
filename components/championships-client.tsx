"use client"

import { useState, useCallback, useRef, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  GripVertical,
  Trophy,
  Lock,
  TrendingUp,
  Minus,
  TrendingDown,
  Radio,
  Users,
  Building2,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Sparkles,
  Award,
} from "lucide-react"
import { DriverAvatar } from "@/components/driver-avatar"
import { TEAM_META } from "@/components/driver-badge"
import {
  CONSTRUCTOR_TEAMS,
  CONSTRUCTOR_TEAM_MAP,
  type Season,
} from "@/lib/seasons"

export interface ChampionshipDriver {
  id: string
  name: string
  surname: string
  short_name: string
  number: number | null
  team_name: string
  team_id: string
  headshot_url: string | null
}

export interface ExistingWdcPrediction {
  wdc_prediction_positions: Array<{
    driver_id: string
    predicted_position: number
  }>
}

export interface ExistingWccPrediction {
  wcc_prediction_positions: Array<{
    team_id: string
    predicted_position: number
  }>
}

export interface DriverStanding {
  driver_id: string
  points: number
  position: number
}

export interface TeamStanding {
  team_id: string
  points: number
  position: number
}

interface Props {
  season: Season
  isHistorical: boolean
  drivers: ChampionshipDriver[]
  existingWdcPrediction: ExistingWdcPrediction | null
  existingWccPrediction: ExistingWccPrediction | null
  currentDriverStandings: DriverStanding[]
  currentTeamStandings: TeamStanding[]
  previousSeasonDriverOrder?: string[]
  previousSeasonTeamOrder?: string[]
  isLocked: boolean
  hasLiveData: boolean
}

const PODIUM_STYLES = [
  {
    rankLabel: "P1 · CHAMPION",
    border: "border-amber-400/50",
    glow: "from-amber-500/20 via-amber-500/5 to-transparent",
    badge: "bg-amber-400 text-zinc-950",
  },
  {
    rankLabel: "P2 · RUNNER-UP",
    border: "border-slate-300/40",
    glow: "from-slate-300/15 via-slate-300/5 to-transparent",
    badge: "bg-slate-200 text-zinc-950",
  },
  {
    rankLabel: "P3 · PODIUM",
    border: "border-orange-500/40",
    glow: "from-orange-500/15 via-orange-500/5 to-transparent",
    badge: "bg-orange-400 text-zinc-950",
  },
] as const

export function ChampionshipsClient({
  season,
  isHistorical,
  drivers,
  existingWdcPrediction,
  existingWccPrediction,
  currentDriverStandings,
  currentTeamStandings,
  previousSeasonDriverOrder,
  previousSeasonTeamOrder,
  isLocked,
  hasLiveData,
}: Props) {
  const [activeTab, setActiveTab] = useState<"wdc" | "wcc">("wdc")

  const driverMap = useMemo(
    () => new Map(drivers.map((d) => [d.id, d])),
    [drivers]
  )

  const driversByTeam = useMemo(() => {
    const map = new Map<string, ChampionshipDriver[]>()
    for (const d of drivers) {
      const list = map.get(d.team_id) ?? []
      list.push(d)
      map.set(d.team_id, list)
    }
    return map
  }, [drivers])

  // Initial WDC order
  const initialWdcOrder = useMemo(() => {
    const existing = existingWdcPrediction?.wdc_prediction_positions || []
    if (existing.length > 0) {
      const saved = [...existing]
        .sort((a, b) => a.predicted_position - b.predicted_position)
        .map((p) => p.driver_id)
        .filter((id) => driverMap.has(id))
      const missing = drivers.map((d) => d.id).filter((id) => !saved.includes(id))
      return [...saved, ...missing]
    }
    if (hasLiveData && currentDriverStandings.length > 0) {
      const liveIds = currentDriverStandings
        .map((s) => s.driver_id)
        .filter((id) => driverMap.has(id))
      const missing = drivers.map((d) => d.id).filter((id) => !liveIds.includes(id))
      return [...liveIds, ...missing]
    }
    if (previousSeasonDriverOrder && previousSeasonDriverOrder.length > 0) {
      const seeded = previousSeasonDriverOrder.filter((id) => driverMap.has(id))
      const missing = drivers.map((d) => d.id).filter((id) => !seeded.includes(id))
      return [...seeded, ...missing]
    }
    return drivers.map((d) => d.id)
  }, [existingWdcPrediction, driverMap, drivers, hasLiveData, currentDriverStandings, previousSeasonDriverOrder])

  // Initial WCC order
  const initialWccOrder = useMemo(() => {
    const existing = existingWccPrediction?.wcc_prediction_positions || []
    if (existing.length > 0) {
      const saved = [...existing]
        .sort((a, b) => a.predicted_position - b.predicted_position)
        .map((p) => p.team_id)
        .filter((id) => CONSTRUCTOR_TEAM_MAP.has(id))
      const missing = CONSTRUCTOR_TEAMS.map((t) => t.id).filter((id) => !saved.includes(id))
      return [...saved, ...missing]
    }
    if (hasLiveData && currentTeamStandings.length > 0) {
      const liveIds = currentTeamStandings
        .map((s) => s.team_id)
        .filter((id) => CONSTRUCTOR_TEAM_MAP.has(id))
      const missing = CONSTRUCTOR_TEAMS.map((t) => t.id).filter((id) => !liveIds.includes(id))
      return [...liveIds, ...missing]
    }
    if (previousSeasonTeamOrder && previousSeasonTeamOrder.length > 0) {
      const seeded = previousSeasonTeamOrder.filter((id) => CONSTRUCTOR_TEAM_MAP.has(id))
      const missing = CONSTRUCTOR_TEAMS.map((t) => t.id).filter((id) => !seeded.includes(id))
      return [...seeded, ...missing]
    }
    return CONSTRUCTOR_TEAMS.map((t) => t.id)
  }, [existingWccPrediction, hasLiveData, currentTeamStandings, previousSeasonTeamOrder])

  const [wdcOrder, setWdcOrder] = useState<string[]>(initialWdcOrder)
  const [wccOrder, setWccOrder] = useState<string[]>(initialWccOrder)
  const [wdcSaved, setWdcSaved] = useState<boolean>(Boolean(existingWdcPrediction))
  const [wccSaved, setWccSaved] = useState<boolean>(Boolean(existingWccPrediction))
  const [wdcDirty, setWdcDirty] = useState<boolean>(false)
  const [wccDirty, setWccDirty] = useState<boolean>(false)
  const [savingWdc, setSavingWdc] = useState(false)
  const [savingWcc, setSavingWcc] = useState(false)

  // Drag state
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const dragNode = useRef<HTMLDivElement | null>(null)

  const liveDriverPosMap = useMemo(
    () => new Map(currentDriverStandings.map((s) => [s.driver_id, s.position])),
    [currentDriverStandings]
  )
  const liveTeamPosMap = useMemo(
    () => new Map(currentTeamStandings.map((s) => [s.team_id, s.position])),
    [currentTeamStandings]
  )
  const wdcPredPosMap = useMemo(
    () => new Map(wdcOrder.map((id, i) => [id, i + 1])),
    [wdcOrder]
  )
  const wccPredPosMap = useMemo(
    () => new Map(wccOrder.map((id, i) => [id, i + 1])),
    [wccOrder]
  )

  // Projected live scores
  const wdcProjection = useMemo(() => {
    if (!hasLiveData || !wdcSaved) return null
    let exact = 0
    let close = 0
    for (let i = 0; i < wdcOrder.length; i++) {
      const actual = liveDriverPosMap.get(wdcOrder[i])
      if (actual == null) continue
      const diff = Math.abs(actual - (i + 1))
      if (diff === 0) exact++
      else if (diff === 1) close++
    }
    return { exact, close, total: exact * 3 + close }
  }, [hasLiveData, wdcSaved, wdcOrder, liveDriverPosMap])

  const wccProjection = useMemo(() => {
    if (!hasLiveData || !wccSaved) return null
    let exact = 0
    for (let i = 0; i < wccOrder.length; i++) {
      const actual = liveTeamPosMap.get(wccOrder[i])
      if (actual != null && actual === i + 1) exact++
    }
    return { exact, total: exact * 5 }
  }, [hasLiveData, wccSaved, wccOrder, liveTeamPosMap])

  // Reorder helpers
  const moveItem = useCallback(
    (kind: "wdc" | "wcc", fromIndex: number, toIndex: number) => {
      if (isLocked || fromIndex === toIndex) return
      const setter = kind === "wdc" ? setWdcOrder : setWccOrder
      const setDirty = kind === "wdc" ? setWdcDirty : setWccDirty
      setter((prev) => {
        if (toIndex < 0 || toIndex >= prev.length) return prev
        const next = [...prev]
        const [moved] = next.splice(fromIndex, 1)
        next.splice(toIndex, 0, moved)
        return next
      })
      setDirty(true)
    },
    [isLocked]
  )

  const handleDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, index: number) => {
      if (isLocked) return
      setDragIndex(index)
      dragNode.current = e.currentTarget
      e.dataTransfer.effectAllowed = "move"
      e.dataTransfer.setData("text/plain", String(index))
      requestAnimationFrame(() => {
        if (dragNode.current) dragNode.current.style.opacity = "0.45"
      })
    },
    [isLocked]
  )

  const handleDragEnd = useCallback(() => {
    if (dragNode.current) dragNode.current.style.opacity = "1"
    setDragIndex(null)
    setDragOverIndex(null)
    dragNode.current = null
  }, [])

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>, index: number) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = "move"
      if (dragIndex === null || dragIndex === index) return
      setDragOverIndex(index)
    },
    [dragIndex]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, dropIndex: number, kind: "wdc" | "wcc") => {
      e.preventDefault()
      if (dragIndex === null || dragIndex === dropIndex) return
      moveItem(kind, dragIndex, dropIndex)
      setDragIndex(null)
      setDragOverIndex(null)
    },
    [dragIndex, moveItem]
  )

  function handleResetOrder(kind: "wdc" | "wcc") {
    if (isLocked) return
    if (kind === "wdc") {
      if (previousSeasonDriverOrder && previousSeasonDriverOrder.length > 0) {
        const seeded = previousSeasonDriverOrder.filter((id) => driverMap.has(id))
        const missing = drivers.map((d) => d.id).filter((id) => !seeded.includes(id))
        setWdcOrder([...seeded, ...missing])
      } else {
        setWdcOrder(drivers.map((d) => d.id))
      }
      setWdcDirty(true)
      toast.info("Order reset to 2026 championship finish")
    } else {
      if (previousSeasonTeamOrder && previousSeasonTeamOrder.length > 0) {
        const seeded = previousSeasonTeamOrder.filter((id) => CONSTRUCTOR_TEAM_MAP.has(id))
        const missing = CONSTRUCTOR_TEAMS.map((t) => t.id).filter((id) => !seeded.includes(id))
        setWccOrder([...seeded, ...missing])
      } else {
        setWccOrder(CONSTRUCTOR_TEAMS.map((t) => t.id))
      }
      setWccDirty(true)
      toast.info("Order reset to 2026 constructors' finish")
    }
  }

  async function handleSaveWdc() {
    if (isLocked) {
      toast.error("WDC predictions are locked")
      return
    }
    setSavingWdc(true)
    try {
      const res = await fetch("/api/predictions/wdc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          season,
          positions: wdcOrder.map((driverId, i) => ({
            driver_id: driverId,
            position: i + 1,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Failed to save WDC prediction")
      } else {
        setWdcSaved(true)
        setWdcDirty(false)
        toast.success(`${season} Drivers' Championship prediction saved!`)
      }
    } catch {
      toast.error("Something went wrong")
    }
    setSavingWdc(false)
  }

  async function handleSaveWcc() {
    if (isLocked) {
      toast.error("Constructors' predictions are locked")
      return
    }
    setSavingWcc(true)
    try {
      const res = await fetch("/api/predictions/wcc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          season,
          positions: wccOrder.map((teamId, i) => ({
            team_id: teamId,
            position: i + 1,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Failed to save WCC prediction")
      } else {
        setWccSaved(true)
        setWccDirty(false)
        toast.success(`${season} Constructors' Championship prediction saved!`)
      }
    } catch {
      toast.error("Something went wrong")
    }
    setSavingWcc(false)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Championship Switcher Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setActiveTab("wdc")}
          className={cn(
            "group relative flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
            activeTab === "wdc"
              ? "border-primary bg-primary/10 shadow-[0_0_24px_-10px_hsl(var(--primary))]"
              : "border-border/60 bg-card/50 hover:border-border hover:bg-card"
          )}
        >
          <div
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors",
              activeTab === "wdc"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground group-hover:text-foreground"
            )}
          >
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold tracking-tight">
                Drivers&apos; Championship (WDC)
              </span>
              {wdcSaved ? (
                <Badge className="gap-1 border-emerald-500/30 bg-emerald-500/15 text-[10px] text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  {wdcDirty ? "Unsaved edits" : "Saved"}
                </Badge>
              ) : isLocked ? (
                <Badge variant="secondary" className="gap-1 text-[10px]">
                  <Lock className="h-3 w-3" />
                  Locked
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px]">
                  Not submitted
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Rank all {drivers.length} drivers &middot; +3 exact, +1 off by 1 (max {drivers.length * 3} pts)
            </p>
            {wdcProjection && (
              <p className="mt-1.5 font-mono text-xs font-semibold text-primary">
                {isHistorical ? "Final" : "Projected"}: {wdcProjection.total} pts ({wdcProjection.exact} exact, {wdcProjection.close} close)
              </p>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("wcc")}
          className={cn(
            "group relative flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
            activeTab === "wcc"
              ? "border-primary bg-primary/10 shadow-[0_0_24px_-10px_hsl(var(--primary))]"
              : "border-border/60 bg-card/50 hover:border-border hover:bg-card"
          )}
        >
          <div
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors",
              activeTab === "wcc"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground group-hover:text-foreground"
            )}
          >
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold tracking-tight">
                Constructors&apos; Championship (WCC)
              </span>
              {wccSaved ? (
                <Badge className="gap-1 border-emerald-500/30 bg-emerald-500/15 text-[10px] text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  {wccDirty ? "Unsaved edits" : "Saved"}
                </Badge>
              ) : isLocked ? (
                <Badge variant="secondary" className="gap-1 text-[10px]">
                  <Lock className="h-3 w-3" />
                  Locked
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px]">
                  Not submitted
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Rank all {CONSTRUCTOR_TEAMS.length} teams &middot; +5 exact position only (max {CONSTRUCTOR_TEAMS.length * 5} pts)
            </p>
            {wccProjection && (
              <p className="mt-1.5 font-mono text-xs font-semibold text-primary">
                {isHistorical ? "Final" : "Projected"}: {wccProjection.total} pts ({wccProjection.exact}/{CONSTRUCTOR_TEAMS.length} exact)
              </p>
            )}
          </div>
        </button>
      </div>

      {/* ================================================================= */}
      {/* WDC TAB                                                           */}
      {/* ================================================================= */}
      {activeTab === "wdc" && (
        <div className="flex flex-col gap-6">
          {/* Predicted Top 3 Podium Showcase */}
          <div className="grid gap-3 md:grid-cols-3">
            {wdcOrder.slice(0, 3).map((driverId, idx) => {
              const driver = driverMap.get(driverId)
              if (!driver) return null
              const team = TEAM_META[driver.team_id] ?? { color: "#888888", shortName: driver.team_name }
              const style = PODIUM_STYLES[idx]
              return (
                <div
                  key={driverId}
                  className={cn(
                    "relative overflow-hidden rounded-xl border bg-card/70 p-4 transition-all",
                    style.border
                  )}
                >
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-80",
                      style.glow
                    )}
                  />
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: team.color }}
                  />
                  <div className="relative flex items-center gap-3.5">
                    <DriverAvatar
                      name={driver.name}
                      surname={driver.surname}
                      shortName={driver.short_name}
                      teamId={driver.team_id}
                      number={driver.number}
                      headshotUrl={driver.headshot_url}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider",
                          style.badge
                        )}
                      >
                        {style.rankLabel}
                      </span>
                      <p className="mt-1.5 truncate text-base font-bold leading-tight">
                        {driver.name} {driver.surname}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: team.color }}
                        />
                        <span className="truncate">{team.shortName}</span>
                        {driver.number != null && (
                          <span className="font-mono text-[11px] font-semibold opacity-75">
                            #{driver.number}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
            {/* WDC Prediction Editor */}
            <Card className="border-border/60 bg-card/60">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Trophy className="h-4 w-4 text-primary" />
                      Your {season} Drivers&apos; Order
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {isLocked
                        ? wdcSaved
                          ? "Locked pre-season prediction compared against championship standings."
                          : `No ${season} WDC prediction was submitted before lock.`
                        : "Drag rows, use arrows, or pick a target position to rank all 22 drivers."}
                    </CardDescription>
                  </div>

                  {!isLocked && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleResetOrder("wdc")}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        2026 Order
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveWdc}
                        disabled={savingWdc}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {savingWdc ? "Saving..." : wdcSaved ? "Save Changes" : "Save Prediction"}
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent>
                <div className="flex flex-col gap-1.5">
                  {wdcOrder.map((driverId, index) => {
                    const driver = driverMap.get(driverId)
                    if (!driver) return null
                    const team = TEAM_META[driver.team_id] ?? {
                      color: "#888888",
                      shortName: driver.team_name,
                    }

                    const isDragging = dragIndex === index
                    const isDragOver = dragOverIndex === index && dragIndex !== index
                    const livePos = liveDriverPosMap.get(driverId)
                    const predPos = index + 1
                    const delta = livePos != null ? livePos - predPos : null
                    const absDiff = delta != null ? Math.abs(delta) : null

                    return (
                      <div
                        key={driverId}
                        draggable={!isLocked}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDrop={(e) => handleDrop(e, index, "wdc")}
                        onDragLeave={() => setDragOverIndex(null)}
                        className={cn(
                          "group relative flex items-center gap-2.5 overflow-hidden rounded-lg border px-2.5 py-2 transition-all select-none",
                          !isLocked && "cursor-grab active:cursor-grabbing",
                          isDragging
                            ? "border-primary/40 bg-primary/5 opacity-40"
                            : isDragOver
                            ? "border-primary bg-primary/10 ring-1 ring-primary"
                            : index < 3
                            ? "border-border/80 bg-secondary/40 hover:bg-secondary/60"
                            : "border-border/50 bg-secondary/20 hover:bg-secondary/40"
                        )}
                      >
                        {/* Left team color rail */}
                        <span
                          className="absolute inset-y-0 left-0 w-1"
                          style={{ backgroundColor: team.color }}
                        />

                        {!isLocked ? (
                          <GripVertical className="ml-1 h-4 w-4 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
                        ) : (
                          <span className="ml-1" />
                        )}

                        {/* Position pill */}
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold",
                            index === 0
                              ? "bg-amber-400 text-zinc-950"
                              : index === 1
                              ? "bg-slate-200 text-zinc-950"
                              : index === 2
                              ? "bg-orange-400 text-zinc-950"
                              : index < 10
                              ? "bg-primary/15 text-primary"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {predPos}
                        </span>

                        {/* Driver headshot */}
                        <DriverAvatar
                          name={driver.name}
                          surname={driver.surname}
                          shortName={driver.short_name}
                          teamId={driver.team_id}
                          number={driver.number}
                          headshotUrl={driver.headshot_url}
                          size="sm"
                        />

                        {/* Driver identity */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">
                              {driver.name} {driver.surname}
                            </span>
                            <span
                              className="hidden font-mono text-[11px] font-bold sm:inline"
                              style={{ color: team.color }}
                            >
                              {driver.short_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="truncate">{team.shortName}</span>
                            {driver.number != null && (
                              <span className="font-mono opacity-75">#{driver.number}</span>
                            )}
                          </div>
                        </div>

                        {/* Live accuracy badges when locked / active season data */}
                        {isLocked && hasLiveData && livePos != null && wdcSaved && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            {absDiff === 0 && (
                              <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-[10px] text-emerald-400">
                                +3 Exact
                              </Badge>
                            )}
                            {absDiff === 1 && (
                              <Badge className="border-amber-500/30 bg-amber-500/15 font-mono text-[10px] text-amber-400">
                                +1 Close
                              </Badge>
                            )}
                            <span className="font-mono text-xs text-muted-foreground">
                              Act P{livePos}
                            </span>
                          </div>
                        )}

                        {/* Interactive reorder controls (all viewports) */}
                        {!isLocked && (
                          <div className="flex shrink-0 items-center gap-1">
                            <Select
                              value={String(predPos)}
                              onValueChange={(v) =>
                                moveItem("wdc", index, Number.parseInt(v, 10) - 1)
                              }
                            >
                              <SelectTrigger
                                aria-label={`Set position for ${driver.surname}`}
                                className="h-7 w-[60px] border-border/50 bg-background/60 px-2 font-mono text-[11px]"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {wdcOrder.map((_, posIdx) => (
                                  <SelectItem key={posIdx} value={String(posIdx + 1)}>
                                    P{posIdx + 1}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <button
                              type="button"
                              onClick={() => moveItem("wdc", index, index - 1)}
                              disabled={index === 0}
                              aria-label={`Move ${driver.surname} up`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-border/50 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-25"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem("wdc", index, index + 1)}
                              disabled={index === wdcOrder.length - 1}
                              aria-label={`Move ${driver.surname} down`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-border/50 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-25"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {!isLocked && (
                  <Button
                    onClick={handleSaveWdc}
                    disabled={savingWdc}
                    className="mt-4 w-full gap-2"
                    size="lg"
                  >
                    <Trophy className="h-4 w-4" />
                    {savingWdc
                      ? "Saving WDC Prediction..."
                      : wdcSaved
                      ? `Update ${season} WDC Prediction`
                      : `Save ${season} WDC Prediction`}
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Live / Final WDC Standings */}
            <Card className="border-border/60 bg-card/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Radio className="h-4 w-4 text-primary" />
                    {isHistorical ? `${season} Final WDC Standings` : `${season} WDC Standings`}
                  </CardTitle>
                  {hasLiveData && (
                    <Badge
                      variant="secondary"
                      className={
                        isHistorical
                          ? "border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-400"
                          : "border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-400"
                      }
                    >
                      {isHistorical ? "Final" : "Live"}
                    </Badge>
                  )}
                </div>
                <CardDescription>
                  {hasLiveData
                    ? `Aggregated from scored ${season} race results.`
                    : `Standings will populate automatically once the ${season} season begins.`}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {!hasLiveData ? (
                  <div className="flex flex-col items-center gap-2.5 py-12 text-center">
                    <Award className="h-10 w-10 text-muted-foreground/30" />
                    <p className="text-sm font-medium text-muted-foreground">
                      No {season} race results yet
                    </p>
                    <p className="max-w-xs text-xs text-muted-foreground">
                      Your predicted order is compared live against official points as soon as Round 1 finishes.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {currentDriverStandings.map((standing) => {
                      const driver = driverMap.get(standing.driver_id)
                      if (!driver) return null
                      const team = TEAM_META[driver.team_id] ?? {
                        color: "#888888",
                        shortName: driver.team_name,
                      }
                      const predictedPos = wdcSaved
                        ? wdcPredPosMap.get(standing.driver_id)
                        : undefined
                      const delta =
                        predictedPos != null ? standing.position - predictedPos : null

                      return (
                        <div
                          key={standing.driver_id}
                          className="flex items-center gap-2.5 rounded-lg border border-border/40 bg-secondary/20 px-2.5 py-1.5"
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold",
                              standing.position === 1
                                ? "bg-amber-400 text-zinc-950"
                                : standing.position === 2
                                ? "bg-slate-200 text-zinc-950"
                                : standing.position === 3
                                ? "bg-orange-400 text-zinc-950"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {standing.position}
                          </span>

                          <DriverAvatar
                            name={driver.name}
                            surname={driver.surname}
                            shortName={driver.short_name}
                            teamId={driver.team_id}
                            number={driver.number}
                            headshotUrl={driver.headshot_url}
                            size="xs"
                          />

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">
                              {driver.name} {driver.surname}
                            </p>
                            <p className="truncate text-[10px]" style={{ color: team.color }}>
                              {team.shortName}
                            </p>
                          </div>

                          {predictedPos != null && delta != null && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                Pick P{predictedPos}
                              </span>
                              <span
                                className={cn(
                                  "flex items-center gap-0.5 font-mono text-[10px] font-semibold",
                                  delta === 0
                                    ? "text-emerald-400"
                                    : delta > 0
                                    ? "text-destructive"
                                    : "text-emerald-400"
                                )}
                              >
                                {delta === 0 ? (
                                  <Minus className="h-3 w-3" />
                                ) : delta > 0 ? (
                                  <>
                                    <TrendingDown className="h-3 w-3" />
                                    {Math.abs(delta)}
                                  </>
                                ) : (
                                  <>
                                    <TrendingUp className="h-3 w-3" />
                                    {Math.abs(delta)}
                                  </>
                                )}
                              </span>
                            </div>
                          )}

                          <span className="w-10 shrink-0 text-right font-mono text-xs font-bold tabular-nums">
                            {standing.points}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* WCC TAB (CONSTRUCTORS' CHAMPIONSHIP)                              */}
      {/* ================================================================= */}
      {activeTab === "wcc" && (
        <div className="flex flex-col gap-6">
          {/* Predicted Top 3 Constructors Podium */}
          <div className="grid gap-3 md:grid-cols-3">
            {wccOrder.slice(0, 3).map((teamId, idx) => {
              const team = CONSTRUCTOR_TEAM_MAP.get(teamId)
              if (!team) return null
              const roster = driversByTeam.get(teamId) ?? []
              const style = PODIUM_STYLES[idx]

              return (
                <div
                  key={teamId}
                  className={cn(
                    "relative overflow-hidden rounded-xl border bg-card/70 p-4 transition-all",
                    style.border
                  )}
                >
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-80",
                      style.glow
                    )}
                  />
                  <div
                    className="absolute inset-x-0 top-0 h-1.5"
                    style={{ backgroundColor: team.color }}
                  />
                  <div className="relative flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={cn(
                            "inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider",
                            style.badge
                          )}
                        >
                          {style.rankLabel}
                        </span>
                        <p className="mt-1.5 text-base font-bold leading-tight">
                          {team.shortName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{team.base}</p>
                      </div>

                      {/* Dual driver portraits */}
                      <div className="flex -space-x-2">
                        {roster.slice(0, 2).map((d) => (
                          <DriverAvatar
                            key={d.id}
                            name={d.name}
                            surname={d.surname}
                            shortName={d.short_name}
                            teamId={d.team_id}
                            number={d.number}
                            headshotUrl={d.headshot_url}
                            size="md"
                            className="ring-2 ring-background"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {roster.slice(0, 2).map((d) => (
                        <span
                          key={d.id}
                          className="rounded-md bg-background/60 px-2 py-0.5 text-[11px] font-medium text-foreground/90"
                        >
                          {d.surname}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
            {/* WCC Prediction Editor */}
            <Card className="border-border/60 bg-card/60">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Building2 className="h-4 w-4 text-primary" />
                      Your {season} Constructors&apos; Order
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {isLocked
                        ? wccSaved
                          ? "Locked pre-season team prediction (+5 pts per exact position)."
                          : `No ${season} Constructors' prediction was submitted before lock.`
                        : "Rank all 11 constructors. Exact position matches score +5 pts each (up to 55 pts)."}
                    </CardDescription>
                  </div>

                  {!isLocked && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleResetOrder("wcc")}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        2026 Order
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveWcc}
                        disabled={savingWcc}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {savingWcc ? "Saving..." : wccSaved ? "Save Changes" : "Save Prediction"}
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent>
                <div className="flex flex-col gap-2">
                  {wccOrder.map((teamId, index) => {
                    const team = CONSTRUCTOR_TEAM_MAP.get(teamId)
                    if (!team) return null
                    const roster = driversByTeam.get(teamId) ?? []
                    const predPos = index + 1
                    const livePos = liveTeamPosMap.get(teamId)
                    const isExact = livePos != null && livePos === predPos
                    const isDragging = dragIndex === index
                    const isDragOver = dragOverIndex === index && dragIndex !== index

                    return (
                      <div
                        key={teamId}
                        draggable={!isLocked}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleDragOver(e, index)}
                        onDrop={(e) => handleDrop(e, index, "wcc")}
                        onDragLeave={() => setDragOverIndex(null)}
                        className={cn(
                          "group relative flex items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 transition-all select-none",
                          !isLocked && "cursor-grab active:cursor-grabbing",
                          isDragging
                            ? "border-primary/40 bg-primary/5 opacity-40"
                            : isDragOver
                            ? "border-primary bg-primary/10 ring-1 ring-primary"
                            : index < 3
                            ? "border-border/80 bg-secondary/40 hover:bg-secondary/60"
                            : "border-border/50 bg-secondary/20 hover:bg-secondary/40"
                        )}
                      >
                        {/* Team livery stripe */}
                        <span
                          className="absolute inset-y-0 left-0 w-1.5"
                          style={{ backgroundColor: team.color }}
                        />

                        {!isLocked ? (
                          <GripVertical className="ml-1 h-4 w-4 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
                        ) : (
                          <span className="ml-1" />
                        )}

                        {/* Position pill */}
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
                            index === 0
                              ? "bg-amber-400 text-zinc-950"
                              : index === 1
                              ? "bg-slate-200 text-zinc-950"
                              : index === 2
                              ? "bg-orange-400 text-zinc-950"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {predPos}
                        </span>

                        {/* Team info */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold">
                              {team.shortName}
                            </span>
                            <span className="hidden truncate text-[11px] text-muted-foreground md:inline">
                              {team.name}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex -space-x-1.5">
                              {roster.slice(0, 2).map((d) => (
                                <DriverAvatar
                                  key={d.id}
                                  name={d.name}
                                  surname={d.surname}
                                  shortName={d.short_name}
                                  teamId={d.team_id}
                                  number={d.number}
                                  headshotUrl={d.headshot_url}
                                  size="xs"
                                  className="h-5 w-5 ring-1 ring-background"
                                />
                              ))}
                            </div>
                            <span className="truncate text-[11px] text-muted-foreground">
                              {roster
                                .slice(0, 2)
                                .map((d) => d.surname)
                                .join(" · ")}
                            </span>
                          </div>
                        </div>

                        {/* Live match indicator */}
                        {isLocked && hasLiveData && livePos != null && wccSaved && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isExact && (
                              <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-[10px] text-emerald-400">
                                +5 Exact
                              </Badge>
                            )}
                            <span className="font-mono text-xs text-muted-foreground">
                              Act P{livePos}
                            </span>
                          </div>
                        )}

                        {/* Controls */}
                        {!isLocked && (
                          <div className="flex shrink-0 items-center gap-1">
                            <Select
                              value={String(predPos)}
                              onValueChange={(v) =>
                                moveItem("wcc", index, Number.parseInt(v, 10) - 1)
                              }
                            >
                              <SelectTrigger
                                aria-label={`Set position for ${team.shortName}`}
                                className="h-7 w-[60px] border-border/50 bg-background/60 px-2 font-mono text-[11px]"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {wccOrder.map((_, posIdx) => (
                                  <SelectItem key={posIdx} value={String(posIdx + 1)}>
                                    P{posIdx + 1}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <button
                              type="button"
                              onClick={() => moveItem("wcc", index, index - 1)}
                              disabled={index === 0}
                              aria-label={`Move ${team.shortName} up`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-border/50 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-25"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem("wcc", index, index + 1)}
                              disabled={index === wccOrder.length - 1}
                              aria-label={`Move ${team.shortName} down`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-border/50 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-25"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {!isLocked && (
                  <Button
                    onClick={handleSaveWcc}
                    disabled={savingWcc}
                    className="mt-4 w-full gap-2"
                    size="lg"
                  >
                    <Building2 className="h-4 w-4" />
                    {savingWcc
                      ? "Saving WCC Prediction..."
                      : wccSaved
                      ? `Update ${season} Constructors' Prediction`
                      : `Save ${season} Constructors' Prediction`}
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Live / Final WCC Standings */}
            <Card className="border-border/60 bg-card/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Radio className="h-4 w-4 text-primary" />
                    {isHistorical ? `${season} Final WCC Standings` : `${season} WCC Standings`}
                  </CardTitle>
                  {hasLiveData && (
                    <Badge
                      variant="secondary"
                      className={
                        isHistorical
                          ? "border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-400"
                          : "border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-400"
                      }
                    >
                      {isHistorical ? "Final" : "Live"}
                    </Badge>
                  )}
                </div>
                <CardDescription>
                  {hasLiveData
                    ? `Combined driver points per constructor for ${season}.`
                    : `Constructor standings will appear once the ${season} season starts.`}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {!hasLiveData ? (
                  <div className="flex flex-col items-center gap-2.5 py-12 text-center">
                    <Building2 className="h-10 w-10 text-muted-foreground/30" />
                    <p className="text-sm font-medium text-muted-foreground">
                      No {season} constructor points yet
                    </p>
                    <p className="max-w-xs text-xs text-muted-foreground">
                      Team standings aggregate both drivers&apos; points automatically after every Grand Prix.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {currentTeamStandings.map((standing) => {
                      const team = CONSTRUCTOR_TEAM_MAP.get(standing.team_id)
                      if (!team) return null
                      const roster = driversByTeam.get(standing.team_id) ?? []
                      const predictedPos = wccSaved
                        ? wccPredPosMap.get(standing.team_id)
                        : undefined
                      const delta =
                        predictedPos != null ? standing.position - predictedPos : null

                      return (
                        <div
                          key={standing.team_id}
                          className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border/40 bg-secondary/20 px-3 py-2"
                        >
                          <span
                            className="absolute inset-y-0 left-0 w-1"
                            style={{ backgroundColor: team.color }}
                          />

                          <span
                            className={cn(
                              "ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold",
                              standing.position === 1
                                ? "bg-amber-400 text-zinc-950"
                                : standing.position === 2
                                ? "bg-slate-200 text-zinc-950"
                                : standing.position === 3
                                ? "bg-orange-400 text-zinc-950"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {standing.position}
                          </span>

                          <div className="flex -space-x-1.5">
                            {roster.slice(0, 2).map((d) => (
                              <DriverAvatar
                                key={d.id}
                                name={d.name}
                                surname={d.surname}
                                shortName={d.short_name}
                                teamId={d.team_id}
                                number={d.number}
                                headshotUrl={d.headshot_url}
                                size="xs"
                                className="h-6 w-6 ring-1 ring-background"
                              />
                            ))}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold">{team.shortName}</p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {roster.slice(0, 2).map((d) => d.short_name).join(" / ")}
                            </p>
                          </div>

                          {predictedPos != null && delta != null && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              {delta === 0 ? (
                                <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-[10px] text-emerald-400">
                                  +5
                                </Badge>
                              ) : (
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  Pick P{predictedPos}
                                </span>
                              )}
                            </div>
                          )}

                          <span className="w-11 shrink-0 text-right font-mono text-xs font-bold tabular-nums">
                            {standing.points}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
