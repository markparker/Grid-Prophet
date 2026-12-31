import Link from "next/link"
import { History, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ACTIVE_SEASON, type Season } from "@/lib/seasons"

interface HistoricalBannerProps {
  season: Season
  returnPath: string
  leagueName?: string
}

export function HistoricalBanner({
  season,
  returnPath,
  leagueName,
}: HistoricalBannerProps) {
  if (season === ACTIVE_SEASON) return null

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/20 text-amber-400">
          <History className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-amber-200">
            {season} Season Archive — Historical View
          </p>
          <p className="text-xs text-amber-200/80">
            Viewing read-only historical results and standings
            {leagueName ? ` for ${leagueName}` : ""}. Predictions for {season} are closed.
          </p>
        </div>
      </div>
      <Link href={returnPath} className="shrink-0">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-amber-500/40 bg-background/60 text-xs hover:bg-background"
        >
          Back to {ACTIVE_SEASON}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    </div>
  )
}
