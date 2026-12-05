export type AnnotationAudio = {
  dataUrl: string
  mimeType: string
  duration: number
}

export type TranscriptionStatus = "ok" | "empty" | "unsupported" | "error"

export type SeparationSource = "ai" | "local"

export type PlanPoint = {
  /** Posición horizontal relativa a la imagen (0–1). */
  x: number
  /** Posición vertical relativa a la imagen (0–1). */
  y: number
}

export type PlanRect = {
  id: string
  type: "rect"
  x: number
  y: number
  width: number
  height: number
  color: string
}

export type PlanPath = {
  id: string
  type: "path"
  points: PlanPoint[]
  color: string
}

/** Forma dibujada sobre el plano (cuadrado o trazo libre). */
export type PlanShape = PlanRect | PlanPath

export type Annotation = {
  id: string
  /** Posición horizontal relativa a la imagen (0–1). */
  x: number
  /** Posición vertical relativa a la imagen (0–1). */
  y: number
  text: string
  audio: AnnotationAudio | null
  /** Texto detectado a partir de la nota de voz. */
  transcript: string
  /** Puntos atómicos detectados en la transcripción. */
  items: string[]
  itemsSource: SeparationSource | null
  transcriptionStatus: TranscriptionStatus | null
  /** Momento en que se grabó la nota de voz, si tiene audio. */
  recordedAt?: number | null
  color: string
  createdAt: number
  updatedAt: number
}

export type WorkspaceImage = {
  dataUrl: string
  name: string
  width: number
  height: number
  /** Miniatura liviana para el archivo de sensos. */
  thumbnail?: string
}

/** Un senso es una imagen con sus anotaciones. */
export type SensoProject = {
  id: string
  name: string
  image: WorkspaceImage
  annotations: Annotation[]
  /** Trazos y cuadrados dibujados sobre el plano. */
  shapes: PlanShape[]
  createdAt: number
  updatedAt: number
}

export type SensoSummary = {
  id: string
  name: string
  thumbnail: string
  annotationCount: number
  createdAt: number
  updatedAt: number
}

/** Formato del almacenamiento anterior (una sola imagen). */
export type Workspace = {
  image: WorkspaceImage | null
  annotations: Annotation[]
}
