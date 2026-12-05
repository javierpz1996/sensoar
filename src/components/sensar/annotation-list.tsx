"use client"

import { MapPin, ShieldCheck, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Annotation } from "@/lib/annotations"
import { padIndex } from "@/lib/colors"
import { formatTime } from "@/lib/media"
import { cn } from "@/lib/utils"

type AnnotationListProps = {
  annotations: Annotation[]
  selectedId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

export function AnnotationList({
  annotations,
  selectedId,
  onSelect,
  onDelete,
}: AnnotationListProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-stretch justify-between border-b-2 border-ink bg-ink text-paper">
        <div className="min-w-0 px-4 py-3.5">
          <h2 className="truncate font-display text-2xl uppercase leading-none">
            Anotaciones
          </h2>
          <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/60">
            {annotations.length === 0
              ? "Todavía no marcaste ningún punto"
              : `${annotations.length} ${
                  annotations.length === 1
                    ? "punto marcado"
                    : "puntos marcados"
                }`}
          </p>
        </div>
        <span className="grid w-14 shrink-0 place-items-center border-l border-paper/20 font-display text-2xl tabular-nums">
          {annotations.length}
        </span>
      </div>

      {annotations.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
          <div className="grid size-12 place-items-center border-2 border-ink bg-brand text-ink">
            <MapPin className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-2xl uppercase leading-none">
              Marcá tu primer punto
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Tocá «Nueva anotación» y después elegí un punto de la imagen
              para sumar tu nota.
            </p>
          </div>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-ink/15 overflow-y-auto">
          {annotations.map((annotation, index) => {
            const active = annotation.id === selectedId
            const items = annotation.items ?? []
            const recordedAt = annotation.recordedAt ?? annotation.createdAt

            return (
              <li key={annotation.id} className="flex items-stretch">
                <button
                  type="button"
                  onClick={() => onSelect(annotation.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "group flex min-w-0 flex-1 items-start gap-3 border-l-4 border-transparent px-4 py-3 text-left transition-colors hover:bg-ink/[0.035] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/40 sm:px-5",
                    active &&
                      "border-l-ink bg-brand-soft/80 hover:bg-brand-soft",
                  )}
                >
                  <span
                    className="mt-0.5 grid size-6 shrink-0 place-items-center border border-ink text-[10px] font-bold text-white"
                    style={{ backgroundColor: annotation.color }}
                    aria-hidden="true"
                  >
                    {padIndex(index)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      Anotación {index + 1}
                    </span>
                    <span className="mt-1 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
                      <span className="tabular-nums">
                        {formatTime(recordedAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {items.length}{" "}
                        {items.length === 1 ? "punto" : "puntos"}
                      </span>
                    </span>
                  </span>
                </button>
                <div className="flex items-center pr-2 sm:pr-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Eliminar anotación ${padIndex(index)}`}
                    onClick={() => onDelete(annotation.id)}
                    className="text-muted-foreground/60 hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex items-center gap-2 border-t border-ink bg-ink px-4 py-2.5 text-[10px] leading-relaxed text-paper/70 sm:px-5">
        <ShieldCheck
          className="size-3.5 shrink-0 text-brand"
          aria-hidden="true"
        />
        Tus imágenes y audios quedan en este dispositivo.
      </div>
    </div>
  )
}
