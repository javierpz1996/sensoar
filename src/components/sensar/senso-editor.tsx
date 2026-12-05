"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AnnotationEditor } from "@/components/sensar/annotation-editor"
import { AnnotationList } from "@/components/sensar/annotation-list"
import { AppHeader } from "@/components/sensar/app-header"
import { Brand } from "@/components/sensar/brand"
import { ImageStage } from "@/components/sensar/image-stage"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Toaster } from "@/components/ui/sonner"
import type { RecordingResult } from "@/hooks/use-audio-recorder"
import { useMediaQuery } from "@/hooks/use-media-query"
import type {
  Annotation,
  AnnotationAudio,
  PlanShape,
  SensoProject,
  SeparationSource,
} from "@/lib/annotations"
import { audioDataUrlToWav } from "@/lib/audio"
import { colorForIndex, padIndex } from "@/lib/colors"
import { createId } from "@/lib/media"
import {
  deleteProject,
  loadProject,
  saveProject,
} from "@/lib/storage"

const MAX_ANNOTATIONS = 40

type AnnotationPatch = Partial<
  Pick<
    Annotation,
    | "text"
    | "audio"
    | "transcript"
    | "items"
    | "itemsSource"
    | "transcriptionStatus"
    | "recordedAt"
  >
>

type SensoEditorProps = {
  projectId: string
  onBack: () => void
}

function truncate(value: string, max = 70) {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

export function SensoEditor({ projectId, onBack }: SensoEditorProps) {
  const [project, setProject] = useState<SensoProject | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [separatingIds, setSeparatingIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [transcribingIds, setTranscribingIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [deleteOpen, setDeleteOpen] = useState(false)

  const saveErrorShown = useRef(false)
  const projectRef = useRef<SensoProject | null>(null)
  const deletedRef = useRef(false)
  const isMobile = useMediaQuery("(max-width: 1023px)")

  useEffect(() => {
    projectRef.current = project
  }, [project])

  useEffect(() => {
    let cancelled = false

    loadProject(projectId)
      .then((stored) => {
        if (cancelled) return
        if (stored) {
          setProject(stored)
        } else {
          setLoadFailed(true)
        }
      })
      .finally(() => {
        if (!cancelled) setHydrated(true)
      })

    return () => {
      cancelled = true
    }
  }, [projectId])

  useEffect(() => {
    if (!hydrated || !project) return

    const timeout = setTimeout(() => {
      if (deletedRef.current) return
      saveProject(project)
        .then(() => {
          saveErrorShown.current = false
        })
        .catch(() => {
          if (saveErrorShown.current) return
          saveErrorShown.current = true
          toast.error("No pudimos guardar los cambios", {
            id: "save-error",
            description:
              "El almacenamiento local está lleno. Probá con una imagen más liviana o menos audio.",
          })
        })
    }, 400)

    return () => clearTimeout(timeout)
  }, [project, hydrated])

  useEffect(() => {
    const flush = () => {
      if (!deletedRef.current && projectRef.current) {
        void saveProject(projectRef.current)
      }
    }

    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [])

  useEffect(() => {
    document.title = project
      ? `${project.name} · SensoAR`
      : "SensoAR — Archivo visual"
  }, [project])

  const goBack = useCallback(() => {
    if (!deletedRef.current && projectRef.current) {
      void saveProject(projectRef.current)
    }
    onBack()
  }, [onBack])

  const selected =
    project?.annotations.find((annotation) => annotation.id === selectedId) ??
    null

  const addAnnotation = useCallback(
    (x: number, y: number) => {
      if (!project) return
      if (project.annotations.length >= MAX_ANNOTATIONS) {
        toast.error("Llegaste al límite de anotaciones", {
          id: "annotation-limit",
          description: `Este senso admite hasta ${MAX_ANNOTATIONS} puntos.`,
        })
        return
      }

      const now = Date.now()
      const annotation: Annotation = {
        id: createId(),
        x,
        y,
        text: "",
        audio: null,
        transcript: "",
        items: [],
        itemsSource: null,
        transcriptionStatus: null,
        recordedAt: null,
        color: colorForIndex(project.annotations.length),
        createdAt: now,
        updatedAt: now,
      }

      setProject((previous) =>
        previous
          ? {
              ...previous,
              annotations: [...previous.annotations, annotation],
              updatedAt: now,
            }
          : previous,
      )
      setSelectedId(annotation.id)
    },
    [project],
  )

  const updateAnnotation = useCallback(
    (id: string, patch: AnnotationPatch) => {
      setProject((previous) =>
        previous
          ? {
              ...previous,
              updatedAt: Date.now(),
              annotations: previous.annotations.map((annotation) =>
                annotation.id === id
                  ? { ...annotation, ...patch, updatedAt: Date.now() }
                  : annotation,
              ),
            }
          : previous,
      )
    },
    [],
  )

  const moveAnnotation = useCallback((id: string, x: number, y: number) => {
    setProject((previous) =>
      previous
        ? {
            ...previous,
            updatedAt: Date.now(),
            annotations: previous.annotations.map((annotation) =>
              annotation.id === id
                ? {
                    ...annotation,
                    x: Math.min(1, Math.max(0, x)),
                    y: Math.min(1, Math.max(0, y)),
                    updatedAt: Date.now(),
                  }
                : annotation,
            ),
          }
        : previous,
    )
  }, [])

  const updateShapes = useCallback((shapes: PlanShape[]) => {
    setProject((previous) =>
      previous
        ? {
            ...previous,
            shapes,
            updatedAt: Date.now(),
          }
        : previous,
    )
  }, [])

  const separateAnnotation = useCallback(
    async (id: string, transcript: string) => {
      const clean = transcript.trim()
      if (!clean) return

      setSeparatingIds((previous) => new Set(previous).add(id))

      try {
        const response = await fetch("/api/ai/separate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: clean }),
        })
        const data = (await response.json()) as {
          items?: unknown
          source?: SeparationSource
          notice?: string
          error?: string
        }

        if (!response.ok) {
          throw new Error(data.error ?? "No se pudo separar la transcripción.")
        }

        const items = Array.isArray(data.items)
          ? data.items.filter(
              (item): item is string =>
                typeof item === "string" && item.trim().length > 0,
            )
          : []

        if (items.length === 0) {
          throw new Error("No se detectaron puntos en la transcripción.")
        }

        setProject((previous) =>
          previous
            ? {
                ...previous,
                updatedAt: Date.now(),
                annotations: previous.annotations.map((annotation) =>
                  annotation.id === id &&
                  annotation.transcript.trim() === clean
                    ? {
                        ...annotation,
                        items,
                        itemsSource: data.source === "ai" ? "ai" : "local",
                        updatedAt: Date.now(),
                      }
                    : annotation,
                ),
              }
            : previous,
        )

        if (data.notice?.includes("No se pudo")) {
          toast.warning("La IA no respondió", {
            description: "Separamos la transcripción localmente.",
          })
        }
      } catch (error) {
        console.error(error)
        toast.error("No pudimos separar la transcripción", {
          description:
            error instanceof Error
              ? error.message
              : "La transcripción quedó guardada. Probá de nuevo.",
        })
      } finally {
        setSeparatingIds((previous) => {
          const next = new Set(previous)
          next.delete(id)
          return next
        })
      }
    },
    [],
  )

  /**
   * Pide a la IA una transcripción del audio real (mejor que la del
   * navegador) y recién después separa los puntos. Si la IA no está
   * disponible, usa la transcripción del navegador como respaldo.
   */
  const refineTranscription = useCallback(
    async (id: string, audio: AnnotationAudio, fallback: string) => {
      setTranscribingIds((previous) => new Set(previous).add(id))

      let improved: string | null = null

      try {
        const wav = await audioDataUrlToWav(
          audio.dataUrl,
          120,
          audio.duration,
        )
        const response = await fetch("/api/ai/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio: wav.base64,
            format: "wav",
            duration: wav.duration,
          }),
        })

        if (response.ok) {
          const data = (await response.json()) as {
            transcript?: unknown
            available?: boolean
          }

          if (data.available && typeof data.transcript === "string") {
            improved = data.transcript.trim()
          }
        }
      } catch (error) {
        console.error(error)
      } finally {
        setTranscribingIds((previous) => {
          const next = new Set(previous)
          next.delete(id)
          return next
        })
      }

      const browserText = fallback.trim()
      const finalText = improved?.trim() || browserText

      if (!finalText) {
        // La IA escuchó el audio pero no encontró voz: reflejamos el estado.
        if (improved !== null) {
          setProject((previous) =>
            previous
              ? {
                  ...previous,
                  updatedAt: Date.now(),
                  annotations: previous.annotations.map((annotation) =>
                    annotation.id === id &&
                    annotation.audio?.dataUrl === audio.dataUrl
                      ? {
                          ...annotation,
                          transcript: "",
                          items: [],
                          itemsSource: null,
                          transcriptionStatus: "empty",
                          updatedAt: Date.now(),
                        }
                      : annotation,
                  ),
                }
              : previous,
          )
        }
        return
      }

      setProject((previous) =>
        previous
          ? {
              ...previous,
              updatedAt: Date.now(),
              annotations: previous.annotations.map((annotation) =>
                annotation.id === id &&
                annotation.audio?.dataUrl === audio.dataUrl
                  ? {
                      ...annotation,
                      transcript: finalText,
                      transcriptionStatus: "ok",
                      updatedAt: Date.now(),
                    }
                  : annotation,
              ),
            }
          : previous,
      )

      void separateAnnotation(id, finalText)
    },
    [separateAnnotation],
  )

  const handleAudioRecorded = useCallback(
    (id: string, result: RecordingResult) => {
      const audio: AnnotationAudio = {
        dataUrl: result.dataUrl,
        mimeType: result.mimeType,
        duration: result.duration,
      }

      updateAnnotation(id, {
        audio,
        transcript: result.transcript,
        items: [],
        itemsSource: null,
        transcriptionStatus: result.speechStatus,
        recordedAt: Date.now(),
      })

      void refineTranscription(id, audio, result.transcript)
    },
    [refineTranscription, updateAnnotation],
  )

  const deleteAnnotation = useCallback(
    (id: string) => {
      if (!project) return
      const index = project.annotations.findIndex(
        (annotation) => annotation.id === id,
      )
      if (index === -1) return

      const annotation = project.annotations[index]

      setProject((previous) =>
        previous
          ? {
              ...previous,
              updatedAt: Date.now(),
              annotations: previous.annotations.filter(
                (item) => item.id !== id,
              ),
            }
          : previous,
      )
      if (selectedId === id) setSelectedId(null)

      const preview = annotation.text.trim()
        ? truncate(annotation.text.trim())
        : (annotation.transcript ?? "").trim()
          ? truncate((annotation.transcript ?? "").trim())
          : annotation.audio
            ? "Nota de voz"
            : "Sin contenido"

      toast(`Anotación ${padIndex(index)} eliminada`, {
        description: preview,
        duration: 7000,
        action: {
          label: "Deshacer",
          onClick: () => {
            setProject((previous) => {
              if (!previous) return previous
              if (previous.annotations.some((item) => item.id === id)) {
                return previous
              }
              const next = [...previous.annotations]
              next.splice(Math.min(index, next.length), 0, annotation)
              return {
                ...previous,
                annotations: next,
                updatedAt: Date.now(),
              }
            })
            setSelectedId(id)
          },
        },
      })
    },
    [project, selectedId],
  )

  const closeEditor = useCallback(() => setSelectedId(null), [])

  const handleDeleteProject = useCallback(async () => {
    if (!project) return
    deletedRef.current = true
    try {
      await deleteProject(project.id)
      onBack()
    } catch {
      deletedRef.current = false
      toast.error("No pudimos eliminar el senso", {
        description: "Probá de nuevo en unos segundos.",
      })
    }
  }, [onBack, project])

  const editor = selected ? (
    <AnnotationEditor
      annotation={selected}
      index={
        project?.annotations.findIndex(
          (annotation) => annotation.id === selected.id,
        ) ?? 0
      }
      isSeparating={separatingIds.has(selected.id)}
      isTranscribing={transcribingIds.has(selected.id)}
      onChange={(patch) => updateAnnotation(selected.id, patch)}
      onAudioRecorded={(result) =>
        handleAudioRecorded(selected.id, result)
      }
      onSeparate={() =>
        void separateAnnotation(selected.id, selected.transcript ?? "")
      }
      onDelete={() => deleteAnnotation(selected.id)}
      onClose={closeEditor}
      className="min-h-0 flex-1"
    />
  ) : null

  const annotationList = project ? (
    <AnnotationList
      annotations={project.annotations}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onDelete={deleteAnnotation}
    />
  ) : null

  if (!hydrated) {
    return (
      <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink text-paper">
        <div
          aria-hidden="true"
          className="bg-halftone absolute inset-0 opacity-[0.12]"
        />
        <div className="relative flex flex-col items-center gap-5 text-center">
          <p className="select-none font-display text-6xl uppercase leading-none text-outline-paper">
            SensoAR
          </p>
          <p
            className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-paper/60"
            aria-live="polite"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Abriendo el senso…
          </p>
        </div>
      </div>
    )
  }

  if (loadFailed || !project) {
    return (
      <div className="flex min-h-dvh flex-col bg-paper">
        <header className="border-b border-ink px-4 py-4">
          <Brand />
        </header>
        <main className="grid flex-1 place-items-center p-6">
          <div className="max-w-md border-2 border-ink bg-card p-8 text-center shadow-[8px_8px_0_0_var(--brand)]">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
              404 / Senso
            </p>
            <h1 className="mt-3 font-display text-5xl uppercase leading-[0.9]">
              No encontramos este senso
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Puede que se haya eliminado o que el enlace esté incompleto.
            </p>
            <Button type="button" className="mt-6" onClick={onBack}>
              Volver al archivo
            </Button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:border focus:border-ink focus:bg-brand focus:px-3 focus:py-2 focus:font-mono focus:text-[10px] focus:uppercase focus:tracking-[0.14em] focus:text-ink"
      >
        Saltar al contenido
      </a>

      <AppHeader
        projectName={project.name}
        annotationCount={project.annotations.length}
        onBack={goBack}
        onDelete={() => setDeleteOpen(true)}
      />

      <main
        id="contenido"
        className="mx-auto grid w-full max-w-[1600px] flex-1 border-x border-b border-ink bg-paper lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start"
      >
        <div className="min-w-0 border-ink p-3 sm:p-5 lg:border-r">
          <ImageStage
            image={project.image}
            annotations={project.annotations}
            shapes={project.shapes ?? []}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onAdd={addAnnotation}
            onMove={moveAnnotation}
            onShapesChange={updateShapes}
          />
        </div>

        <aside className="hidden bg-card lg:block">
          <div className="sticky top-16 flex h-[calc(100dvh-4rem)] flex-col overflow-hidden bg-card">
            {editor ?? annotationList}
          </div>
        </aside>

        <div className="border-t border-ink lg:hidden">
          <div className="bg-card">{annotationList}</div>
        </div>
      </main>

      <Sheet
        open={isMobile && Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) closeEditor()
        }}
      >
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="max-h-[88dvh] gap-0 overflow-hidden rounded-none border-t-2 border-ink p-0 sm:max-w-none"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Editar anotación</SheetTitle>
            <SheetDescription>
              Agregá texto o una nota de voz a este punto de la imagen.
            </SheetDescription>
          </SheetHeader>
          <div className="flex max-h-[88dvh] min-h-0 flex-col">{editor}</div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="rounded-none border-2 border-ink">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle className="font-display text-2xl uppercase">
              ¿Eliminar este senso?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se van a borrar la imagen y sus{" "}
              {project.annotations.length === 1
                ? "1 anotación"
                : `${project.annotations.length} anotaciones`}
              . Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteProject()}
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
