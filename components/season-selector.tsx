"use client"

import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Calendar, History } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ACTIVE_SEASON,
  AVAILABLE_SEASONS,
  SEASON_CONFIG,
  type Season,
} from "@/lib/seasons"

interface SeasonSelectorProps {
  currentSeason: Season
  className?: string
}

export function SeasonSelector({ currentSeason, className }: SeasonSelectorProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function handleChange(value: string) {
    const nextSeason = Number.parseInt(value, 10)
    const params = new URLSearchParams(searchParams.toString())
    if (nextSeason === ACTIVE_SEASON) {
      params.delete("season")
    } else {
      params.set("season", String(nextSeason))
    }
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  const isArchive = SEASON_CONFIG[currentSeason].isHistorical

  return (
    <Select value={String(currentSeason)} onValueChange={handleChange}>
      <SelectTrigger
        aria-label="Select F1 season"
        className={
          className ??
          "h-9 w-[178px] gap-2 border-border/60 bg-card/70 text-xs font-medium backdrop-blur"
        }
      >
        <div className="flex items-center gap-2">
          {isArchive ? (
            <History className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <Calendar className="h-3.5 w-3.5 text-primary" />
          )}
          <SelectValue />
        </div>
      </SelectTrigger>
      <SelectContent align="end">
        {AVAILABLE_SEASONS.map((year) => {
          const meta = SEASON_CONFIG[year]
          return (
            <SelectItem key={year} value={String(year)}>
              <span className="flex items-center gap-2">
                <span className="font-mono font-semibold">{year}</span>
                <span
                  className={
                    meta.isHistorical
                      ? "rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-400"
                      : "rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400"
                  }
                >
                  {meta.isHistorical ? "Archive" : "Active"}
                </span>
              </span>
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}
