"use client"

import {
  Check,
  Loader2,
  Mic,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"

import { AudioPlayer } from "@/components/sensar/audio-player"
import { AudioRecorder } from "@/components/sensar/audio-recorder"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { RecordingResult } from "@/hooks/use-audio-recorder"
import type { Annotation } from "@/lib/annotations"
import { padIndex } from "@/lib/colors"
import { cn } from "@/lib/utils"

const percentFormatter = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 0,
})

type AnnotationChange = Partial<
  Pick<
    Annotation,
    "text" | "audio" | "transcript" | "items" | "itemsSource" | "transcriptionStatus" | "recordedAt"
  >
>

type AnnotationEditorProps = {
  annotation: Annotation
  index: number
  isSeparating: boolean
  isTranscribing: boolean
  onChange: (patch: AnnotationChange) => void
  onAudioRecorded: (result: RecordingResult) => void
  onSeparate: () => void
  onDelete: () => void
  onClose: () => void
  className?: string
}

const TRANSCRIPTION_MESSAGES = {
  unsupported:
    "Este navegador no transcribe en vivo. Probá con Chrome o Safari, o escribí la nota.",
  empty: "No se detectó voz en la grabación.",
  error: "No pudimos transcribir esta nota. Podés volver a grabarla.",
} as const

export function AnnotationEditor({
  annotation,
  index,
  isSeparating,
  isTranscribing,
  onChange,
  onAudioRecorded,
  onSeparate,
  onDelete,
  onClose,
  className,
}: AnnotationEditorProps) {
  const textareaId = `nota-${annotation.id}`
  const transcript = annotation.transcript ?? ""
  const items = annotation.items ?? []
  const hasTranscript = transcript.trim().length > 0
  const itemsAsText = items.map((item) => `• ${item}`).join("\n")
  const transcriptionMessage =
    annotation.audio &&
    !hasTranscript &&
    annotation.transcriptionStatus &&
    annotation.transcriptionStatus !== "ok"
      ? TRANSCRIPTION_MESSAGES[annotation.transcriptionStatus]
      : null
  const canApplyItems =
    items.length > 0 &&
    !annotation.text.includes(itemsAsText) &&
    annotation.text.trimEnd().length + itemsAsText.length + 1 <= 800

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-start gap-3 border-b-2 border-ink bg-ink px-4 py-3.5 text-paper sm:px-5">
        <span
          className="mt-0.5 grid size-8 shrink-0 place-items-center border border-paper/40 text-[11px] font-bold text-white"
          style={{ backgroundColor: annotation.color }}
          aria-hidden="true"
        >
          {padIndex(index)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl uppercase leading-none tracking-[0.01em]">
            Anotación {padIndex(index)}
          </h2>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] tabular-nums text-paper/60">
            x {percentFormatter.format(annotation.x)} · y{" "}
            {percentFormatter.format(annotation.y)}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Cerrar editor"
          onClick={onClose}
          className="-mr-1 shrink-0 text-paper hover:bg-paper hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-5">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label
              htmlFor={textareaId}
              className="font-mono text-[9px] uppercase tracking-[0.16em]"
            >
              Nota escrita
            </Label>
            <span className="font-mono text-[9px] tabular-nums text-muted-foreground">
              {annotation.text.length}/800
            </span>
          </div>
          <Textarea
            id={textareaId}
            value={annotation.text}
            onChange={(event) => onChange({ text: event.target.value })}
            maxLength={800}
            rows={4}
            autoComplete="off"
            placeholder="¿Qué te llama la atención de este punto?…"
            className="min-h-24 resize-none bg-card text-sm leading-relaxed"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Mic
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.16em]">
              Nota de voz
            </span>
          </div>

          {annotation.audio ? (
            <div className="space-y-2">
              <AudioPlayer
                key={annotation.audio.dataUrl.slice(-24)}
                audio={annotation.audio}
                color={annotation.color}
                onDelete={() =>
                  onChange({
                    audio: null,
                    transcript: "",
                    items: [],
                    itemsSource: null,
                    transcriptionStatus: null,
                    recordedAt: null,
                  })
                }
              />
              {isTranscribing ? (
                <p
                  className="flex items-center gap-2 text-xs leading-relaxed text-muted-foreground"
                  aria-live="polite"
                >
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Mejorando la transcripción con IA…
                </p>
              ) : transcriptionMessage ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {transcriptionMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <AudioRecorder
              color={annotation.color}
              onRecorded={onAudioRecorded}
            />
          )}
        </div>

        {hasTranscript ? (
          <div className="space-y-3 border border-ink bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles
                  className="size-3.5"
                  style={{ color: annotation.color }}
                  aria-hidden="true"
                />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em]">
                  Transcripción
                </span>
              </div>
              {annotation.itemsSource ? (
                <Badge
                  variant="outline"
                  className="font-mono text-[9px] uppercase tracking-wider"
                  title={
                    annotation.itemsSource === "ai"
                      ? "Separado con IA a través de OpenCode."
                      : "Separación local. Configurá OPENCODE_API_KEY para usar IA."
                  }
                >
                  {annotation.itemsSource === "ai" ? "IA" : "Local"}
                </Badge>
              ) : null}
            </div>

            <blockquote className="border-l-2 border-ink pl-3 text-sm leading-relaxed text-muted-foreground">
              {transcript}
            </blockquote>

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
                Puntos detectados
              </span>
              {items.length > 0 ? (
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                  {items.length}
                </span>
              ) : null}
            </div>

            {isSeparating ? (
              <p
                className="flex items-center gap-2 border border-dashed border-ink/40 bg-paper px-3 py-2.5 text-xs text-muted-foreground"
                aria-live="polite"
              >
                <Loader2
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
                Separando la transcripción en puntos…
              </p>
            ) : isTranscribing ? (
              <p
                className="flex items-center gap-2 border border-dashed border-ink/40 bg-paper px-3 py-2.5 text-xs text-muted-foreground"
                aria-live="polite"
              >
                <Loader2
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
                Mejorando la transcripción con IA…
              </p>
            ) : items.length > 0 ? (
              <ol className="space-y-1.5">
                {items.map((item, itemIndex) => (
                  <li
                    key={`${annotation.id}-item-${itemIndex}`}
                    className="flex items-start gap-2 border border-ink/25 bg-paper px-2.5 py-2 text-sm leading-snug"
                  >
                    <span
                      className="mt-0.5 font-mono text-[9px] font-semibold tabular-nums"
                      style={{ color: annotation.color }}
                      aria-hidden="true"
                    >
                      {String(itemIndex + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">{item}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-muted-foreground">
                Todavía no hay puntos separados.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={onSeparate}
                disabled={isSeparating}
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                Separar de nuevo
              </Button>
              {canApplyItems ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    onChange({
                      text: annotation.text.trim()
                        ? `${annotation.text.trimEnd()}\n${itemsAsText}`
                        : itemsAsText,
                    })
                  }
                >
                  {annotation.text.trim() ? "Agregar a la nota" : "Usar como nota"}
                </Button>
              ) : null}
            </div>

            {annotation.itemsSource === "local" ? (
              <p className="text-[10px] leading-relaxed text-muted-foreground/80">
                Separación local · agregá OPENCODE_API_KEY para separar con IA.
              </p>
            ) : null}
          </div>
        ) : null}

      </div>

      <div className="flex items-center justify-between gap-2 border-t-2 border-ink bg-paper px-4 py-3 sm:px-5">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={onDelete}
          title="Eliminar esta anotación"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          Eliminar
        </Button>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
            <Check className="size-3.5" aria-hidden="true" />
            Se guarda automáticamente
          </span>
          <Button type="button" size="sm" variant="success" onClick={onClose}>
            Listo
          </Button>
        </div>
      </div>
    </div>
  )
}
