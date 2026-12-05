"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"

import type {
  PlanPath,
  PlanPoint,
  PlanRect,
  PlanShape,
} from "@/lib/annotations"
import { createId } from "@/lib/media"
import { cn } from "@/lib/utils"

export type PlanTool = "select" | "rect" | "draw"

type PlanOverlayProps = {
  shapes: PlanShape[]
  editing: boolean
  tool: PlanTool
  color: string
  selectedId: string | null
  onSelect: (id: string | null) => void
  onToolChange: (tool: PlanTool) => void
  onChange: (shapes: PlanShape[]) => void
}

type Bounds = { x: number; y: number; width: number; height: number }
type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"

type Interaction =
  | {
      kind: "draw-rect"
      pointerId: number
      start: PlanPoint
    }
  | {
      kind: "draw-path"
      pointerId: number
      points: PlanPoint[]
    }
  | {
      kind: "move"
      pointerId: number
      id: string
      start: PlanPoint
      origin: PlanShape
    }
  | {
      kind: "resize"
      pointerId: number
      id: string
      handle: ResizeHandle
      start: PlanPoint
      origin: PlanShape
    }

const MIN_SIZE = 0.01
const MIN_DRAW_SIZE = 0.015
const PATH_STEP = 0.003

const HANDLES: Array<{ handle: ResizeHandle; left: string; top: string }> = [
  { handle: "nw", left: "0%", top: "0%" },
  { handle: "n", left: "50%", top: "0%" },
  { handle: "ne", left: "100%", top: "0%" },
  { handle: "e", left: "100%", top: "50%" },
  { handle: "se", left: "100%", top: "100%" },
  { handle: "s", left: "50%", top: "100%" },
  { handle: "sw", left: "0%", top: "100%" },
  { handle: "w", left: "0%", top: "50%" },
]

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function rectFromPoints(a: PlanPoint, b: PlanPoint): Bounds {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

function boundsOf(shape: PlanShape): Bounds {
  if (shape.type === "rect") {
    return {
      x: shape.x,
      y: shape.y,
      width: shape.width,
      height: shape.height,
    }
  }

  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0

  for (const point of shape.points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(MIN_SIZE, maxX - minX),
    height: Math.max(MIN_SIZE, maxY - minY),
  }
}

function translateShape(
  shape: PlanShape,
  dx: number,
  dy: number,
): PlanShape {
  if (shape.type === "rect") {
    return {
      ...shape,
      x: clamp01(shape.x + dx),
      y: clamp01(shape.y + dy),
    }
  }

  return {
    ...shape,
    points: shape.points.map((point) => ({
      x: clamp01(point.x + dx),
      y: clamp01(point.y + dy),
    })),
  }
}

function scaleShape(
  shape: PlanShape,
  next: Bounds,
  previous: Bounds,
): PlanShape {
  if (shape.type === "rect") {
    return {
      ...shape,
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
    }
  }

  const scaleX = next.width / Math.max(previous.width, 0.0001)
  const scaleY = next.height / Math.max(previous.height, 0.0001)

  return {
    ...shape,
    points: shape.points.map((point) => ({
      x: clamp01(next.x + (point.x - previous.x) * scaleX),
      y: clamp01(next.y + (point.y - previous.y) * scaleY),
    })),
  }
}

function resizeBounds(
  origin: Bounds,
  handle: ResizeHandle,
  dx: number,
  dy: number,
): Bounds {
  let left = origin.x
  let top = origin.y
  let right = origin.x + origin.width
  let bottom = origin.y + origin.height

  if (handle.includes("w")) {
    left = Math.min(clamp01(origin.x + dx), right - MIN_SIZE)
  }
  if (handle.includes("e")) {
    right = Math.max(clamp01(origin.x + origin.width + dx), left + MIN_SIZE)
  }
  if (handle.includes("n")) {
    top = Math.min(clamp01(origin.y + dy), bottom - MIN_SIZE)
  }
  if (handle.includes("s")) {
    bottom = Math.max(clamp01(origin.y + origin.height + dy), top + MIN_SIZE)
  }

  return { x: left, y: top, width: right - left, height: bottom - top }
}

function isPath(shape: PlanShape): shape is PlanPath {
  return shape.type === "path"
}

function isRect(shape: PlanShape): shape is PlanRect {
  return shape.type === "rect"
}

function polylinePoints(points: PlanPoint[]) {
  return points.map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ")
}

export function PlanOverlay({
  shapes,
  editing,
  tool,
  color,
  selectedId,
  onSelect,
  onToolChange,
  onChange,
}: PlanOverlayProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const interactionRef = useRef<Interaction | null>(null)
  const shapesRef = useRef(shapes)
  const [draftRect, setDraftRect] = useState<Bounds | null>(null)
  const [draftPath, setDraftPath] = useState<PlanPoint[] | null>(null)

  useEffect(() => {
    shapesRef.current = shapes
  }, [shapes])

  const selected =
    editing && tool === "select"
      ? (shapes.find((shape) => shape.id === selectedId) ?? null)
      : null
  const selectedBounds = selected ? boundsOf(selected) : null

  const pointFromEvent = useCallback(
    (event: ReactPointerEvent<Element>): PlanPoint | null => {
      const rect = rootRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return null
      return {
        x: clamp01((event.clientX - rect.left) / rect.width),
        y: clamp01((event.clientY - rect.top) / rect.height),
      }
    },
    [],
  )

  const capture = (event: ReactPointerEvent<Element>) => {
    try {
      rootRef.current?.setPointerCapture(event.pointerId)
    } catch {
      // Algunos navegadores no permiten capturar el puntero.
    }
  }

  const release = (event: ReactPointerEvent<Element>) => {
    try {
      if (rootRef.current?.hasPointerCapture(event.pointerId)) {
        rootRef.current.releasePointerCapture(event.pointerId)
      }
    } catch {
      // La captura ya se liberó.
    }
  }

  const handleRootPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (!editing) return
    if (event.pointerType === "mouse" && event.button !== 0) return

    if (tool === "select") {
      onSelect(null)
      return
    }

    const point = pointFromEvent(event)
    if (!point) return

    event.preventDefault()
    capture(event)

    if (tool === "rect") {
      interactionRef.current = {
        kind: "draw-rect",
        pointerId: event.pointerId,
        start: point,
      }
      setDraftRect({ x: point.x, y: point.y, width: 0, height: 0 })
      return
    }

    interactionRef.current = {
      kind: "draw-path",
      pointerId: event.pointerId,
      points: [point],
    }
    setDraftPath([point])
  }

  const handleRootPointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return

    const point = pointFromEvent(event)
    if (!point) return
    event.preventDefault()

    if (interaction.kind === "draw-rect") {
      setDraftRect(rectFromPoints(interaction.start, point))
      return
    }

    if (interaction.kind === "draw-path") {
      const last = interaction.points[interaction.points.length - 1]
      if (
        Math.hypot(point.x - last.x, point.y - last.y) < PATH_STEP
      ) {
        return
      }
      interaction.points = [...interaction.points, point]
      setDraftPath(interaction.points)
      return
    }

    if (interaction.kind === "move") {
      const bounds = boundsOf(interaction.origin)
      const dx = Math.min(
        Math.max(point.x - interaction.start.x, -bounds.x),
        1 - bounds.x - bounds.width,
      )
      const dy = Math.min(
        Math.max(point.y - interaction.start.y, -bounds.y),
        1 - bounds.y - bounds.height,
      )
      const moved = translateShape(interaction.origin, dx, dy)
      onChange(
        shapesRef.current.map((shape) =>
          shape.id === interaction.id ? moved : shape,
        ),
      )
      return
    }

    const originBounds = boundsOf(interaction.origin)
    const next = resizeBounds(
      originBounds,
      interaction.handle,
      point.x - interaction.start.x,
      point.y - interaction.start.y,
    )
    const resized = scaleShape(interaction.origin, next, originBounds)
    onChange(
      shapesRef.current.map((shape) =>
        shape.id === interaction.id ? resized : shape,
      ),
    )
  }

  const handleRootPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const interaction = interactionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return

    interactionRef.current = null
    release(event)

    if (interaction.kind === "draw-rect") {
      const point = pointFromEvent(event) ?? interaction.start
      const bounds = rectFromPoints(interaction.start, point)
      if (
        bounds.width >= MIN_DRAW_SIZE &&
        bounds.height >= MIN_DRAW_SIZE
      ) {
        const shape: PlanRect = {
          id: createId(),
          type: "rect",
          ...bounds,
          color,
        }
        onChange([...shapesRef.current, shape])
        onSelect(shape.id)
        onToolChange("select")
      }
      setDraftRect(null)
      return
    }

    if (interaction.kind === "draw-path") {
      const points = interaction.points
      const bounds = boundsOf({ id: "draft", type: "path", points, color })
      if (
        points.length >= 2 &&
        Math.max(bounds.width, bounds.height) >= MIN_DRAW_SIZE
      ) {
        const shape: PlanPath = {
          id: createId(),
          type: "path",
          points,
          color,
        }
        onChange([...shapesRef.current, shape])
        onSelect(shape.id)
        onToolChange("select")
      }
      setDraftPath(null)
    }
  }

  const startMove = (
    event: ReactPointerEvent<Element>,
    shape: PlanShape,
  ) => {
    if (!editing || tool !== "select") return
    if (event.pointerType === "mouse" && event.button !== 0) return

    const point = pointFromEvent(event)
    if (!point) return

    event.stopPropagation()
    event.preventDefault()
    onSelect(shape.id)
    capture(event)
    interactionRef.current = {
      kind: "move",
      pointerId: event.pointerId,
      id: shape.id,
      start: point,
      origin: shape,
    }
  }

  const startResize = (
    event: ReactPointerEvent<HTMLButtonElement>,
    shape: PlanShape,
    handle: ResizeHandle,
  ) => {
    const point = pointFromEvent(event)
    if (!point) return

    event.stopPropagation()
    event.preventDefault()
    capture(event)
    interactionRef.current = {
      kind: "resize",
      pointerId: event.pointerId,
      id: shape.id,
      handle,
      start: point,
      origin: shape,
    }
  }

  const interactive = editing && tool === "select"

  return (
    <div
      ref={rootRef}
      aria-hidden={!editing}
      data-plan-overlay="true"
      onPointerDown={handleRootPointerDown}
      onPointerMove={handleRootPointerMove}
      onPointerUp={handleRootPointerUp}
      onPointerCancel={handleRootPointerUp}
      className={cn(
        "absolute inset-0 z-[15]",
        editing ? "touch-none" : "pointer-events-none",
        editing && tool !== "select" && "cursor-crosshair",
      )}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
      >
        {shapes.filter(isPath).map((path) => (
          <g
            key={path.id}
            className={cn(
              interactive ? "pointer-events-auto cursor-move" : "pointer-events-none",
            )}
            onPointerDown={(event) => startMove(event, path)}
          >
            <polyline
              points={polylinePoints(path.points)}
              fill="none"
              stroke="transparent"
              strokeWidth={18}
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={polylinePoints(path.points)}
              fill="none"
              stroke={path.color}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}

        {draftPath ? (
          <polyline
            points={polylinePoints(draftPath)}
            fill="none"
            stroke={color}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>

      {shapes.filter(isRect).map((rect) => (
        <div
          key={rect.id}
          data-plan-shape="true"
          onPointerDown={(event) => startMove(event, rect)}
          className={cn(
            "absolute border-2",
            interactive
              ? "pointer-events-auto cursor-move"
              : "pointer-events-none",
          )}
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`,
            borderColor: rect.color,
            backgroundColor: `${rect.color}1f`,
          }}
        />
      ))}

      {draftRect ? (
        <div
          className="pointer-events-none absolute border-2 border-dashed"
          style={{
            left: `${draftRect.x * 100}%`,
            top: `${draftRect.y * 100}%`,
            width: `${draftRect.width * 100}%`,
            height: `${draftRect.height * 100}%`,
            borderColor: color,
            backgroundColor: `${color}1f`,
          }}
        />
      ) : null}

      {selected && selectedBounds ? (
        <div
          className="pointer-events-none absolute border border-dashed"
          style={{
            left: `${selectedBounds.x * 100}%`,
            top: `${selectedBounds.y * 100}%`,
            width: `${selectedBounds.width * 100}%`,
            height: `${selectedBounds.height * 100}%`,
            borderColor: selected.color,
          }}
        >
          {HANDLES.map(({ handle, left, top }) => (
            <button
              key={handle}
              type="button"
              aria-label={`Ajustar forma (${handle})`}
              onPointerDown={(event) => startResize(event, selected, handle)}
              className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border bg-white shadow-[0_1px_2px_rgba(17,17,15,0.28)] after:absolute after:-inset-1.5 after:content-[''] active:cursor-grabbing"
              style={{ left, top, borderColor: selected.color }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
