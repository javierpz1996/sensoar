import { NextResponse } from "next/server"

import { splitTranscriptLocally } from "@/lib/split"

const MAX_TRANSCRIPT_LENGTH = 4000
const MAX_ITEMS = 12

const SYSTEM_PROMPT = `Sos un asistente experto en ordenar transcripciones de voz en español rioplatense (Argentina) sobre inspecciones de imágenes y espacios: casas, departamentos, obras, locales, objetos y defectos.

Tu tarea: convertir la transcripción en una lista de puntos atómicos, claros y autoexplicativos, fieles a lo que dijo la persona.

Reglas:
- Cada ítem debe expresar una sola observación, objeto, ambiente, acción o problema.
- Conservá las cantidades exactas: "1 habitación 2 ventanas" se separa en "1 habitación" y "2 ventanas".
- Usá dígitos para cantidades explícitas ("2 ventanas", "3 enchufes"). Para "un/una" usá la palabra: "una ventana", "un mueble", "una de las ventanas".
- Escribí cada ítem como una frase completa y natural, no como un telegrama.
- Corregí muletillas, repeticiones y errores evidentes de transcripción usando el contexto, sin cambiar el sentido.
- Si una frase mezcla varias observaciones, dividila; si varias frases hablan de lo mismo, unilas sin perder detalle.
- Mantené el vocabulario original y los nombres propios. No inventes información.
- Descartá saludos, muletillas y contexto general (por ejemplo "estamos en…") que no describa una observación, objeto, ambiente, acción o problema concreto.
- No agregues explicaciones, títulos, categorías ni datos que no estén en la transcripción.
- Si no hay una lista clara, devolvé un único ítem con la idea principal.
- Máximo 12 ítems.

Respondé únicamente con JSON válido con esta forma:
{"items":["primer punto","segundo punto"]}`

type SeparateResponse = {
  items: string[]
  source: "ai" | "local"
  notice?: string
}

function normalizeItems(value: unknown): string[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const items: string[] = []

  for (const raw of value) {
    if (typeof raw !== "string") continue
    const item = raw
      .replace(/\s+/g, " ")
      .replace(/^[-•*]\s*/, "")
      .replace(/^\d+[.)]\s+/, "")
      .replace(/^[,;.\s]+|[,;.\s]+$/g, "")
      .trim()
    if (item.length < 2) continue

    const key = item.toLocaleLowerCase("es-AR")
    if (seen.has(key)) continue
    seen.add(key)
    items.push(item)

    if (items.length === MAX_ITEMS) break
  }

  return items
}

function parseItemsFromModel(content: unknown): string[] {
  if (Array.isArray(content)) {
    const text = content
      .map((part) =>
        typeof part === "string"
          ? part
          : part && typeof part === "object" && "text" in part
            ? String(part.text)
            : "",
      )
      .join(" ")
    return text ? parseItemsFromModel(text) : []
  }
  if (typeof content !== "string") return []

  const match = content.match(/\{[\s\S]*\}/)
  if (!match) return []

  try {
    const parsed = JSON.parse(match[0]) as { items?: unknown }
    return normalizeItems(parsed.items)
  } catch {
    return []
  }
}

function localResponse(
  transcript: string,
  notice?: string,
): SeparateResponse {
  return {
    items: splitTranscriptLocally(transcript),
    source: "local",
    ...(notice ? { notice } : {}),
  }
}

export async function POST(request: Request) {
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la solicitud no es JSON válido." },
      { status: 400 },
    )
  }

  const transcript =
    payload &&
    typeof payload === "object" &&
    "transcript" in payload &&
    typeof payload.transcript === "string"
      ? payload.transcript.trim()
      : ""

  if (!transcript) {
    return NextResponse.json(
      { error: "Falta la transcripción para separar." },
      { status: 400 },
    )
  }

  if (transcript.length > MAX_TRANSCRIPT_LENGTH) {
    return NextResponse.json(
      { error: "La transcripción es demasiado larga." },
      { status: 413 },
    )
  }

  const apiKey = process.env.OPENCODE_API_KEY?.trim()

  if (!apiKey) {
    return NextResponse.json(
      localResponse(
        transcript,
        "Configurá OPENCODE_API_KEY para separar con IA.",
      ),
    )
  }

  const baseUrl =
    process.env.OPENCODE_API_URL?.trim() ||
    "https://opencode.ai/inference/go/openai/v1/chat/completions"
  const model = process.env.OPENCODE_MODEL?.trim() || "glm-5.3-flash"

  try {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "User-Agent": "SensoAR/1.0",
        "x-opencode-session": "sensoar-web",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: transcript },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    })

    if (!response.ok) {
      throw new Error(`OpenCode respondió ${response.status}`)
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const items = parseItemsFromModel(data.choices?.[0]?.message?.content)

    if (items.length === 0) {
      throw new Error("La IA no devolvió puntos")
    }

    return NextResponse.json<SeparateResponse>({ items, source: "ai" })
  } catch (error) {
    console.error("No se pudo separar con IA", error)
    return NextResponse.json(
      localResponse(
        transcript,
        "No se pudo usar la IA; se separó localmente.",
      ),
    )
  }
}
