import type { WorkspaceImage } from "@/lib/annotations"

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024

const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () =>
      reject(new Error("No pudimos leer el archivo. Probá de nuevo."))
    reader.readAsDataURL(file)
  })
}

function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () =>
      reject(new Error("La imagen parece estar dañada o no es compatible."))
    image.src = dataUrl
  })
}

export async function createThumbnail(dataUrl: string, maxSize = 560) {
  try {
    const image = await loadImage(dataUrl)
    const scale = Math.min(
      1,
      maxSize / Math.max(image.naturalWidth, image.naturalHeight),
    )
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return dataUrl

    context.fillStyle = "#f4f3ee"
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    return canvas.toDataURL("image/jpeg", 0.78)
  } catch {
    return dataUrl
  }
}

export function fileBaseName(filename: string) {
  return filename.replace(/\.[^.]+$/, "").trim() || "Senso sin título"
}

async function optimizeImage(
  dataUrl: string,
  image: HTMLImageElement,
  file: File,
) {
  const width = image.naturalWidth
  const height = image.naturalHeight
  const largest = Math.max(width, height)
  const tooLarge =
    largest > 2200 || (file.size > 1.5 * 1024 * 1024 && file.type !== "image/gif")

  if (!tooLarge) {
    return { dataUrl, width, height }
  }

  const scale = Math.min(1, 2200 / largest)
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext("2d")
  if (!context) return { dataUrl, width, height }

  context.fillStyle = "#f4f3ee"
  context.fillRect(0, 0, targetWidth, targetHeight)
  context.drawImage(image, 0, 0, targetWidth, targetHeight)

  const webp = canvas.toDataURL("image/webp", 0.86)
  const output = webp.startsWith("data:image/webp")
    ? webp
    : canvas.toDataURL("image/jpeg", 0.86)

  if (output.length >= dataUrl.length) {
    return { dataUrl, width, height }
  }

  return { dataUrl: output, width: targetWidth, height: targetHeight }
}

export async function prepareImage(file: File): Promise<WorkspaceImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Ese archivo no es una imagen. Elegí un JPG, PNG o WebP.")
  }

  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error(
      "Formato no compatible. Usá JPG, PNG, WebP, AVIF o GIF.",
    )
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("La imagen supera los 25 MB. Probá con una más liviana.")
  }

  const originalDataUrl = await readAsDataUrl(file)
  const image = await loadImage(originalDataUrl)
  const optimized = await optimizeImage(originalDataUrl, image, file)
  const thumbnail = await createThumbnail(optimized.dataUrl)

  return {
    dataUrl: optimized.dataUrl,
    name: file.name || "imagen",
    width: optimized.width,
    height: optimized.height,
    thumbnail,
  }
}

export function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () =>
      reject(new Error("No pudimos procesar el audio. Probá de nuevo."))
    reader.readAsDataURL(blob)
  })
}

export function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function formatDuration(seconds: number) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const minutes = Math.floor(safe / 60)
  const remaining = Math.floor(safe % 60)
  return `${minutes}:${String(remaining).padStart(2, "0")}`
}

export function formatTime(timestamp: number) {
  return new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp)
}

export function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(timestamp)
}
