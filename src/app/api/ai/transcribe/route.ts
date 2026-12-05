import { NextResponse } from "next/server"

const MAX_AUDIO_CHARACTERS = 9_000_000 // ~6.7 MB de audio
const MAX_SECONDS = 150

const SYSTEM_PROMPT = `Sos un transcriptor experto de español rioplatense para notas de voz de inspecciones de imágenes y espacios (casas, departamentos, obras, locales).

Tu tarea es transcribir el audio con la mayor fidelidad posible.

Reglas:
- Devolvé la transcripción completa y literal de lo que se dice.
- Corregí puntuación, mayúsculas y acentos.
- Mantené los números tal como suenan; no los normalices ni los conviertas en dígitos.
- Conservá el vocabulario original, los nombres propios y los términos técnicos.
- Si el audio está en otro idioma, transcribilo sin traducirlo.
- No resumas, no interpretes, no agregues información que no se escuche.
- No incluyas acotaciones, comillas, markdown, etiquetas ni explicaciones.
- Si no hay voz inteligible, devolvé una cadena vacía.
- Respondé únicamente con la transcripción.`

type TranscribeResponse = {
  transcript: string
  available: boolean
  source?: "ai"
  notice?: string
}

function unavailable(notice?: string): TranscribeResponse {
  return {
    transcript: "",
    available: false,
    ...(notice ? { notice } : {}),
  }
}

function cleanTranscript(value: unknown) {
  if (typeof value !== "string") return ""

  const cleaned = value
    .replace(/^\s*```[a-z]*\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .replace(/^["“”'«»]+|["“”'«»]+$/g, "")
    .replace(/^(transcripción|texto)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()

  if (
    /^(?:\[?\s*(?:silencio|inaudible|no se escucha|no se detecta voz|sin audio)\s*\]?\.?)$/i.test(
      cleaned,
    )
  ) {
    return ""
  }

  return cleaned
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

  const record =
    payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {}

  const audio = typeof record.audio === "string" ? record.audio.trim() : ""
  const format =
    typeof record.format === "string" && record.format.trim()
      ? record.format.trim().toLowerCase()
      : "wav"
  const duration =
    typeof record.duration === "number" && Number.isFinite(record.duration)
      ? record.duration
      : 0

  if (!audio) {
    return NextResponse.json(
      { error: "Falta el audio para transcribir." },
      { status: 400 },
    )
  }

  if (audio.length > MAX_AUDIO_CHARACTERS) {
    return NextResponse.json(
      { error: "El audio es demasiado largo para transcribir." },
      { status: 413 },
    )
  }

  if (duration > MAX_SECONDS) {
    return NextResponse.json(
      { error: "El audio supera la duración máxima admitida." },
      { status: 413 },
    )
  }

  const apiKey = process.env.OPENCODE_API_KEY?.trim()

  if (!apiKey) {
    return NextResponse.json<TranscribeResponse>(
      unavailable("Configurá OPENCODE_API_KEY para transcribir con IA."),
    )
  }

  const baseUrl =
    process.env.OPENCODE_API_URL?.trim() ||
    "https://opencode.ai/inference/go/openai/v1/chat/completions"
  const model =
    process.env.OPENCODE_TRANSCRIBE_MODEL?.trim() || "gemini-4-argon"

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
        temperature: 0,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Transcribí este audio y devolvé solo el texto.",
              },
              {
                type: "input_audio",
                input_audio: { data: audio, format },
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    })

    if (!response.ok) {
      throw new Error(`OpenCode respondió ${response.status}`)
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const transcript = cleanTranscript(data.choices?.[0]?.message?.content)

    return NextResponse.json<TranscribeResponse>({
      transcript,
      available: true,
      source: "ai",
    })
  } catch (error) {
    console.error("No se pudo transcribir con IA", error)
    return NextResponse.json<TranscribeResponse>(
      unavailable("No se pudo transcribir con IA; se usó el texto del navegador."),
    )
  }
}
