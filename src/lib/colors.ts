/** Paleta de marcadores. Se asigna en orden y vuelve a empezar. */
export const PIN_COLORS = [
  "#d93a1a",
  "#1d4ed8",
  "#6d28d9",
  "#047857",
  "#b45309",
  "#be185d",
] as const

export function colorForIndex(index: number) {
  return PIN_COLORS[index % PIN_COLORS.length]
}

export function padIndex(index: number) {
  return String(index + 1).padStart(2, "0")
}
