"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { TEAM_META } from "@/components/driver-badge"

interface DriverAvatarProps {
  name: string
  surname: string
  shortName: string
  teamId: string
  number?: number | null
  headshotUrl?: string | null
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}

const SIZE_CLASSES = {
  xs: "h-7 w-7 text-[10px]",
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-xs",
  lg: "h-16 w-16 text-base",
}

export function DriverAvatar({
  name,
  surname,
  shortName,
  teamId,
  number,
  headshotUrl,
  size = "md",
  className,
}: DriverAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const team = TEAM_META[teamId] ?? { color: "#888888", shortName: "F1" }
  const showImage = Boolean(headshotUrl) && !imgFailed

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-end justify-center overflow-hidden rounded-full border bg-secondary/70 select-none",
        SIZE_CLASSES[size],
        className
      )}
      style={{
        borderColor: `${team.color}66`,
        background: `radial-gradient(circle at 50% 25%, ${team.color}38 0%, rgba(15, 18, 24, 0.92) 78%)`,
      }}
      title={`${name} ${surname}${number ? ` #${number}` : ""} (${team.shortName})`}
    >
      {showImage ? (
        <img
          src={headshotUrl!}
          alt={`${name} ${surname}`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top scale-105"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center font-mono font-bold leading-none">
          <span style={{ color: team.color }}>{shortName.slice(0, 3)}</span>
          {size !== "xs" && number != null && (
            <span className="mt-0.5 text-[9px] text-muted-foreground">#{number}</span>
          )}
        </div>
      )}
    </div>
  )
}
