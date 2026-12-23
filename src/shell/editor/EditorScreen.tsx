import { useEffect, useState } from 'react'
import { useAppStore } from '@/core/state'
import { isShortcut } from '@/core/shortcuts'
import { maybeStartTour, useHelp } from '../help/help'
import { Workspace } from '../workspace/Workspace'
import { openInitialLayout } from './actions'
import { CommandPalette } from './CommandPalette'
import { DesignBookHost } from '../designBook/DesignBook'
import { PinThreadHost } from '@/shared/reviews'
import { HistoryRecorder } from '../history/HistoryRecorder'
import { EngineExportHost } from '../engineExport/EngineExport'
import { ProjectWallpaper, useProjectTheme } from './projectTheme'
import { Sidebar } from './Sidebar'
import { ToolMapHost } from '../toolMap/ToolMap'
import { clearJumpHistory, jumpBack, jumpForward } from '@/shared/entityList/navigation'
import './editor.css'

/** Project editor: sidebar + tiling workspace (spec 6, 7). */
export function EditorScreen() {
  useProjectTheme()
  useEffect(() => {
    clearJumpHistory()
    openInitialLayout()
    maybeStartTour('editor')
  }, [])

  useEffect(() => {
    // ED-5/ED-7: Esc toggles Layout Mode unless a tool already handled it.
    // Components that use Esc must call event.preventDefault() in their own handler.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissEscHint()
      const back = isShortcut(e, 'app.back')
      if ((back || isShortcut(e, 'app.forward')) && !e.defaultPrevented) {
        e.preventDefault()
        if (back) jumpBack()
        else jumpForward()
        return
      }
      if (!isShortcut(e, 'app.layout') || e.defaultPrevented) return
      // An open popup (colour picker, menu) closes first; Layout Mode only on the next Esc.
      const popup = [...document.querySelectorAll<HTMLElement>('.menu-backdrop')].at(-1)
      if (popup && e.key === 'Escape') {
        e.preventDefault()
        popup.click()
        return
      }
      const app = useAppStore.getState()
      app.setLayoutMode(!app.layoutMode)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="editor">
      <ProjectWallpaper />
      <Sidebar />
      <Workspace />
      <CommandPalette />
      <ToolMapHost />
      <DesignBookHost />
      <PinThreadHost />
      <HistoryRecorder />
      <EngineExportHost />
      <EscHint />
    </div>
  )
}

const ESC_HINT = 'egd-esc-hint-done'
const escHintListeners = new Set<() => void>()
function dismissEscHint() {
  try {
    localStorage.setItem(ESC_HINT, '1')
  } catch {
    // only a hint
  }
  escHintListeners.forEach((l) => l())
}

/** v0.13: until Esc was used once, a small reminder that it rearranges and closes tools. */
function EscHint() {
  const [shown, setShown] = useState(() => {
    // Touch-only devices have no Esc key; they use the Arrange button next to Projects.
    if (matchMedia('(hover: none)').matches) return false
    try {
      return localStorage.getItem(ESC_HINT) !== '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    const hide = () => setShown(false)
    escHintListeners.add(hide)
    return () => void escHintListeners.delete(hide)
  }, [])
  // The tour explains Esc itself, so the tip waits until it is over.
  const touring = useHelp((s) => s.tour !== null)
  // It sits over the bottom of the tools, so it goes away by itself once it was read.
  useEffect(() => {
    if (!shown || touring) return
    const t = setTimeout(dismissEscHint, 20_000)
    return () => clearTimeout(t)
  }, [shown, touring])
  if (!shown || touring) return null
  return (
    <div className="esc-hint" role="note">
      Tip: press <kbd>Esc</kbd> (or the Arrange button next to Projects) to rearrange and close tools: drag them around, swap them with the arrows or close them with the X. Esc again to go back.
      <button className="icon-btn" aria-label="Got it" title="Got it" onClick={dismissEscHint}>
        ✕
      </button>
    </div>
  )
}
