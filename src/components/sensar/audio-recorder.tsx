"use client"

import { useEffect, useRef } from "react"
import { Loader2, Mic, Pause, Play, Square } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useAudioRecorder, type RecordingResult } from "@/hooks/use-audio-recorder"
import { formatDuration } from "@/lib/media"
import { cn } from "@/lib/utils"

type AudioRecorderProps = {
  onRecorded: (result: RecordingResult) => void
  color: string
}

export function AudioRecorder({ onRecorded, color }: AudioRecorderProps) {
  const {
    status,
    seconds,
    error,
    transcript,
    interimTranscript,
    speechSupported,
    isPaused,
    start,
    pause,
    resume,
    stop,
    cancel,
  } = useAudioRecorder({
    maxSeconds: 120,
    onComplete: onRecorded,
  })

  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (status !== "recording" && status !== "paused") return
    cardRef.current?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    })
  }, [status])

  if (status === "recording" || status === "paused") {
    return (
      <div
        ref={cardRef}
        className={cn(
          "scroll-mb-20 border border-ink p-4 transition-colors",
          isPaused
            ? "border-ink bg-brand-soft/70"
            : "border-ink bg-card",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex size-2.5">
              {!isPaused ? (
                <span
                  className="absolute inline-flex size-full animate-ping rounded-full opacity-60"
                  style={{ backgroundColor: color }}
                />
              ) : null}
              <span
                className="relative inline-flex size-2.5 rounded-full"
                style={{ backgroundColor: isPaused ? "#b45309" : color }}
              />
            </span>
            <span className="text-sm font-medium">
              {isPaused ? "En pausa" : "Grabando…"}
            </span>
          </div>
          <span
            className="font-mono text-sm tabular-nums text-muted-foreground"
            aria-live="polite"
          >
            {formatDuration(seconds)}
          </span>
        </div>

        <div
          className={cn(
            "mt-3 flex h-9 items-center gap-[3px]",
            isPaused && "opacity-50",
          )}
          aria-hidden="true"
        >
          {Array.from({ length: 40 }).map((_, index) => (
            <span
              key={index}
              className="rec-bar flex-1 rounded-full"
              style={{
                backgroundColor: isPaused ? "#b45309" : color,
                animationDelay: `${(index % 10) * -0.11}s`,
                animationPlayState: isPaused ? "paused" : "running",
                height: `${28 + ((index * 37) % 60)}%`,
              }}
            />
          ))}
        </div>

        <div
          className="mt-3 min-h-9 border border-ink/20 bg-paper px-3 py-2 text-xs leading-relaxed"
          aria-live="polite"
        >
          {isPaused ? (
            <p className="text-muted-foreground">
              {transcript || interimTranscript
                ? `${transcript} ${interimTranscript}`.trim()
                : "Grabación en pausa. Reanudá para seguir."}
            </p>
          ) : speechSupported ? (
            transcript || interimTranscript ? (
              <p className="text-foreground">
                {transcript}{" "}
                <span className="text-muted-foreground">
                  {interimTranscript}
                </span>
              </p>
            ) : (
              <p className="text-muted-foreground">
                Escuchando… la transcripción aparece acá.
              </p>
            )
          ) : (
            <p className="text-muted-foreground">
              Este navegador no transcribe en vivo. El audio se guarda igual.
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {isPaused ? (
            <Button type="button" size="sm" onClick={resume}>
              <Play className="size-3.5" aria-hidden="true" />
              Reanudar
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={pause}
            >
              <Pause className="size-3.5" aria-hidden="true" />
              Pausar
            </Button>
          )}
          <Button type="button" size="sm" onClick={stop}>
            <Square className="size-3.5 fill-current" aria-hidden="true" />
            Detener y guardar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={cancel}>
            Cancelar
          </Button>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          No cierres el editor mientras grabás: la grabación se descarta.
        </p>
      </div>
    )
  }

  if (status === "requesting" || status === "processing") {
    return (
      <div className="flex items-center gap-3 border border-dashed border-ink/40 bg-card p-4 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span aria-live="polite">
          {status === "requesting"
            ? "Esperando permiso del micrófono…"
            : "Procesando audio y transcripción…"}
        </span>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-3">
      <button
        type="button"
        onClick={start}
        aria-label={
          error ? "Reintentar grabación de audio" : "Grabar nota de voz"
        }
        title={error ? "Reintentar grabación" : "Grabar nota de voz"}
        className="group grid size-24 place-items-center rounded-full bg-destructive text-white shadow-[0_16px_35px_-18px_rgba(185,47,24,0.9)] transition-transform duration-150 hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-destructive/30"
      >
        <Mic className="size-9" aria-hidden="true" />
      </button>
      {error ? (
        <p
          role="alert"
          className="max-w-[34ch] text-center text-xs leading-relaxed text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  )
}
