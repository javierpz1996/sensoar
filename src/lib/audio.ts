const TARGET_SAMPLE_RATE = 16000

export type WavAudio = {
  /** Audio WAV codificado en base64, sin prefijo data URL. */
  base64: string
  mimeType: "audio/wav"
  /** Duración real del audio ya recortada, en segundos. */
  duration: number
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ""

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }

  return btoa(binary)
}

function encodeWav(samples: Int16Array, sampleRate: number) {
  const bytesPerSample = 2
  const blockAlign = bytesPerSample
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeAscii(0, "RIFF")
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, "WAVE")
  writeAscii(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeAscii(36, "data")
  view.setUint32(40, dataSize, true)

  for (let index = 0; index < samples.length; index += 1) {
    view.setInt16(44 + index * bytesPerSample, samples[index], true)
  }

  return buffer
}

function getAudioContextConstructor() {
  if (typeof window === "undefined") return null

  const candidate = window as unknown as {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }

  return candidate.AudioContext ?? candidate.webkitAudioContext ?? null
}

/**
 * Convierte el audio grabado (webm/mp4) en un WAV mono de 16 kHz.
 * Los modelos de audio aceptan WAV de forma más consistente y el archivo
 * queda mucho más liviano que reenviar el audio original.
 */
export async function audioDataUrlToWav(
  dataUrl: string,
  maxSeconds = 120,
  fallbackSeconds = 0,
): Promise<WavAudio> {
  const response = await fetch(dataUrl)
  const arrayBuffer = await response.arrayBuffer()

  const AudioContextConstructor = getAudioContextConstructor()
  if (!AudioContextConstructor) {
    throw new Error("Este navegador no puede procesar el audio.")
  }

  const context = new AudioContextConstructor()

  try {
    const decoded = await context.decodeAudioData(arrayBuffer.slice(0))
    const decodedDuration =
      Number.isFinite(decoded.duration) && decoded.duration > 0
        ? decoded.duration
        : decoded.length / decoded.sampleRate
    const safeDuration =
      decodedDuration > 0 ? decodedDuration : fallbackSeconds
    const duration = Math.min(safeDuration, maxSeconds)

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("No pudimos leer la duración del audio.")
    }

    const frameCount = Math.max(1, Math.floor(duration * TARGET_SAMPLE_RATE))
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, channel) =>
      decoded.getChannelData(channel),
    )
    const sourceRate = decoded.sampleRate
    const sourceLength = decoded.length
    const ratio = sourceRate / TARGET_SAMPLE_RATE
    const samples = new Int16Array(frameCount)

    for (let index = 0; index < frameCount; index += 1) {
      const position = index * ratio
      const lower = Math.min(sourceLength - 1, Math.floor(position))
      const upper = Math.min(sourceLength - 1, lower + 1)
      const weight = position - lower

      let sample = 0
      for (const channel of channels) {
        sample += channel[lower] * (1 - weight) + channel[upper] * weight
      }
      sample /= channels.length

      const clamped = Math.max(-1, Math.min(1, sample))
      samples[index] = Math.round(clamped * 0x7fff)
    }

    return {
      base64: arrayBufferToBase64(encodeWav(samples, TARGET_SAMPLE_RATE)),
      mimeType: "audio/wav",
      duration,
    }
  } finally {
    void context.close().catch(() => undefined)
  }
}
