"use client"

import { useCallback, useState } from "react"

import { SensoEditor } from "@/components/sensar/senso-editor"
import { SensoLibrary } from "@/components/sensar/senso-library"

export function SensoApp() {
  const [activeId, setActiveId] = useState<string | null>(null)

  const openSenso = useCallback((id: string) => {
    setActiveId(id)
    window.scrollTo({ top: 0, behavior: "auto" })
  }, [])

  const closeSenso = useCallback(() => {
    setActiveId(null)
    window.scrollTo({ top: 0, behavior: "auto" })
  }, [])

  if (activeId) {
    return <SensoEditor projectId={activeId} onBack={closeSenso} />
  }

  return <SensoLibrary onOpen={openSenso} />
}
