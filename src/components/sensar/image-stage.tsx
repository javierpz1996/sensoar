"use client"

import { useEffect, useRef, useState } from "react"
import {
  Check,
  Eraser,
  ImageIcon,
  MousePointer2,
  MousePointerClick,
  Pencil,
  PencilRuler,
  Plus,
  Square,
  Trash2,
  X,
} from "lucide-react"

import { PlanOverlay, type PlanTool } from "@/components/sensar/plan-overlay"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type {
  Annotation,
  PlanShape,
  WorkspaceImage,
} from "@/lib/annotations"
import { PIN_COLORS, padIndex } from "@/lib/colors"
import { cn } from "@/lib/utils"

type ImageStageProps = {
  image: WorkspaceImage
  annotations: Annotation[]
  shapes: PlanShape[]
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: (x: number, y: number) => void
  onMove: (id: string, x: number, y: number) => void
  onShapesChange: (shapes: PlanShape[]) => void
}

type DragState = {
  id: string
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  moved: boolean
}

const DRAG_THRESHOLD = 4

function clamp(value: number) {
  return Math.min(1, Math.max(0, value))
}

function pinTitle(annotation: Annotation) {
  const text = annotation.text.trim()
  if (text) return text.length > 60 ? `${text.slice(0, 60)}…` : text
  return annotation.audio ? "Nota de voz" : "Anotación vacía"
}

export function ImageStage({
  image,
  annotations,
  shapes,
  selectedId,
  onSelect,
  onAdd,
  onMove,
  onShapesChange,
}: ImageStageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef(false)
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const frameRef = useRef<number | null>(null)
  const pendingMoveRef = useRef<{ id: string; x: number; y: number } | null>(
    null,
  )
  const onMoveRef = useRef(onMove)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [placingNote, setPlacingNote] = useState(false)
  const [editingPlan, setEditingPlan] = useState(false)
  const [planTool, setPlanTool] = useState<PlanTool>("rect")
  const [planColor, setPlanColor] = useState<string>(PIN_COLORS[0])
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)

  useEffect(() => {
    onMoveRef.current = onMove
  }, [onMove])

  const exitPlanEditing = () => {
    setEditingPlan(false)
    setSelectedShapeId(null)
  }

  const togglePlanEditing = () => {
    setPlacingNote(false)
    if (editingPlan) {
      exitPlanEditing()
      return
    }
    setPlanTool(shapes.length > 0 ? "select" : "rect")
    setSelectedShapeId(null)
    setEditingPlan(true)
  }

  const togglePlacingNote = () => {
    setEditingPlan(false)
    setSelectedShapeId(null)
    setPlacingNote((previous) => !previous)
  }

  const deleteSelectedShape = () => {
    if (!selectedShapeId) return
    onShapesChange(shapes.filter((shape) => shape.id !== selectedShapeId))
    setSelectedShapeId(null)
  }

  const clearShapes = () => {
    if (shapes.length === 0) return
    if (
      !window.confirm(
        "¿Borrar todos los cuadrados y trazos dibujados sobre el plano?",
      )
    ) {
      return
    }
    onShapesChange([])
    setSelectedShapeId(null)
  }

  const pickPlanColor = (color: string) => {
    setPlanColor(color)
    if (!selectedShapeId) return
    onShapesChange(
      shapes.map((shape) =>
        shape.id === selectedShapeId ? { ...shape, color } : shape,
      ),
    )
  }

  useEffect(() => {
    if (!editingPlan) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditingPlan(false)
        setSelectedShapeId(null)
        return
      }

      if (event.key !== "Delete" && event.key !== "Backspace") return

      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return
      }

      if (!selectedShapeId) return

      event.preventDefault()
      onShapesChange(shapes.filter((shape) => shape.id !== selectedShapeId))
      setSelectedShapeId(null)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [editingPlan, selectedShapeId, shapes, onShapesChange])

  useEffect(() => {
    if (!placingNote) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlacingNote(false)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [placingNote])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current)
    }
  }, [])

  const scheduleMove = (id: string, x: number, y: number) => {
    pendingMoveRef.current = { id, x, y }
    if (frameRef.current !== null) return

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      const pending = pendingMoveRef.current
      pendingMoveRef.current = null
      if (pending) onMoveRef.current(pending.id, pending.x, pending.y)
    })
  }

  const handleImageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (editingPlan) return
    if (!placingNote) return
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if ((event.target as HTMLElement).closest("[data-pin]")) return

    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    onAdd(x, y)
    setPlacingNote(false)
  }

  const startPinDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    annotation: Annotation,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return

    const wrapper = wrapperRef.current
    if (!wrapper) return
    const rect = wrapper.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const pointerX = (event.clientX - rect.left) / rect.width
    const pointerY = (event.clientY - rect.top) / rect.height

    dragRef.current = {
      id: annotation.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: annotation.x - pointerX,
      offsetY: annotation.y - pointerY,
      moved: false,
    }
    suppressClickRef.current = false

    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Algunos navegadores no permiten capturar el puntero.
    }
  }

  const movePin = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const wrapper = wrapperRef.current
    if (!wrapper) return

    const distance = Math.hypot(
      event.clientX - drag.startX,
      event.clientY - drag.startY,
    )

    if (!drag.moved && distance < DRAG_THRESHOLD) return

    if (!drag.moved) {
      drag.moved = true
      setDraggingId(drag.id)
    }

    const rect = wrapper.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const x = clamp(
      (event.clientX - rect.left) / rect.width + drag.offsetX,
    )
    const y = clamp(
      (event.clientY - rect.top) / rect.height + drag.offsetY,
    )

    scheduleMove(drag.id, x, y)
    event.preventDefault()
  }

  const endPinDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    if (drag.moved) {
      suppressClickRef.current = true
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current)
      suppressTimerRef.current = setTimeout(() => {
        suppressClickRef.current = false
      }, 400)
    }

    dragRef.current = null
    setDraggingId(null)

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      // La captura ya se liberó.
    }
  }

  const handlePinClick = (
    event: React.MouseEvent<HTMLButtonElement>,
    id: string,
  ) => {
    event.stopPropagation()
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    onSelect(id)
  }

  const nudgePin = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    annotation: Annotation,
  ) => {
    const step = event.shiftKey ? 0.05 : 0.01
    let dx = 0
    let dy = 0

    switch (event.key) {
      case "ArrowLeft":
        dx = -step
        break
      case "ArrowRight":
        dx = step
        break
      case "ArrowUp":
        dy = -step
        break
      case "ArrowDown":
        dy = step
        break
      default:
        return
    }

    event.preventDefault()
    onMove(
      annotation.id,
      clamp(annotation.x + dx),
      clamp(annotation.y + dy),
    )
  }

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Imagen">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden shrink-0 border border-ink bg-ink px-1.5 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-paper sm:inline">
            Fig. 01
          </span>
          <ImageIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <p
            className="max-w-[40ch] truncate text-xs font-bold uppercase tracking-[0.08em]"
            title={image.name}
          >
            {image.name}
          </p>
          <span className="hidden font-mono text-[9px] tabular-nums text-muted-foreground sm:inline">
            {image.width} × {image.height}
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <Badge variant="outline" className="hidden sm:inline-flex">
            {editingPlan
              ? `${shapes.length} ${shapes.length === 1 ? "forma" : "formas"}`
              : `${annotations.length} / 40`}
          </Badge>
          {editingPlan ? (
            <Button
              type="button"
              size="sm"
              variant="success"
              onClick={exitPlanEditing}
              className="h-9 flex-1 sm:h-8 sm:flex-none"
            >
              <Check className="size-3.5" aria-hidden="true" />
              Listo
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={togglePlanEditing}
                className="h-9 flex-1 bg-brand-soft hover:bg-brand hover:text-ink sm:h-8 sm:flex-none"
              >
                <PencilRuler className="size-3.5" aria-hidden="true" />
                Editar plano
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={placingNote}
                onClick={togglePlacingNote}
                className={cn(
                  "h-9 flex-1 sm:h-8 sm:flex-none",
                  placingNote &&
                    "border-ink bg-brand text-ink hover:bg-brand/85 hover:text-ink",
                )}
              >
                {placingNote ? (
                  <X className="size-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5" aria-hidden="true" />
                )}
                {placingNote ? "Cancelar" : "Nueva anotación"}
              </Button>
            </>
          )}
        </div>
      </div>

      {editingPlan ? (
        <div className="flex flex-wrap items-center gap-1.5 border-2 border-ink bg-card p-2">
          <Button
            type="button"
            size="xs"
            variant={planTool === "select" ? "default" : "outline"}
            aria-pressed={planTool === "select"}
            title="Tocá una forma para seleccionarla, moverla y ajustarla"
            onClick={() => setPlanTool("select")}
            className={cn(
              "h-9 flex-1 sm:h-7 sm:flex-none",
              planTool === "select" &&
                "bg-brand text-ink hover:bg-brand/85 hover:text-ink",
            )}
          >
            <MousePointer2 className="size-3" aria-hidden="true" />
            Seleccionar
          </Button>
          <Button
            type="button"
            size="xs"
            variant={planTool === "rect" ? "default" : "outline"}
            aria-pressed={planTool === "rect"}
            title="Arrastrá sobre el plano para dibujar un cuadrado"
            onClick={() => setPlanTool("rect")}
            className={cn(
              "h-9 flex-1 sm:h-7 sm:flex-none",
              planTool === "rect" &&
                "bg-brand text-ink hover:bg-brand/85 hover:text-ink",
            )}
          >
            <Square className="size-3" aria-hidden="true" />
            Cuadrado
          </Button>
          <Button
            type="button"
            size="xs"
            variant={planTool === "draw" ? "default" : "outline"}
            aria-pressed={planTool === "draw"}
            title="Dibujá libremente con el mouse o el dedo"
            onClick={() => setPlanTool("draw")}
            className={cn(
              "h-9 flex-1 sm:h-7 sm:flex-none",
              planTool === "draw" &&
                "bg-brand text-ink hover:bg-brand/85 hover:text-ink",
            )}
          >
            <Pencil className="size-3" aria-hidden="true" />
            Dibujo libre
          </Button>

          <div className="mx-1 flex items-center gap-1.5 border-l border-ink/20 pl-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
              Color
            </span>
            {PIN_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Usar color ${color}`}
                aria-pressed={planColor === color}
                title="Cambiar el color de la forma nueva o seleccionada"
                onClick={() => pickPlanColor(color)}
                className={cn(
                  "size-6 border border-ink transition-transform hover:scale-110 sm:size-5",
                  planColor === color &&
                    "ring-2 ring-ink ring-offset-1 ring-offset-card",
                )}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>

          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
            <Button
              type="button"
              size="xs"
              variant="destructive"
              disabled={!selectedShapeId}
              title="Eliminar la forma seleccionada"
              onClick={deleteSelectedShape}
              className="h-9 sm:h-7"
            >
              <Trash2 className="size-3" aria-hidden="true" />
              Borrar
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={shapes.length === 0}
              title="Eliminar todas las formas del plano"
              onClick={clearShapes}
              className="h-9 text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-7"
            >
              <Eraser className="size-3" aria-hidden="true" />
              Vaciar todo
            </Button>
          </div>
        </div>
      ) : null}

      <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden border-2 border-ink bg-[#e9e6dc] p-2.5 sm:p-5">
        <div
          aria-hidden="true"
          className="bg-halftone pointer-events-none absolute inset-0 text-ink opacity-[0.12]"
        />
        <div
          aria-hidden="true"
          className="absolute left-3 top-3 z-20 hidden border border-ink bg-paper px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] sm:block"
        >
          {editingPlan
            ? "Modo plano"
            : placingNote
              ? "Colocando nota"
              : "Modo anotación"}
        </div>

        <div
          ref={wrapperRef}
          className={cn(
            "relative z-10 max-w-full touch-manipulation select-none",
            placingNote && !editingPlan ? "cursor-crosshair" : "cursor-default",
          )}
          onClick={handleImageClick}
        >
          {/* La imagen es el contenido principal de la app: dimensiones explícitas para evitar CLS. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen local (data URL) subida por el usuario */}
          <img
            src={image.dataUrl}
            alt={`Imagen anotada: ${image.name}`}
            width={image.width}
            height={image.height}
            draggable={false}
            className="block h-auto max-h-[58dvh] w-auto max-w-full border border-ink object-contain shadow-[6px_6px_0_0_rgba(17,17,15,0.22)] lg:max-h-[calc(100dvh-13rem)]"
          />

          <PlanOverlay
            key={editingPlan ? "plan-edit" : "plan-view"}
            shapes={shapes}
            editing={editingPlan}
            tool={planTool}
            color={planColor}
            selectedId={selectedShapeId}
            onSelect={setSelectedShapeId}
            onToolChange={setPlanTool}
            onChange={onShapesChange}
          />

          {editingPlan
            ? null
            : annotations.map((annotation, index) => {
            const active = annotation.id === selectedId
            const dragging = annotation.id === draggingId

            return (
              <button
                key={annotation.id}
                type="button"
                data-pin="true"
                data-dragging={dragging ? "true" : undefined}
                onPointerDown={(event) => startPinDrag(event, annotation)}
                onPointerMove={movePin}
                onPointerUp={endPinDrag}
                onPointerCancel={endPinDrag}
                onClick={(event) => handlePinClick(event, annotation.id)}
                onKeyDown={(event) => nudgePin(event, annotation)}
                aria-label={`Anotación ${padIndex(index)}: ${pinTitle(
                  annotation,
                )}. Arrastrá para mover o usá las flechas.`}
                aria-current={active ? "true" : undefined}
                title={`${padIndex(index)} · ${pinTitle(
                  annotation,
                )}\nArrastrá para mover`}
                className={cn(
                  "absolute z-20 flex size-6 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab items-center justify-center rounded-full border-2 border-white font-mono text-[10px] font-bold text-white shadow-[0_0_0_1px_var(--ink)] transition-transform duration-150 after:absolute after:-inset-1.5 after:content-[''] hover:scale-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/60 active:cursor-grabbing",
                  active &&
                    "scale-110 ring-2 ring-brand ring-offset-2 ring-offset-paper",
                  dragging &&
                    "z-30 scale-125 cursor-grabbing ring-4 ring-brand ring-offset-2 ring-offset-paper",
                )}
                style={{
                  left: `${annotation.x * 100}%`,
                  top: `${annotation.y * 100}%`,
                  backgroundColor: annotation.color,
                }}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 animate-ping rounded-full opacity-30"
                    style={{ backgroundColor: annotation.color }}
                  />
                ) : null}
                <span className="relative">{padIndex(index)}</span>
              </button>
            )
          })}

          {placingNote && !editingPlan ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
              <p className="inline-flex items-center gap-2 border border-ink bg-brand px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink shadow-[3px_3px_0_0_var(--ink)]">
                <MousePointerClick
                  className="size-4"
                  aria-hidden="true"
                />
                Tocá la imagen para colocar la anotación
              </p>
            </div>
          ) : !editingPlan && annotations.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
              <p className="inline-flex items-center gap-1.5 border border-paper/30 bg-ink/90 px-3 py-1.5 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-paper backdrop-blur">
                <MousePointerClick
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                Tocá “Nueva anotación” y después la imagen
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <p className="text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-muted-foreground">
        {placingNote
          ? "Tocá la imagen donde va la nueva anotación · Esc para cancelar"
          : editingPlan
            ? planTool === "rect"
              ? "Arrastrá sobre el plano para dibujar un cuadrado"
              : planTool === "draw"
                ? "Dibujá libremente con el mouse o el dedo"
                : "Tocá un cuadrado para seleccionarlo · arrastrá las puntas para achicarlo o agrandarlo"
            : "Tocá una anotación para editarla · arrastrala para moverla"}
      </p>
    </section>
  )
}
