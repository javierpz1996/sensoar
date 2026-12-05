"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { blobToDataUrl } from "@/lib/media"

export type SpeechStatus = "ok" | "empty" | "unsupported" | "error"

export type RecordingResult = {
  dataUrl: string
  mimeType: string
  duration: number
  transcript: string
  speechStatus: SpeechStatus
}

type RecorderStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "paused"
  | "processing"

type UseAudioRecorderOptions = {
  maxSeconds?: number
  onComplete: (result: RecordingResult) => void
}

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
]

type SpeechAlternativeLike = { transcript: string }
type SpeechResultLike = {
  isFinal: boolean
  length: number
  [index: number]: SpeechAlternativeLike
}
type SpeechResultListLike = {
  length: number
  [index: number]: SpeechResultLike
}
type SpeechResultEventLike = {
  resultIndex: number
  results: SpeechResultListLike
}
type SpeechErrorEventLike = { error: string; message?: string }
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechResultEventLike) => void) | null
  onerror: ((event: SpeechErrorEventLike) => void) | null
  onend: (() => void) | null
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return ""
  return (
    MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? ""
  )
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return (
    candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null
  )
}

function messageForError(error: unknown) {
  const name =
    error && typeof error === "object" && "name" in error
      ? String(error.name)
      : ""

  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "El navegador bloqueó el micrófono. Habilitá el permiso y volvé a intentar."
    case "NotFoundError":
    case "OverconstrainedError":
      return "No encontramos un micrófono conectado. Revisá tu equipo."
    case "NotReadableError":
      return "El micrófono está en uso por otra aplicación. Cerrala y reintentá."
    default:
      return "No pudimos acceder al micrófono. Revisá los permisos del navegador."
  }
}

export function useAudioRecorder({
  maxSeconds = 120,
  onComplete,
}: UseAudioRecorderOptions) {
  const [status, setStatus] = useState<RecorderStatus>("idle")
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [transcript, setTranscript] = useState("")
  const [interimTranscript, setInterimTranscript] = useState("")
  const [speechSupported, setSpeechSupported] = useState(false)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const speechRef = useRef<SpeechRecognitionLike | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const discardRef = useRef(false)
  const startedAtRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const completionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onCompleteRef = useRef(onComplete)

  const finalTranscriptRef = useRef("")
  const speechDoneRef = useRef(true)
  const speechUnavailableRef = useRef(false)
  const speechStatusRef = useRef<SpeechStatus>("unsupported")
  const audioResultRef = useRef<Omit<
    RecordingResult,
    "transcript" | "speechStatus"
  > | null>(null)
  const completedRef = useRef(false)
  const recordingActiveRef = useRef(false)
  const stoppingRef = useRef(false)
  const cancelledRef = useRef(false)
  const pausedRef = useRef(false)
  const pausedAtRef = useRef<number | null>(null)
  const pausedTotalRef = useRef(0)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (completionTimerRef.current) {
      clearTimeout(completionTimerRef.current)
      completionTimerRef.current = null
    }
  }, [])

  const getElapsedSeconds = useCallback(() => {
    const end =
      pausedRef.current && pausedAtRef.current
        ? pausedAtRef.current
        : Date.now()
    return Math.max(
      0,
      (end - startedAtRef.current - pausedTotalRef.current) / 1000,
    )
  }, [])

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  const maybeComplete = useCallback(() => {
    if (completedRef.current) return

    const audio = audioResultRef.current
    if (!audio || !speechDoneRef.current) return

    completedRef.current = true
    const spoken = finalTranscriptRef.current.trim()
    let speechStatus = speechStatusRef.current

    if (speechStatus !== "unsupported") {
      speechStatus = spoken
        ? "ok"
        : speechStatus === "error"
          ? "error"
          : "empty"
    }

    onCompleteRef.current({
      ...audio,
      transcript: spoken,
      speechStatus,
    })

    setTranscript(spoken)
    setInterimTranscript("")
    setSeconds(0)
    setStatus("idle")
  }, [])

  const stop = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === "inactive") return

    discardRef.current = false
    stoppingRef.current = true
    recordingActiveRef.current = false
    clearTimer()

    try {
      speechRef.current?.stop()
    } catch {
      speechDoneRef.current = true
    }

    recorder.stop()

    // La transcripción puede demorar en cerrar: no bloqueamos el audio para siempre.
    completionTimerRef.current = setTimeout(() => {
      speechDoneRef.current = true
      maybeComplete()
    }, 1800)
  }, [clearTimer, maybeComplete])

  const beginTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    timerRef.current = setInterval(() => {
      const elapsed = getElapsedSeconds()
      if (elapsed >= maxSeconds) {
        setSeconds(maxSeconds)
        stop()
        return
      }
      setSeconds(elapsed)
    }, 200)
  }, [getElapsedSeconds, maxSeconds, stop])

  const pause = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state !== "recording") return

    try {
      recorder.pause()
    } catch {
      return
    }

    pausedRef.current = true
    pausedAtRef.current = Date.now()

    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    setSeconds(getElapsedSeconds())
    setStatus("paused")

    try {
      speechRef.current?.stop()
    } catch {
      speechDoneRef.current = true
    }
  }, [getElapsedSeconds])

  const resume = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state !== "paused") return

    if (pausedAtRef.current) {
      pausedTotalRef.current += Date.now() - pausedAtRef.current
    }
    pausedAtRef.current = null
    pausedRef.current = false

    try {
      recorder.resume()
    } catch {
      pausedRef.current = true
      pausedAtRef.current = Date.now()
      return
    }

    if (
      speechRef.current &&
      !speechUnavailableRef.current &&
      speechStatusRef.current !== "error"
    ) {
      speechDoneRef.current = false
      try {
        speechRef.current.start()
      } catch {
        speechDoneRef.current = true
      }
    }

    setStatus("recording")
    beginTimer()
  }, [beginTimer])

  const cancel = useCallback(() => {
    discardRef.current = true
    completedRef.current = true
    cancelledRef.current = true
    audioResultRef.current = null
    chunksRef.current = []
    stoppingRef.current = true
    recordingActiveRef.current = false
    pausedRef.current = false
    pausedAtRef.current = null
    pausedTotalRef.current = 0
    clearTimer()

    try {
      speechRef.current?.abort()
    } catch {
      // La transcripción ya estaba cerrada.
    }
    speechRef.current = null

    stopTracks()
    setSeconds(0)
    setTranscript("")
    setInterimTranscript("")
    setError(null)

    const recorder = recorderRef.current
    if (recorder && recorder.state !== "inactive") {
      recorder.stop()
    } else {
      setStatus("idle")
    }
  }, [clearTimer, stopTracks])

  const start = useCallback(async () => {
    setError(null)
    setTranscript("")
    setInterimTranscript("")
    cancelledRef.current = false
    pausedRef.current = false
    pausedAtRef.current = null
    pausedTotalRef.current = 0

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Tu navegador no permite grabar audio. Probá con Chrome, Safari o Firefox actualizados.",
      )
      return
    }

    setStatus("requesting")

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      })

      if (cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        setStatus("idle")
        return
      }

      streamRef.current = stream
      chunksRef.current = []
      discardRef.current = false
      completedRef.current = false
      audioResultRef.current = null
      finalTranscriptRef.current = ""
      speechDoneRef.current = true
      speechUnavailableRef.current = false
      speechStatusRef.current = "unsupported"
      stoppingRef.current = false
      recordingActiveRef.current = true

      const SpeechRecognition = getSpeechRecognitionConstructor()
      if (SpeechRecognition) {
        speechStatusRef.current = "empty"
        speechDoneRef.current = false
        setSpeechSupported(true)

        try {
          const recognition = new SpeechRecognition()
          recognition.lang = "es-AR"
          recognition.continuous = true
          recognition.interimResults = true
          recognition.maxAlternatives = 1

          recognition.onresult = (event) => {
            let interim = ""

            for (
              let index = event.resultIndex;
              index < event.results.length;
              index += 1
            ) {
              const result = event.results[index]
              const text = result[0]?.transcript ?? ""
              if (result.isFinal) {
                finalTranscriptRef.current = `${finalTranscriptRef.current} ${text}`
                  .replace(/\s+/g, " ")
                  .trim()
              } else {
                interim += text
              }
            }

            setTranscript(finalTranscriptRef.current)
            setInterimTranscript(interim.trim())
          }

          recognition.onerror = (event) => {
            if (event.error === "no-speech" || event.error === "aborted") {
              return
            }
            if (
              event.error === "not-allowed" ||
              event.error === "service-not-allowed" ||
              event.error === "network" ||
              event.error === "audio-capture"
            ) {
              speechUnavailableRef.current = true
            }
            speechStatusRef.current = "error"
          }

          recognition.onend = () => {
            if (
              recordingActiveRef.current &&
              !stoppingRef.current &&
              !pausedRef.current &&
              !speechUnavailableRef.current &&
              speechStatusRef.current !== "error"
            ) {
              try {
                recognition.start()
                return
              } catch {
                // Si no se puede retomar, cerramos la transcripción.
              }
            }
            speechDoneRef.current = true
            maybeComplete()
          }

          recognition.start()
          speechRef.current = recognition
        } catch {
          speechStatusRef.current = "error"
          speechDoneRef.current = true
        }
      } else {
        setSpeechSupported(false)
      }

      const mimeType = pickMimeType()
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      recorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }

      recorder.onerror = () => {
        clearTimer()
        stopTracks()
        recordingActiveRef.current = false
        speechDoneRef.current = true
        try {
          speechRef.current?.abort()
        } catch {
          // Sin transcripción activa.
        }
        setStatus("idle")
        setError("La grabación se interrumpió. Probá de nuevo.")
      }

      recorder.onstop = async () => {
        clearTimer()
        stopTracks()
        recordingActiveRef.current = false

        const wasDiscarded = discardRef.current
        discardRef.current = false
        const duration = Math.max(
          0.1,
          Math.round(getElapsedSeconds() * 10) / 10,
        )
        pausedRef.current = false
        pausedAtRef.current = null
        pausedTotalRef.current = 0
        const chunks = chunksRef.current
        chunksRef.current = []

        if (wasDiscarded) {
          setSeconds(0)
          setTranscript("")
          setInterimTranscript("")
          setStatus("idle")
          return
        }

        if (chunks.length === 0) {
          speechDoneRef.current = true
          setStatus("idle")
          setError("No se grabó audio. Revisá el micrófono y reintentá.")
          return
        }

        setStatus("processing")

        try {
          const blob = new Blob(chunks, {
            type: recorder.mimeType || mimeType || "audio/webm",
          })
          const dataUrl = await blobToDataUrl(blob)
          audioResultRef.current = {
            dataUrl,
            mimeType: blob.type,
            duration: Math.min(duration, maxSeconds),
          }
          setInterimTranscript("")
          if (!speechDoneRef.current) {
            completionTimerRef.current = setTimeout(() => {
              speechDoneRef.current = true
              maybeComplete()
            }, 1400)
          }
          maybeComplete()
        } catch (conversionError) {
          console.error(conversionError)
          speechDoneRef.current = true
          setStatus("idle")
          setError("No pudimos guardar el audio. Probá de nuevo.")
        }
      }

      recorder.start(250)
      startedAtRef.current = Date.now()
      setSeconds(0)
      setStatus("recording")
      beginTimer()
    } catch (permissionError) {
      console.error(permissionError)
      clearTimer()
      stopTracks()
      recordingActiveRef.current = false
      speechUnavailableRef.current = true
      speechDoneRef.current = true
      try {
        speechRef.current?.abort()
      } catch {
        // Sin transcripción activa.
      }
      speechRef.current = null
      setStatus("idle")
      setError(messageForError(permissionError))
    }
  }, [beginTimer, clearTimer, getElapsedSeconds, maxSeconds, maybeComplete, stopTracks])

  const clearError = useCallback(() => setError(null), [])

  useEffect(() => {
    return () => {
      discardRef.current = true
      completedRef.current = true
      cancelledRef.current = true
      clearTimer()
      try {
        speechRef.current?.abort()
      } catch {
        // Sin transcripción activa.
      }
      speechRef.current = null
      const recorder = recorderRef.current
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop()
        } catch {
          // El grabador ya estaba cerrado.
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [clearTimer])

  return {
    status,
    seconds,
    error,
    transcript,
    interimTranscript,
    speechSupported,
    isRecording: status === "recording",
    isPaused: status === "paused",
    isBusy: status === "requesting" || status === "processing",
    start,
    pause,
    resume,
    stop,
    cancel,
    clearError,
  }
}
