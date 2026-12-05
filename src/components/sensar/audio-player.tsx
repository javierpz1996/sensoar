"use client"

import { useMemo, useRef, useState } from "react"
import { Pause, Play, Square, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { AnnotationAudio } from "@/lib/annotations"
import { formatDuration } from "@/lib/media"
import { cn } from "@/lib/utils"

function barHeights(seedSource: string) {
  let seed = 7
  for (let index = 0; index < seedSource.length; index += 97) {
    seed = (seed * 31 + seedSource.charCodeAt(index)) % 9973
  }

  return Array.from({ length: 32 }, (_, index) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    const value = (seed / 2147483648) * 0.7 + 0.3
    const wave = Math.sin(index * 0.9) * 0.12
    return Math.round(Math.min(1, Math.max(0.18, value + wave)) * 100)
  })
}

type AudioPlayerProps = {
  audio: AnnotationAudio
  color: string
  onDelete: () => void
  className?: string
}

export function AudioPlayer({
  audio,
  color,
  onDelete,
  className,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const heights = useMemo(() => barHeights(audio.dataUrl), [audio.dataUrl])

  const duration =
    Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
  const progress = duration > 0 ? Math.min(currentTime / duration, 1) : 0
  const hasProgress = currentTime > 0.05 && currentTime < duration - 0.05
  const pausedMidway = !isPlaying && hasProgress

  const label = isPlaying
    ? "Pausar nota de voz"
    : pausedMidway
      ? "Reanudar nota de voz"
      : "Reproducir nota de voz"

  const toggle = () => {
    const element = audioRef.current
    if (!element) return

    if (element.paused) {
      element
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
    } else {
      element.pause()
      setIsPlaying(false)
    }
  }

  const stop = () => {
    const element = audioRef.current
    if (!element) return
    element.pause()
    element.currentTime = 0
    setCurrentTime(0)
    setIsPlaying(false)
  }

  const seek = (value: number) => {
    const element = audioRef.current
    if (!element) return
    element.currentTime = value
    setCurrentTime(value)
  }

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 border border-ink bg-card p-2",
        className,
      )}
    >
      <audio
        ref={audioRef}
        src={audio.dataUrl}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false)
          setCurrentTime(0)
        }}
        onTimeUpdate={(event) =>
          setCurrentTime(event.currentTarget.currentTime)
        }
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration
          if (Number.isFinite(value) && value > 0) {
            event.currentTarget.currentTime = 0
          }
        }}
      />

      <Button
        type="button"
        variant="secondary"
        size="icon"
        aria-label={label}
        title={label}
        onClick={toggle}
        className="shrink-0 rounded-full"
        style={{ backgroundColor: `${color}18`, color }}
      >
        {isPlaying ? (
          <Pause className="size-4" aria-hidden="true" />
        ) : (
          <Play className="size-4 translate-x-px" aria-hidden="true" />
        )}
      </Button>

      <div className="min-w-0 flex-1">
        <div className="group relative h-8 focus-within:ring-2 focus-within:ring-ring/50 rounded-sm">
          <div
            className="flex h-full items-center gap-[2px]"
            aria-hidden="true"
          >
            {heights.map((height, index) => {
              const played = (index + 0.5) / heights.length <= progress
              return (
                <span
                  key={index}
                  className="flex-1 rounded-full transition-colors"
                  style={{
                    height: `${height}%`,
                    backgroundColor: played ? color : "var(--border)",
                  }}
                />
              )
            })}
          </div>

          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || currentTime)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Recorrer la nota de voz"
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0"
          />
        </div>

        <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.08em] tabular-nums text-muted-foreground">
          <span>{formatDuration(currentTime)}</span>
          <span
            className="truncate text-[8px] uppercase tracking-[0.16em] text-muted-foreground/80"
            aria-live="polite"
          >
            {pausedMidway ? "En pausa" : null}
          </span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Detener y volver al inicio"
        title="Detener y volver al inicio"
        onClick={stop}
        disabled={!isPlaying && currentTime <= 0.05}
        className="shrink-0 text-muted-foreground"
      >
        <Square className="size-3.5 fill-current" aria-hidden="true" />
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Eliminar nota de voz"
        onClick={onDelete}
        className="shrink-0 text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
