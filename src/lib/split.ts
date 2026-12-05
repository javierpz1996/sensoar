const CONNECTORS =
  /\s+(?:y|e|además|también|luego|después|pero|mientras|así que)\s+/gi

const ORDINAL_PREFIX = /^(?:\d+[.)]\s*|[-•*]\s*)/

function cleanItem(value: string) {
  return value
    .replace(ORDINAL_PREFIX, "")
    .replace(/\s+/g, " ")
    .replace(/^[,;.\s]+|[,;.\s]+$/g, "")
    .trim()
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Separador de respaldo, sin IA. Detecta enumeraciones por cantidades,
 * puntuación y conectores para no depender de una API externa.
 */
export function splitTranscriptLocally(input: string): string[] {
  const normalized = input
    .replace(/\s+/g, " ")
    .replace(/\b(?:eh|em|bueno|ok|okay|este)\b[,\s]*/gi, "")
    .trim()

  if (!normalized) return []

  const quantityChunks =
    normalized.match(
      /\d+\s+[a-záéíóúüñ][a-záéíóúüñ\s]*?(?=\s+\d+\s+[a-záéíóúüñ]|$)/gi,
    ) ?? []

  let raw: string[]

  if (quantityChunks.length >= 2) {
    raw = quantityChunks
  } else {
    raw = normalized
      .replace(CONNECTORS, "|")
      .split(/[|.;\n]+|,\s+/)
      .flatMap((piece) =>
        piece
          .split(/(?=\b\d+\s+[a-záéíóúüñ])/i)
          .filter((chunk) => chunk.trim().length > 0),
      )
  }

  const seen = new Set<string>()
  const items: string[] = []

  for (const piece of raw) {
    const item = cleanItem(piece)
    const key = item.toLocaleLowerCase("es-AR")
    if (item.length < 2 || seen.has(key)) continue
    seen.add(key)
    items.push(capitalize(item))
    if (items.length === 12) break
  }

  if (items.length === 0 && normalized.length > 0) {
    return [capitalize(cleanItem(normalized))]
  }

  return items
}
