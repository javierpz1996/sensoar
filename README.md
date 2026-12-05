# SensoAR

Anotá imágenes con notas escritas y de voz. Subís una foto, hacés clic en un punto y agregás contexto sin salir del navegador.

## Funcionalidades

- Subida de imágenes por arrastre o selector (JPG, PNG, WebP, AVIF, GIF hasta 25 MB).
- Marcadores numerados sobre la imagen, con posición relativa.
- Notas de texto y grabación de audio (hasta 2 minutos).
- **Transcripción automática** de la nota de voz: con IA a partir del audio y respaldo de la Web Speech API del navegador.
- **Separación inteligente** de la transcripción en puntos atómicos:
  - Con IA a través de OpenCode Console.
  - Con un separador local de respaldo si no hay API key o la IA falla.
- **Edición del plano**: cuadrados y trazos libres sobre la imagen, con movimiento, redimensión, color y borrado.
- Persistencia local en **localStorage** (imagen, notas, audio, transcripción y trazos del plano).
- Archivo de sensos: todos los proyectos guardados en el inicio.
- Exportación de los puntos a la nota escrita.
- Interfaz responsive con panel lateral en escritorio y hoja inferior en mobile.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- shadcn/ui (Base UI)
- lucide-react
- MediaRecorder + Web Speech API
- localStorage para persistencia (provisional, hasta migrar a una base de datos real)

## Desarrollo

```bash
pnpm install
pnpm dev
```

Abrí [http://localhost:3000](http://localhost:3000).

```bash
pnpm lint
pnpm build
```

## Conectar la IA de OpenCode

La app funciona sin configurar nada: transcribe en el navegador y separa los puntos con reglas locales. Para que la transcripción y la separación las haga un modelo:

1. Creá una API key personal en [OpenCode Console](https://opencode.ai/console).
2. Copiá `.env.example` a `.env.local` y completá la key:

   ```bash
   OPENCODE_API_KEY=tu_key
   ```

3. Reiniciá `pnpm dev`.

Variables opcionales:

- `OPENCODE_MODEL`: modelo para separar puntos (por defecto `glm-5.3-flash`).
- `OPENCODE_TRANSCRIBE_MODEL`: modelo multimodal que transcribe el audio (por defecto `gemini-4-argon`). Debe aceptar audio de entrada.
- `OPENCODE_API_URL`: endpoint de OpenCode. Por defecto usa Go (`https://opencode.ai/inference/go/openai/v1/chat/completions`). Si tenés saldo pay-as-you-go en vez de Go, usá `https://opencode.ai/inference/openai/v1/chat/completions`.

La key se usa solo en el servidor (`/api/ai/transcribe` y `/api/ai/separate`). Cuando está configurada, el audio grabado se transcribe con IA (con el navegador como respaldo) y la transcripción se separa en puntos; el audio sigue guardado únicamente en el dispositivo.

> **Almacenamiento:** por ahora los sensos se guardan en `localStorage`, que tiene un límite de unos 5–10 MB por navegador. Las imágenes grandes se recomprimen al importarlas, pero conviene evitar audios muy largos. Más adelante se puede reemplazar por IndexedDB o una base de datos real.

> La transcripción en vivo depende del navegador. Chrome, Edge y Safari la soportan. Firefox no, pero con `OPENCODE_API_KEY` configurada el audio se transcribe igual con IA al terminar la grabación.

## Estructura

```text
src/
  app/
    api/ai/separate/route.ts   Separación con OpenCode + fallback local
    api/ai/transcribe/route.ts Transcripción del audio con IA
    page.tsx
  components/
    sensar/                    App, editor, lista, imagen, audio y plano
    ui/                        Componentes de shadcn/ui
  hooks/
    use-audio-recorder.ts      Grabación + transcripción coordinadas
  lib/
    annotations.ts             Modelo de datos
    audio.ts                   Conversión del audio a WAV
    split.ts                   Separador local de respaldo
    storage.ts                 Persistencia en localStorage
```
