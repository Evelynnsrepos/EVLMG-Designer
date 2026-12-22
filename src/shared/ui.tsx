import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useDialogs } from './dialogs'
import './ui.css'

/** Small shared UI primitives. Feature modules should reuse these instead of restyling. */

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as Element | null)?.closest?.('[data-key-capture]')) {
        e.preventDefault() // keep Esc from toggling Layout Mode (ED-7)
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  // On <body>, so a blurred parent (the glass sidebar) can't trap and clip the fixed backdrop.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Where a menu of size w x h goes for a button at `a`: right-aligned under it, above it when there is more room there, kept inside the window and scrolling when taller. */
export function placeMenu(a: { top: number; bottom: number; right: number }, w: number, h: number, vw: number, vh: number): CSSProperties {
  const below = vh - a.bottom - 12
  const above = a.top - 12
  const left = Math.max(8, Math.min(a.right - w, vw - w - 8))
  return h > below && above > below
    ? { position: 'fixed', left, bottom: vh - a.top + 4, maxHeight: above, overflowY: 'auto' }
    : { position: 'fixed', left, top: a.bottom + 4, maxHeight: below, overflowY: 'auto' }
}

/** A dropdown menu for a button, or at the mouse for a right-click (`anchor` = a point), on <body> so a scrolling or clipped parent can't cut it off. Closes when the page scrolls or the window resizes. */
export function PopMenu({ anchor, className = '', onClose, children }: { anchor: HTMLElement | { x: number; y: number } | null; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' })
  useLayoutEffect(() => {
    const el = ref.current
    if (!anchor || !el) return
    const a = anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : { top: anchor.y, bottom: anchor.y, right: anchor.x + el.offsetWidth }
    setStyle(placeMenu(a, el.offsetWidth, el.scrollHeight, window.innerWidth, window.innerHeight))
  }, [anchor])
  useEffect(() => {
    const onScroll = (e: Event) => !ref.current?.contains(e.target as Node) && onClose()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])
  return createPortal(
    <div ref={ref} className={`menu ${className}`} style={style} onMouseLeave={onClose}>
      {children}
    </div>,
    document.body,
  )
}

/** Image or the pink/black missing-texture placeholder (IT-2). */
export function PlaceholderImage({ src, alt, size = 64 }: { src?: string | null; alt: string; size?: number }) {
  const style = { width: size, height: size, borderRadius: 6, objectFit: 'cover' as const, flex: 'none' }
  return src ? <img src={src} alt={alt} style={style} /> : <div className="placeholder-image" style={style} aria-label={`${alt} (no image)`} />
}

/** Mount once at the app root; shows dialogs requested via shared/dialogs.ts. */
export function DialogHost() {
  const { current, seq } = useDialogs()
  if (!current) return null
  const close = (result: boolean | string | number | null) => {
    useDialogs.setState({ current: null })
    ;(current.resolve as (v: unknown) => void)(result)
  }

  if (current.kind === 'confirm') {
    return (
      <Modal onClose={() => close(false)}>
        <h3>{current.title}</h3>
        <div style={{ whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>{current.message}</div>
        <div className="modal-actions">
          <button className="btn" onClick={() => close(false)}>
            Cancel
          </button>
          <button className={current.danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={() => close(true)} autoFocus>
            {current.confirmLabel}
          </button>
        </div>
      </Modal>
    )
  }
  if (current.kind === 'choice') {
    return (
      <Modal onClose={() => close(null)}>
        <h3>{current.title}</h3>
        <div style={{ whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>{current.message}</div>
        <div className="modal-actions">
          <button className="btn" onClick={() => close(null)}>
            Cancel
          </button>
          {current.choices.map((c, i) => (
            <button key={c} className={i === 0 ? 'btn btn-primary' : 'btn'} onClick={() => close(i)} autoFocus={i === 0}>
              {c}
            </button>
          ))}
        </div>
      </Modal>
    )
  }
  return <PromptForm key={seq} title={current.title} initial={current.initial} onClose={close} />
}

function PromptForm({ title, initial, onClose }: { title: string; initial: string; onClose: (v: string | null) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <Modal onClose={() => onClose(null)}>
      <form
        style={{ display: 'grid', gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault()
          onClose(value)
        }}
      >
        <h3>{title}</h3>
        <input className="input" autoFocus onFocus={(e) => e.target.select()} value={value} onChange={(e) => setValue(e.target.value)} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => onClose(null)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            OK
          </button>
        </div>
      </form>
    </Modal>
  )
}
