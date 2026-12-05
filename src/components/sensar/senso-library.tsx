"use client"

import { useEffect, useRef, useState } from "react"
import {
  ArrowUpRight,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Brand } from "@/components/sensar/brand"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import type { SensoProject, SensoSummary } from "@/lib/annotations"
import {
  createId,
  fileBaseName,
  formatDate,
  prepareImage,
} from "@/lib/media"
import {
  deleteProject,
  listProjects,
  saveProject,
} from "@/lib/storage"
import { cn } from "@/lib/utils"

type SensoLibraryProps = {
  onOpen: (id: string) => void
}

export function SensoLibrary({ onOpen }: SensoLibraryProps) {
  const [summaries, setSummaries] = useState<SensoSummary[] | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SensoSummary | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dragDepth = useRef(0)

  useEffect(() => {
    let cancelled = false
    listProjects().then((projects) => {
      if (!cancelled) setSummaries(projects)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const openPicker = () => fileInputRef.current?.click()

  const handleFile = async (file: File) => {
    if (isImporting) return
    setIsImporting(true)

    try {
      const image = await prepareImage(file)
      const now = Date.now()
      const project: SensoProject = {
        id: createId(),
        name: fileBaseName(image.name),
        image,
        annotations: [],
        shapes: [],
        createdAt: now,
        updatedAt: now,
      }

      await saveProject(project)
      onOpen(project.id)
    } catch (error) {
      toast.error("No pudimos crear el senso", {
        description:
          error instanceof Error
            ? error.message
            : "Probá con otra imagen.",
      })
    } finally {
      setIsImporting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)

    try {
      await deleteProject(target.id)
      setSummaries((previous) =>
        previous ? previous.filter((item) => item.id !== target.id) : previous,
      )
      toast(`“${target.name}” eliminado`, {
        description: "El senso y sus anotaciones se borraron.",
      })
    } catch {
      toast.error("No pudimos eliminar el senso", {
        description: "Probá de nuevo en unos segundos.",
      })
    }
  }

  const handleDragEnter = (event: React.DragEvent) => {
    event.preventDefault()
    if (!Array.from(event.dataTransfer.types).includes("Files")) return
    dragDepth.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault()
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      event.dataTransfer.dropEffect = "copy"
    }
  }

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault()
    dragDepth.current = 0
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void handleFile(file)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-30 border-b border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-[1600px] items-stretch">
          <div className="flex shrink-0 items-center border-r border-ink px-4 sm:px-5">
            <Brand />
          </div>

          <div className="hidden flex-1 items-center gap-5 px-5 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground lg:flex">
            <span>Archivo personal</span>
            <span className="size-1 bg-ink" aria-hidden="true" />
            <span>
              {summaries === null
                ? "Cargando…"
                : `${summaries.length} ${
                    summaries.length === 1 ? "senso" : "sensos"
                  }`}
            </span>
          </div>

          <div className="ml-auto flex items-center px-3 sm:px-4">
            <Button
              type="button"
              onClick={openPicker}
              disabled={isImporting}
            >
              {isImporting ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="size-3.5" aria-hidden="true" />
              )}
              Nuevo senso
            </Button>
          </div>

          <div className="hidden items-center border-l border-ink px-4 font-mono text-[10px] uppercase tracking-[0.18em] sm:flex">
            ES
          </div>
        </div>
      </header>

      <main
        id="contenido"
        className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col border-x border-b border-ink"
      >
        <section className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink px-4 py-6 sm:px-6">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
              Archivo personal
            </p>
            <h1 className="mt-2 font-display text-[clamp(3.2rem,8vw,6.5rem)] uppercase leading-[0.8] tracking-[-0.01em]">
              Mis sensos
            </h1>
          </div>
          <span className="font-display text-5xl leading-none tabular-nums sm:text-6xl">
            {summaries === null
              ? "—"
              : String(summaries.length).padStart(2, "0")}
          </span>
        </section>

        {summaries === null ? (
          <div className="flex flex-1 items-center justify-center gap-3 border-b border-ink px-6 py-16 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Abriendo el archivo…
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <button
              type="button"
              onClick={openPicker}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              disabled={isImporting}
              className="group relative min-h-[260px] border-b border-r border-ink bg-paper p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/50 disabled:opacity-70"
            >
              <div
                className={cn(
                  "flex h-full min-h-[240px] flex-col items-center justify-center gap-3 border-2 border-dashed p-6 transition-colors",
                  isDragging
                    ? "border-ink bg-brand-soft"
                    : "border-ink/35 bg-card group-hover:border-ink group-hover:bg-brand-soft/50",
                )}
              >
                <span className="grid size-12 place-items-center border-2 border-ink bg-ink text-paper">
                  {isImporting ? (
                    <Loader2
                      className="size-5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Plus className="size-5" aria-hidden="true" />
                  )}
                </span>
                <span className="font-display text-3xl uppercase leading-none">
                  Nuevo senso
                </span>
                <span className="font-mono text-[8px] uppercase leading-relaxed tracking-[0.16em] text-muted-foreground">
                  Arrastrá o elegí una imagen
                </span>
              </div>
            </button>

            {summaries.map((summary, index) => (
              <article
                key={summary.id}
                className="group relative border-b border-r border-ink bg-card"
              >
                <button
                  type="button"
                  onClick={() => onOpen(summary.id)}
                  className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/50"
                >
                  <div className="relative aspect-[4/3] overflow-hidden border-b border-ink bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element -- miniatura local en data URL */}
                    <img
                      src={summary.thumbnail}
                      alt={`Miniatura de ${summary.name}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <span className="absolute left-2 top-2 border border-paper/50 bg-ink/85 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-paper backdrop-blur">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-2xl uppercase leading-none">
                        {summary.name}
                      </h2>
                      <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground">
                        {summary.annotationCount}{" "}
                        {summary.annotationCount === 1 ? "nota" : "notas"} ·{" "}
                        {formatDate(summary.updatedAt)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                      aria-hidden="true"
                    />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(summary)}
                  aria-label={`Eliminar ${summary.name}`}
                  title="Eliminar senso"
                  className="absolute right-2 top-2 grid size-8 place-items-center border border-ink bg-paper/90 text-ink backdrop-blur transition-colors hover:bg-destructive hover:text-white"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        )}

        {summaries?.length === 0 ? (
          <p className="border-b border-ink px-5 py-4 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            Todavía no hay sensos guardados.
          </p>
        ) : null}
      </main>

      <footer className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-2 border-x border-b border-ink bg-ink px-4 py-3 font-mono text-[8px] uppercase tracking-[0.18em] text-paper/60 sm:px-6">
        <span>SensoAR / Archivo local</span>
        <span>Tus imágenes y audios quedan en este dispositivo.</span>
      </footer>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) void handleFile(file)
        }}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent className="rounded-none border-2 border-ink">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle className="font-display text-2xl uppercase">
              ¿Eliminar “{deleteTarget?.name}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se van a borrar la imagen y sus{" "}
              {deleteTarget?.annotationCount === 1
                ? "1 anotación"
                : `${deleteTarget?.annotationCount ?? 0} anotaciones`}
              . Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Eliminar senso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Toaster position="bottom-right" theme="light" />
    </div>
  )
}
