"use client"

import { ArrowLeft, Trash2 } from "lucide-react"

import { Brand } from "@/components/sensar/brand"
import { Button } from "@/components/ui/button"

type AppHeaderProps = {
  projectName: string
  annotationCount: number
  onBack: () => void
  onDelete: () => void
}

export function AppHeader({
  projectName,
  annotationCount,
  onBack,
  onDelete,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-ink bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-stretch">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver al archivo de sensos"
          title="Volver al archivo"
          className="flex shrink-0 items-center border-r border-ink px-4 text-left transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/40 sm:px-5"
        >
          <Brand />
        </button>

        <div className="hidden min-w-0 flex-1 items-center gap-3 px-5 lg:flex">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] transition-colors hover:text-muted-foreground"
          >
            <ArrowLeft className="size-3" aria-hidden="true" />
            Mis sensos
          </button>
          <span className="size-1 shrink-0 bg-ink" aria-hidden="true" />
          <span className="min-w-0 truncate font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            {projectName}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2 px-3 sm:px-4">
          <span className="hidden items-center gap-2 border border-ink bg-card px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] sm:inline-flex">
            <span className="size-2 bg-brand" aria-hidden="true" />
            {annotationCount} {annotationCount === 1 ? "nota" : "notas"}
          </span>

          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onDelete}
            aria-label="Eliminar senso"
            title="Eliminar senso"
            className="border-destructive text-destructive hover:bg-destructive hover:text-white"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="hidden items-center border-l border-ink px-4 font-mono text-[10px] uppercase tracking-[0.18em] sm:flex">
          ES
        </div>
      </div>
    </header>
  )
}
