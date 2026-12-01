/** Small building blocks of the Vector screen: colour button, sliders, number boxes, picture buttons, pop-up menus, rulers. */
import { ArrowLeftRight, ChevronDown, Plus, X } from 'lucide-react'
import { newId } from '@/core/model'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ColorPanel } from '@/shared/sketch/ColorPanel'
import type { CombineMode } from './geom'
import { gradStops, OUTLINE_DARK, shade, type GradStop, type Look } from './model'
import { SHAPE_DEFAULTS, shapePath, type ShapeKind } from './shapes'
import { endD, type EndKind } from './stroke'

const SWATCHES = ['#ffffff', '#ced4da', '#495057', OUTLINE_DARK, '#fa5252', '#e03170', '#be4bdb', '#7950f2', '#4c6ef5', '#4dabf7', '#15aabf', '#12b886', '#40c057', '#82c91e', '#fab005', '#fd7e14', '#b5835a']

/** Small picture of a shape for the buttons, from the same path data as the canvas. */
export function ShapeIcon({ shapeId, size = 22 }: { shapeId: ShapeKind; size?: number }) {
  return (
    <svg viewBox="-2 -2 28 28" width={size} height={size} aria-hidden>
      <path d={shapePath({ shapeId, width: 24, height: 24, ...SHAPE_DEFAULTS[shapeId] })} fill="currentColor" fillRule="nonzero" />
    </svg>
  )
}

/** A line with the end drawn on the right (or left for start ends). */
export function EndIcon({ kind, start }: { kind: EndKind; start?: boolean }) {
  const w = 2
  const tip: [number, number] = start ? [6, 10] : [30, 10]
  const e = endD(kind, w, 1, tip, start ? [-1, 0] : [1, 0])
  const back = kind === 'arrow' || kind === 'thin' || kind === 'triangle' ? 5 : kind === 'ring' ? 2.8 : 0
  const x1 = start ? 6 + back : 6
  const x2 = start ? 30 : 30 - back
  return (
    <svg viewBox="0 0 36 20" width={36} height={20} aria-hidden>
      <line x1={x1} y1={10} x2={x2} y2={10} stroke="currentColor" strokeWidth={w} strokeLinecap="round" />
      {e && <path d={e.d} fill={e.filled ? 'currentColor' : 'none'} stroke={e.filled ? 'none' : 'currentColor'} strokeWidth={e.line ?? w} strokeLinejoin="round" />}
    </svg>
  )
}

/** Tiny before/after pictures for the combine buttons: a square behind a circle. */
export function CombineIcon({ mode, size = 28 }: { mode: CombineMode; size?: number }) {
  const sq = 'M2 2H13V13H2Z'
  const ci = 'M15 10A5 5 0 1 1 5 10A5 5 0 1 1 15 10Z'
  const id = `vec-ci-${mode}-${size}`
  return (
    <svg viewBox="0 0 18 18" width={size} height={size} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d={sq} />
        </clipPath>
      </defs>
      {mode === 'unite' && <path d={`${sq} ${ci}`} fill="currentColor" />}
      {mode === 'minus_front' && <path d={`${sq} ${ci}`} fill="currentColor" fillRule="evenodd" clipPath={`url(#${id})`} />}
      {mode === 'intersect' && <path d={ci} fill="currentColor" clipPath={`url(#${id})`} />}
      {mode === 'exclude' && <path d={`${sq} ${ci}`} fill="currentColor" fillRule="evenodd" />}
      {mode === 'divide' && (
        <>
          <path d={`${sq} ${ci}`} fill="currentColor" fillRule="evenodd" opacity={0.6} />
          <path d={ci} fill="currentColor" clipPath={`url(#${id})`} />
        </>
      )}
      <path d={`${sq} ${ci}`} fill="none" stroke="currentColor" strokeWidth={0.6} opacity={0.5} />
    </svg>
  )
}

export function ColourButton({ value, onPick, label, allowNone }: { value: string | undefined; onPick(c: string | undefined): void; label: string; allowNone?: boolean }) {
  const [r, setR] = useState<DOMRect | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const open = !!r
  const setOpen = (v: boolean) => setR(v && btn.current ? btn.current.getBoundingClientRect() : null)
  const none = !value || value === 'transparent'
  return (
    <>
      <button ref={btn} className={`vec-colour${none ? ' vec-colour-none' : ''}`} style={none ? undefined : { background: value }} title={label} aria-label={label} onClick={() => setOpen(!open)} />
      {open && r && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="custom-color-pop vec-colour-pop" style={{ left: Math.max(8, Math.min(r.left - 260, window.innerWidth - 300)), top: Math.min(r.bottom + 6, window.innerHeight - 420) }} onPointerDown={(e) => e.stopPropagation()}>
            <div className="vec-swatches">
              {allowNone && <button className="vec-colour vec-colour-none" title="None" aria-label="None" onClick={() => onPick(undefined)} />}
              {SWATCHES.map((c) => (
                <button key={c} className="vec-colour" style={{ background: c }} title={c} aria-label={c} onClick={() => onPick(c)} />
              ))}
            </div>
            <ColorPanel color={none ? '#4dabf7' : value!} setColor={(c) => onPick(c)} swatches={[]} />
          </div>
        </>
      )}
    </>
  )
}

export function Slider({ label, value, min, max, step = 1, onChange, unit = '' }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void; unit?: string }) {
  return (
    <label className="vec-slider">
      <span>
        {label}
        <em>
          {Math.round(value * 100) / 100}
          {unit}
        </em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

const round = (v: number) => Math.round(v * 100) / 100

/** Number box that applies on Enter or when leaving it, so typing "1" on the way to "128" doesn't jump. */
export function NumBox({ label, value, onSet, title }: { label: string; value: number; onSet(v: number): void; title?: string }) {
  const [text, setText] = useState<string | null>(null)
  const apply = () => {
    if (text === null) return
    const v = Number(text)
    setText(null)
    if (Number.isFinite(v)) onSet(v)
  }
  return (
    <label className="vec-numbox" title={title}>
      {label}
      <input className="input vec-num" inputMode="decimal" value={text ?? String(round(value))} onChange={(e) => setText(e.target.value)} onBlur={apply} onKeyDown={(e) => e.key === 'Enter' && apply()} />
    </label>
  )
}

/** A row of choices where one is on (plain words; the pro word in the tooltip). */
export function Seg<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; label: ReactNode; title?: string }[]; onPick(v: T): void; label: string }) {
  return (
    <div className="vec-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} className={o.id === value ? 'on' : ''} title={o.title} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A top-bar button with a small arrow that opens a menu under it. */
export function MenuButton(p: { label: string; icon: ReactNode; text?: string; open: boolean; onOpen(open: boolean): void; children: ReactNode; active?: boolean; onMain?: () => void; hint?: { 'data-key'?: string }; wide?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!p.open) return
    const close = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) p.onOpen(false)
    }
    // Esc closes the menu (and keeps the shell's Layout Mode shut, ED-7).
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      p.onOpen(false)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc, true)
    }
  }, [p, p.open])
  return (
    <div className="vec-menu-wrap" ref={wrap}>
      <span className={`vec-split${p.active ? ' is-active' : ''}`}>
        <button className="vec-tool" title={p.label} aria-label={p.label} aria-pressed={p.active} onClick={() => (p.onMain ? p.onMain() : p.onOpen(!p.open))} {...p.hint}>
          {p.icon}
          {p.text && <span className="vec-tool-text">{p.text}</span>}
        </button>
        <button className="vec-caret" title={`${p.label}: more`} aria-label={`${p.label}: more`} aria-expanded={p.open} onClick={() => p.onOpen(!p.open)}>
          <ChevronDown size={12} />
        </button>
      </span>
      {p.open && (
        <div className={`vec-menu${p.wide ? ' vec-menu-wide' : ''}`} role="menu" onPointerDown={(e) => e.stopPropagation()}>
          {p.children}
        </div>
      )}
    </div>
  )
}

/** Tick spacing on a ruler: 1, 2 or 5 × 10ⁿ drawing pixels, at least `minPx` screen pixels apart. */
export function rulerStep(scale: number, minPx = 60) {
  const raw = minPx / Math.max(1e-6, scale)
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? 10 * p
}

/** One ruler along the top (x) or the left (y) of the canvas. Press and drag out of it to make a guide. */
export function Ruler({ axis, offset, scale, length, onPull }: { axis: 'x' | 'y'; offset: number; scale: number; length: number; onPull(e: React.PointerEvent): void }) {
  const step = rulerStep(scale)
  const first = Math.floor(-offset / scale / step) * step
  const ticks: ReactNode[] = []
  for (let v = first; (v * scale + offset) < length; v += step / 5) {
    const at = v * scale + offset
    if (at < 0) continue
    const major = Math.abs(v / step - Math.round(v / step)) < 1e-6
    ticks.push(axis === 'x' ? <line key={v} x1={at} x2={at} y1={major ? 4 : 13} y2={18} /> : <line key={v} y1={at} y2={at} x1={major ? 4 : 13} x2={18} />)
    if (major)
      ticks.push(
        axis === 'x' ? (
          <text key={`t${v}`} x={at + 3} y={10}>
            {Math.round(v * 100) / 100}
          </text>
        ) : (
          <text key={`t${v}`} x={10} y={at + 3} transform={`rotate(-90 10 ${at + 3})`}>
            {Math.round(v * 100) / 100}
          </text>
        ),
      )
  }
  return (
    <svg className={`vec-ruler vec-ruler-${axis}`} onPointerDown={onPull} aria-label={axis === 'x' ? 'Ruler: drag down to make a guide' : 'Ruler: drag right to make a guide'}>
      {ticks}
    </svg>
  )
}

/** Gradient choices: off, straight or round; the colours in order with their places; direction. */
export function GradientEditor({ look, onPatch }: { look: Look; onPatch(p: (n: Look) => Look, undoStep?: boolean): void }) {
  const kind = !look.fill2Color ? 'none' : look.gradRadial ? 'round' : 'straight'
  const stops = gradStops(look)
  const mids = [...(look.gradMid ?? [])].sort((a, b) => a.at - b.at)
  const css = stops.map(([at, c]) => `${c} ${Math.round(at * 100)}%`).join(', ')
  const setMid = (id: string, p: Partial<GradStop>, undoStep = false) => onPatch((n) => ({ gradMid: (n.gradMid ?? []).map((m) => (m.id === id ? { ...m, ...p } : m)) }), undoStep)
  const addMid = () =>
    onPatch((n) => {
      // The new colour goes into the widest gap, so it never lands on top of another one.
      const all = gradStops(n)
      let at = 0.5
      let wide = -1
      for (let i = 1; i < all.length; i++)
        if (all[i][0] - all[i - 1][0] > wide) {
          wide = all[i][0] - all[i - 1][0]
          at = (all[i][0] + all[i - 1][0]) / 2
        }
      const near = all.find(([a]) => a >= at)?.[1] ?? '#ffffff'
      return { gradMid: [...(n.gradMid ?? []), { id: newId(), at: Math.round(at * 100) / 100, color: near === 'transparent' ? '#ffffff' : shade(near, 0.3) }] }
    }, true)
  const reverse = () =>
    onPatch(
      (n) => ({
        fillColor: n.fill2Color === 'transparent' ? 'transparent' : n.fill2Color,
        fill2Color: n.fillColor && n.fillColor !== 'transparent' ? n.fillColor : 'transparent',
        gradMid: n.gradMid?.map((m) => ({ ...m, at: Math.round((1 - m.at) * 100) / 100 })),
        gradLine: n.gradLine && !n.gradRadial ? [n.gradLine[2], n.gradLine[3], n.gradLine[0], n.gradLine[1]] : n.gradLine,
      }),
      true,
    )
  return (
    <>
      <div className="vec-field">
        <span>Gradient</span>
        <Seg<'none' | 'straight' | 'round'>
          label="Gradient"
          value={kind}
          onPick={(k) =>
            onPatch(
              (n) =>
                k === 'none'
                  ? { fill2Color: undefined }
                  : { gradRadial: k === 'round', gradLine: undefined, fill2Color: n.fill2Color ?? (n.fillColor && n.fillColor !== 'transparent' ? shade(n.fillColor, -0.35) : '#1c7ed6'), fillColor: n.fillColor && n.fillColor !== 'transparent' ? n.fillColor : '#4dabf7' },
              true,
            )
          }
          options={[
            { id: 'none', label: 'None', title: 'One colour' },
            { id: 'straight', label: 'Straight', title: 'Colours run in a line (Linear gradient)' },
            { id: 'round', label: 'Round', title: 'From the middle out (Radial gradient)' },
          ]}
        />
      </div>
      {kind !== 'none' && (
        <>
          <div className="vec-grad-bar" style={{ backgroundImage: `linear-gradient(to right, ${css})` }} aria-hidden>
            {mids.map((m) => (
              <span key={m.id} style={{ left: `${m.at * 100}%`, background: m.color }} />
            ))}
          </div>
          {mids.map((m, i) => (
            <div key={m.id} className="vec-grad-stop">
              <ColourButton label={`Middle colour ${i + 1}`} value={m.color} allowNone onPick={(c) => setMid(m.id, { color: c ?? 'transparent' })} />
              <input type="range" min={1} max={99} value={Math.round(m.at * 100)} aria-label={`Place of middle colour ${i + 1}`} onChange={(e) => setMid(m.id, { at: Number(e.target.value) / 100 })} />
              <button className="vec-tool" title="Remove this colour" aria-label="Remove this colour" onClick={() => onPatch((n) => ({ gradMid: (n.gradMid ?? []).filter((x) => x.id !== m.id) }), true)}>
                <X size={14} />
              </button>
            </div>
          ))}
          <div className="vec-row">
            <span>{kind === 'round' ? 'Outside colour' : 'Second colour'}</span>
            <ColourButton label="Second colour (none fades to see-through)" value={look.fill2Color} allowNone onPick={(c) => onPatch(() => ({ fill2Color: c ?? 'transparent' }))} />
          </div>
          <div className="vec-row vec-wrap">
            <button className="btn vec-small-btn" disabled={mids.length >= 8} onClick={addMid}>
              <Plus size={13} /> Add a colour
            </button>
            <button className="btn vec-small-btn" title="Swap the order of the colours" onClick={reverse}>
              <ArrowLeftRight size={13} /> Reverse
            </button>
            {look.gradLine && (
              <button className="btn vec-small-btn" title="Undo your dragged placement and fit the gradient to the shape again" onClick={() => onPatch(() => ({ gradLine: undefined }), true)}>
                Fit to the shape
              </button>
            )}
          </div>
          {kind === 'straight' && !look.gradLine && <Slider label="Direction" value={look.gradAngle ?? 0} min={0} max={359} onChange={(v) => onPatch(() => ({ gradAngle: v }))} unit="°" />}
          <p className="vec-muted vec-small">{kind === 'round' ? 'Press G and drag from the middle outwards to place it.' : 'Press G and drag across the shape to place it.'}</p>
        </>
      )}
    </>
  )
}
