"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { Lock, Clock } from "lucide-react"

interface Props {
  lockDate: string
  season: number
  lockLabel?: string
}

function getTimeLeft(lockDate: string) {
  const diff = new Date(lockDate).getTime() - Date.now()
  if (diff <= 0) return null
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
  const seconds = Math.floor((diff % (1000 * 60)) / 1000)
  return { days, hours, minutes, seconds }
}

export function WdcCountdown({ lockDate, season, lockLabel }: Props) {
  const [timeLeft, setTimeLeft] = useState(() => getTimeLeft(lockDate))
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    setTimeLeft(getTimeLeft(lockDate))
    const interval = setInterval(() => {
      setTimeLeft(getTimeLeft(lockDate))
    }, 1000)
    return () => clearInterval(interval)
  }, [lockDate])

  if (!mounted) return null

  if (!timeLeft) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
        <Lock className="h-4 w-4 shrink-0 text-destructive" />
        <div>
          <p className="text-sm font-semibold text-destructive">Championship Predictions Locked</p>
          <p className="text-xs text-muted-foreground">
            The {season} season has begun. WDC &amp; WCC predictions are now closed.
          </p>
        </div>
      </div>
    )
  }

  const units = [
    { label: "Days", value: timeLeft.days },
    { label: "Hrs", value: timeLeft.hours },
    { label: "Min", value: timeLeft.minutes },
    { label: "Sec", value: timeLeft.seconds },
  ]

  const urgency = timeLeft.days === 0 && timeLeft.hours < 6

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between",
        urgency
          ? "border-primary/50 bg-primary/10"
          : "border-border/60 bg-gradient-to-r from-card via-card/80 to-primary/5"
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            urgency ? "bg-primary/20 text-primary" : "bg-primary/10 text-primary"
          )}
        >
          <Clock className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold">
            {season} Pre-Season Window Open
          </p>
          <p className="text-xs text-muted-foreground">
            Both WDC &amp; Constructors&apos; predictions lock at {lockLabel ?? "Round 1 qualifying"}.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {units.map(({ label, value }) => (
          <div
            key={label}
            className="flex min-w-[48px] flex-col items-center rounded-lg border border-border/50 bg-background/60 px-2.5 py-1.5"
          >
            <span
              className={cn(
                "font-mono text-lg font-bold tabular-nums leading-none",
                urgency ? "text-primary" : "text-foreground"
              )}
            >
              {String(value).padStart(2, "0")}
            </span>
            <span className="mt-1 text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
