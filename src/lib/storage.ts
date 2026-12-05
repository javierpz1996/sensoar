import type {
  Annotation,
  PlanPoint,
  PlanShape,
  SensoProject,
  SensoSummary,
  SeparationSource,
  TranscriptionStatus,
  Workspace,
  WorkspaceImage,
} from "@/lib/annotations"
import { createThumbnail, fileBaseName } from "@/lib/media"

const INDEX_KEY = "sensar:index"
const MIGRATION_KEY = "sensar:migrated-indexeddb"
const projectKey = (id: string) => `sensar:project:${id}`

const TRANSCRIPTION_STATUSES: TranscriptionStatus[] = [
  "ok",
  "empty",
  "unsupported",
  "error",
]

const SEPARATION_SOURCES: SeparationSource[] = ["ai", "local"]

let migrationPromise: Promise<void> | null = null

function normalizeAnnotation(value: unknown): Annotation {
  const annotation = (value ?? {}) as Partial<Annotation>
  return {
    ...(annotation as Annotation),
    text: typeof annotation.text === "string" ? annotation.text : "",
    audio:
      annotation.audio &&
      typeof annotation.audio === "object" &&
      typeof annotation.audio.dataUrl === "string"
        ? annotation.audio
        : null,
    transcript:
      typeof annotation.transcript === "string" ? annotation.transcript : "",
    items: Array.isArray(annotation.items)
      ? annotation.items.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
    itemsSource: SEPARATION_SOURCES.includes(
      annotation.itemsSource as SeparationSource,
    )
      ? (annotation.itemsSource as SeparationSource)
      : null,
    transcriptionStatus: TRANSCRIPTION_STATUSES.includes(
      annotation.transcriptionStatus as TranscriptionStatus,
    )
      ? (annotation.transcriptionStatus as TranscriptionStatus)
      : null,
  }
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function normalizePlanPoint(value: unknown): PlanPoint | null {
  if (!value || typeof value !== "object") return null
  const point = value as Partial<PlanPoint>
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null
  return { x: clamp01(Number(point.x)), y: clamp01(Number(point.y)) }
}

function normalizePlanShape(value: unknown): PlanShape | null {
  if (!value || typeof value !== "object") return null
  const shape = value as Record<string, unknown>
  if (typeof shape.id !== "string" || !shape.id) return null

  const color =
    typeof shape.color === "string" && shape.color ? shape.color : "#d93a1a"

  if (shape.type === "rect") {
    const x = Number(shape.x)
    const y = Number(shape.y)
    const width = Number(shape.width)
    const height = Number(shape.height)
    if (![x, y, width, height].every(Number.isFinite)) return null

    const nextX = clamp01(x)
    const nextY = clamp01(y)
    return {
      id: shape.id,
      type: "rect",
      x: nextX,
      y: nextY,
      width: Math.min(clamp01(width), 1 - nextX),
      height: Math.min(clamp01(height), 1 - nextY),
      color,
    }
  }

  if (shape.type === "path" && Array.isArray(shape.points)) {
    const points = shape.points
      .map(normalizePlanPoint)
      .filter((point): point is PlanPoint => point !== null)
    if (points.length < 2) return null
    return { id: shape.id, type: "path", points, color }
  }

  return null
}

function normalizeImage(value: unknown): WorkspaceImage | null {
  if (!value || typeof value !== "object") return null
  const image = value as Partial<WorkspaceImage>
  if (typeof image.dataUrl !== "string" || !image.dataUrl) return null

  return {
    dataUrl: image.dataUrl,
    name:
      typeof image.name === "string" && image.name.trim()
        ? image.name
        : "imagen",
    width: Number.isFinite(image.width) ? Number(image.width) : 0,
    height: Number.isFinite(image.height) ? Number(image.height) : 0,
    ...(typeof image.thumbnail === "string" && image.thumbnail
      ? { thumbnail: image.thumbnail }
      : {}),
  }
}

function normalizeProject(value: unknown): SensoProject | null {
  if (!value || typeof value !== "object") return null
  const project = value as Partial<SensoProject>
  if (typeof project.id !== "string" || !project.id) return null

  const image = normalizeImage(project.image)
  if (!image) return null

  const createdAt = Number.isFinite(project.createdAt)
    ? Number(project.createdAt)
    : Date.now()
  const updatedAt = Number.isFinite(project.updatedAt)
    ? Number(project.updatedAt)
    : createdAt

  return {
    id: project.id,
    name:
      typeof project.name === "string" && project.name.trim()
        ? project.name.trim()
        : fileBaseName(image.name),
    image,
    annotations: Array.isArray(project.annotations)
      ? project.annotations.map(normalizeAnnotation)
      : [],
    shapes: Array.isArray(project.shapes)
      ? project.shapes
          .map(normalizePlanShape)
          .filter((shape): shape is PlanShape => shape !== null)
      : [],
    createdAt,
    updatedAt,
  }
}

function normalizeSummary(value: unknown): SensoSummary | null {
  if (!value || typeof value !== "object") return null
  const summary = value as Partial<SensoSummary>
  if (
    typeof summary.id !== "string" ||
    !summary.id ||
    typeof summary.name !== "string" ||
    typeof summary.thumbnail !== "string"
  ) {
    return null
  }

  return {
    id: summary.id,
    name: summary.name,
    thumbnail: summary.thumbnail,
    annotationCount: Number.isFinite(summary.annotationCount)
      ? Number(summary.annotationCount)
      : 0,
    createdAt: Number.isFinite(summary.createdAt)
      ? Number(summary.createdAt)
      : Date.now(),
    updatedAt: Number.isFinite(summary.updatedAt)
      ? Number(summary.updatedAt)
      : Date.now(),
  }
}

function toSummary(project: SensoProject): SensoSummary {
  return {
    id: project.id,
    name: project.name,
    thumbnail: project.image.thumbnail ?? project.image.dataUrl,
    annotationCount: project.annotations.length,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  }
}

function readIndex(): SensoSummary[] {
  if (typeof localStorage === "undefined") return []

  try {
    const raw = localStorage.getItem(INDEX_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeSummary)
      .filter((summary): summary is SensoSummary => summary !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch (error) {
    console.error("No se pudo leer el índice de sensos", error)
    return []
  }
}

function writeIndex(summaries: SensoSummary[]) {
  localStorage.setItem(
    INDEX_KEY,
    JSON.stringify(
      [...summaries].sort((a, b) => b.updatedAt - a.updatedAt),
    ),
  )
}

function isLegacyWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== "object") return false
  const workspace = value as Partial<Workspace>
  return (
    Array.isArray(workspace.annotations) &&
    (workspace.image === null ||
      (typeof workspace.image === "object" && workspace.image !== null))
  )
}

function openLegacyDatabase() {
  return new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null)
      return
    }

    try {
      const request = indexedDB.open("sensar")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function readIndexedDbData() {
  const db = await openLegacyDatabase()
  if (!db) return { projects: [] as unknown[], legacy: null as unknown }

  try {
    const storeNames = Array.from(db.objectStoreNames)

    const projects = storeNames.includes("projects")
      ? await new Promise<unknown[]>((resolve) => {
          const transaction = db.transaction("projects", "readonly")
          const request = transaction.objectStore("projects").getAll()
          request.onsuccess = () => resolve(request.result as unknown[])
          request.onerror = () => resolve([])
        })
      : []

    const legacy = storeNames.includes("workspace")
      ? await new Promise<unknown>((resolve) => {
          const transaction = db.transaction("workspace", "readonly")
          const request = transaction
            .objectStore("workspace")
            .get("current")
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => resolve(null)
        })
      : null

    return { projects, legacy }
  } catch {
    return { projects: [] as unknown[], legacy: null as unknown }
  } finally {
    db.close()
  }
}

function dedupeProjects(values: unknown[]) {
  const byContent = new Map<string, SensoProject>()

  for (const value of values) {
    const project = normalizeProject(value)
    if (!project) continue

    const key = `${project.name}|${project.image.dataUrl.length}|${project.image.dataUrl.slice(-120)}`
    const existing = byContent.get(key)
    if (!existing || project.updatedAt > existing.updatedAt) {
      byContent.set(key, project)
    }
  }

  return [...byContent.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

async function migrateFromIndexedDb() {
  if (typeof localStorage === "undefined") return
  if (localStorage.getItem(MIGRATION_KEY) === "1") return

  if (localStorage.getItem(INDEX_KEY) !== null) {
    localStorage.setItem(MIGRATION_KEY, "1")
    return
  }

  const { projects: storedProjects, legacy } = await readIndexedDbData()
  const candidates: unknown[] = [...storedProjects]

  if (isLegacyWorkspace(legacy) && legacy.image) {
    const image = normalizeImage(legacy.image)
    if (image) {
      const thumbnail =
        image.thumbnail ?? (await createThumbnail(image.dataUrl))
      const now = Date.now()
      candidates.push({
        id: `senso-${now}-${Math.random().toString(36).slice(2, 8)}`,
        name: fileBaseName(image.name),
        image: { ...image, thumbnail },
        annotations: legacy.annotations,
        shapes: [],
        createdAt: now,
        updatedAt: now,
      } satisfies SensoProject)
    }
  }

  const projects = dedupeProjects(candidates)

  try {
    for (const project of projects) {
      localStorage.setItem(projectKey(project.id), JSON.stringify(project))
    }
    writeIndex(projects.map(toSummary))
    localStorage.setItem(MIGRATION_KEY, "1")

    // El archivo viejo ya está en localStorage: liberamos el espacio.
    if (typeof indexedDB !== "undefined") {
      indexedDB.deleteDatabase("sensar")
    }
  } catch (error) {
    console.error("No se pudo migrar el archivo anterior", error)
  }
}

function ensureMigration() {
  if (!migrationPromise) {
    migrationPromise = migrateFromIndexedDb()
  }
  return migrationPromise
}

export async function listProjects(): Promise<SensoSummary[]> {
  if (typeof localStorage === "undefined") return []
  await ensureMigration()
  return readIndex()
}

export async function loadProject(id: string): Promise<SensoProject | null> {
  if (typeof localStorage === "undefined") return null

  try {
    const raw = localStorage.getItem(projectKey(id))
    if (!raw) return null
    return normalizeProject(JSON.parse(raw))
  } catch (error) {
    console.error("No se pudo cargar el senso", error)
    return null
  }
}

export async function saveProject(project: SensoProject): Promise<void> {
  if (typeof localStorage === "undefined") {
    throw new Error("El almacenamiento local no está disponible")
  }

  const normalized = normalizeProject(project)
  if (!normalized) {
    throw new Error("El senso no tiene datos válidos")
  }

  try {
    localStorage.setItem(
      projectKey(normalized.id),
      JSON.stringify(normalized),
    )

    const summaries = readIndex().filter(
      (summary) => summary.id !== normalized.id,
    )
    summaries.push(toSummary(normalized))
    writeIndex(summaries)
  } catch (error) {
    console.error("No se pudo guardar el senso", error)
    if (
      error instanceof DOMException &&
      (error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED")
    ) {
      throw new Error(
        "No hay espacio en el almacenamiento local. Probá con una imagen más liviana o menos audio.",
      )
    }
    throw error
  }
}

export async function deleteProject(id: string): Promise<void> {
  if (typeof localStorage === "undefined") return

  try {
    const summaries = readIndex().filter((summary) => summary.id !== id)
    writeIndex(summaries)
    localStorage.removeItem(projectKey(id))
  } catch (error) {
    console.error("No se pudo eliminar el senso", error)
    throw error
  }
}
