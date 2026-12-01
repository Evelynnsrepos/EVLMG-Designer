/**
 * Outlines for the Vector tool: line ends (arrows, dots…), end and corner styles, dash patterns, inside/outside
 * outlines and lines that get thinner. Pure geometry, shared by the canvas, the SVG file and "Outline to shape".
 */
import { pathD, type SubPath, type XY } from './paths'

export type EndKind = 'none' | 'arrow' | 'open' | 'thin' | 'triangle' | 'dot' | 'ring' | 'square' | 'diamond' | 'bar'
export type LineCap = 'round' | 'flat' | 'square'
export type LineJoin = 'round' | 'sharp' | 'cut'
export type StrokeAlign = 'middle' | 'inside' | 'outside'
export type DashKind = 'solid' | 'dash' | 'dot' | 'dashdot'
export type Taper = 'none' | 'start' | 'end' | 'both'

/** The outline fields of a look. All optional, so older drawings keep their outline. */
export interface StrokeLook {
  strokeColor?: string
  strokeWidth?: number
  /** Older files: dashed outline (now `dash: 'dash'`). */
  strokeDash?: boolean
  /** Older files: sharp corners and flat ends (now `lineJoin` + `lineCap`). */
  strokeSharp?: boolean
  startEnd?: EndKind
  endEnd?: EndKind
  /** Size of both line ends, times the normal size (1). */
  endSize?: number
  lineCap?: LineCap
  lineJoin?: LineJoin
  strokeAlign?: StrokeAlign
  dash?: DashKind
  /** Dash and gap length, times the normal length (1). */
  dashScale?: number
  taper?: Taper
}

export const END_KINDS: { id: EndKind; label: string }[] = [
  { id: 'none', label: 'No end' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'open', label: 'Open arrow' },
  { id: 'thin', label: 'Thin arrow' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'dot', label: 'Dot' },
  { id: 'ring', label: 'Ring' },
  { id: 'square', label: 'Square' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'bar', label: 'Bar' },
]

/** Outline settings with the old two switches read in. */
export function strokeStyle(n: StrokeLook) {
  const w = n.strokeWidth ?? 0
  const cap: LineCap = n.lineCap ?? (n.strokeSharp ? 'flat' : 'round')
  const join: LineJoin = n.lineJoin ?? (n.strokeSharp ? 'sharp' : 'round')
  const dash: DashKind = n.dash ?? (n.strokeDash ? 'dash' : 'solid')
  const k = (n.dashScale ?? 1) * w
  const pattern = dash === 'dash' ? [2 * k, 1.5 * k] : dash === 'dot' ? [0.001, 2 * k] : dash === 'dashdot' ? [3 * k, 1.5 * k, 0.001, 1.5 * k] : undefined
  return {
    width: w,
    cap,
    join,
    dash,
    pattern,
    // Dots only look round with round ends.
    capFor: dash === 'dot' || dash === 'dashdot' ? ('round' as const) : cap,
    canvasCap: (dash === 'dot' || dash === 'dashdot' ? 'round' : cap === 'flat' ? 'butt' : cap) as CanvasLineCap,
    canvasJoin: (join === 'sharp' ? 'miter' : join === 'cut' ? 'bevel' : 'round') as CanvasLineJoin,
    align: n.strokeAlign ?? 'middle',
    taper: n.taper ?? 'none',
    startEnd: n.startEnd ?? 'none',
    endEnd: n.endEnd ?? 'none',
    endSize: n.endSize ?? 1,
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100

/** A line end with its tip at (0, 0) pointing right (+x); `u` = outline width × end size. `back` = how far the line stops short. */
export function endShape(kind: EndKind, w: number, size = 1): { pts?: XY[]; circle?: { cx: number; r: number }; filled: boolean; back: number; line?: number } | null {
  const u = Math.max(0.5, w) * size
  switch (kind) {
    case 'arrow':
      return { pts: [[0, 0], [-3.4 * u, -1.8 * u], [-2.5 * u, 0], [-3.4 * u, 1.8 * u]], filled: true, back: 2.5 * u }
    case 'open':
      return { pts: [[-3 * u, -1.8 * u], [0, 0], [-3 * u, 1.8 * u]], filled: false, back: Math.max(0.5, w) * 0.5, line: Math.max(0.5, w) }
    case 'thin':
      return { pts: [[0, 0], [-4 * u, -1 * u], [-4 * u, 1 * u]], filled: true, back: 3 * u }
    case 'triangle':
      return { pts: [[0, 0], [-2.8 * u, -1.7 * u], [-2.8 * u, 1.7 * u]], filled: true, back: 2.6 * u }
    case 'dot':
      return { circle: { cx: 0, r: 1.4 * u }, filled: true, back: 0 }
    case 'ring':
      return { circle: { cx: 0, r: 1.4 * u }, filled: false, back: 1.4 * u, line: Math.max(0.5, w) * 0.75 }
    case 'square':
      return { pts: [[1.2 * u, -1.2 * u], [1.2 * u, 1.2 * u], [-1.2 * u, 1.2 * u], [-1.2 * u, -1.2 * u]], filled: true, back: 0 }
    case 'diamond':
      return { pts: [[1.6 * u, 0], [0, 1.6 * u], [-1.6 * u, 0], [0, -1.6 * u]], filled: true, back: 0 }
    case 'bar':
      return { pts: [[0.5 * w, -2 * u], [0.5 * w, 2 * u], [-0.5 * w, 2 * u], [-0.5 * w, -2 * u]], filled: true, back: 0 }
    default:
      return null
  }
}

/** Where the open sub-paths start and end, and which way the line runs there (unit vector pointing out of the line). */
export function openEnds(paths: SubPath[]): { sp: number; start: { at: XY; dir: XY }; end: { at: XY; dir: XY } }[] {
  const out: { sp: number; start: { at: XY; dir: XY }; end: { at: XY; dir: XY } }[] = []
  paths.forEach((s, sp) => {
    const a = s.anchors
    if (s.closed || a.length < 2) return
    const unit = (from: XY, to: XY): XY => {
      const l = Math.hypot(to[0] - from[0], to[1] - from[1])
      return l < 1e-9 ? [1, 0] : [(to[0] - from[0]) / l, (to[1] - from[1]) / l]
    }
    const towards = (p: XY, ...cands: (XY | undefined)[]) => cands.find((c) => c && Math.hypot(c[0] - p[0], c[1] - p[1]) > 1e-6) ?? p
    const first = a[0]
    const last = a[a.length - 1]
    out.push({
      sp,
      start: { at: first.p, dir: unit(towards(first.p, first.out, a[1].in, a[1].p), first.p) },
      end: { at: last.p, dir: unit(towards(last.p, last.in, a[a.length - 2].out, a[a.length - 2].p), last.p) },
    })
  })
  return out
}

/** SVG path data of one end, placed at `at` and turned to `dir`. */
export function endD(kind: EndKind, w: number, size: number, at: XY, dir: XY): { d: string; filled: boolean; line?: number } | null {
  const e = endShape(kind, w, size)
  if (!e) return null
  const [c, s] = dir
  const place = ([x, y]: XY): XY => [at[0] + x * c - y * s, at[1] + x * s + y * c]
  if (e.circle) {
    const [cx, cy] = place([e.circle.cx, 0])
    const r = r2(e.circle.r)
    return { d: `M ${r2(cx - r)} ${r2(cy)} A ${r} ${r} 0 1 0 ${r2(cx + r)} ${r2(cy)} A ${r} ${r} 0 1 0 ${r2(cx - r)} ${r2(cy)} Z`, filled: e.filled, line: e.line }
  }
  const pts = e.pts!.map(place)
  return { d: `M ${pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join(' L ')}${e.filled ? ' Z' : ''}`, filled: e.filled, line: e.line }
}

/** The outline's path with open lines pulled back under their arrowheads, so the line never pokes through the tip. */
export function trimmedPaths(paths: SubPath[], n: StrokeLook): SubPath[] {
  const st = strokeStyle(n)
  if (st.startEnd === 'none' && st.endEnd === 'none') return paths
  const ends = openEnds(paths)
  if (!ends.length) return paths
  return paths.map((s, sp) => {
    const e = ends.find((x) => x.sp === sp)
    if (!e) return s
    const anchors = s.anchors.map((a) => ({ ...a }))
    const pull = (i: number, kind: EndKind, dir: XY) => {
      const back = endShape(kind, st.width, st.endSize)?.back ?? 0
      if (!back) return
      const a = anchors[i]
      const seg = i === 0 ? anchors[1] : anchors[anchors.length - 2]
      // Never pull back past the middle of a short line.
      const room = Math.hypot(seg.p[0] - a.p[0], seg.p[1] - a.p[1]) / 2
      const k = Math.min(back, room)
      const mv = (q?: XY): XY | undefined => (q ? [q[0] - dir[0] * k, q[1] - dir[1] * k] : undefined)
      anchors[i] = { ...a, p: mv(a.p)!, ...(a.in ? { in: mv(a.in) } : {}), ...(a.out ? { out: mv(a.out) } : {}) }
    }
    pull(0, st.startEnd, e.start.dir)
    pull(anchors.length - 1, st.endEnd, e.end.dir)
    return { ...s, anchors }
  })
}

/** Every line end of a path, ready to draw in the node's own space. */
export function endsOf(paths: SubPath[], n: StrokeLook): { d: string; filled: boolean; line?: number }[] {
  const st = strokeStyle(n)
  if (!st.width || (st.startEnd === 'none' && st.endEnd === 'none')) return []
  return openEnds(paths).flatMap((e) => [endD(st.startEnd, st.width, st.endSize, e.start.at, e.start.dir), endD(st.endEnd, st.width, st.endSize, e.end.at, e.end.dir)].filter((x): x is NonNullable<typeof x> => !!x))
}

const lerp = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
function bez(p0: XY, p1: XY, p2: XY, p3: XY, t: number): XY {
  const a = lerp(p0, p1, t)
  const b = lerp(p1, p2, t)
  const c = lerp(p2, p3, t)
  return lerp(lerp(a, b, t), lerp(b, c, t), t)
}

/** Points along one sub-path (curves sampled), for thinner-towards outlines. */
export function samplePath(s: SubPath, steps = 12): XY[] {
  const a = s.anchors
  const out: XY[] = a.length ? [a[0].p] : []
  const segs = s.closed ? a.length : a.length - 1
  for (let i = 0; i < segs; i++) {
    const p = a[i]
    const q = a[(i + 1) % a.length]
    const straight = (!p.out || (p.out[0] === p.p[0] && p.out[1] === p.p[1])) && (!q.in || (q.in[0] === q.p[0] && q.in[1] === q.p[1]))
    if (straight) out.push(q.p)
    else for (let k = 1; k <= steps; k++) out.push(bez(p.p, p.out ?? p.p, q.in ?? q.p, q.p, k / steps))
  }
  return out
}

/** Width factor (0..1) along a line that gets thinner towards its start, end or both. */
export function taperAt(taper: Taper, t: number) {
  const min = 0.12
  if (taper === 'start') return min + (1 - min) * t
  if (taper === 'end') return min + (1 - min) * (1 - t)
  if (taper === 'both') return min + (1 - min) * Math.sin(Math.PI * t)
  return 1
}

/** A thinner-towards outline as one filled shape (open sub-paths only; closed ones keep a normal outline). */
export function taperD(paths: SubPath[], width: number, taper: Taper): string {
  const parts: string[] = []
  for (const s of paths) {
    if (s.closed) continue
    const pts = samplePath(s).filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-6)
    if (pts.length < 2) continue
    const len = [0]
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    const total = len[len.length - 1] || 1
    const left: XY[] = []
    const right: XY[] = []
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const nx = -(b[1] - a[1]) / l
      const ny = (b[0] - a[0]) / l
      const h = (width / 2) * taperAt(taper, len[i] / total)
      left.push([p[0] + nx * h, p[1] + ny * h])
      right.push([p[0] - nx * h, p[1] - ny * h])
    })
    const ring = [...left, ...right.reverse()]
    parts.push(`M ${ring.map((p) => `${r2(p[0])} ${r2(p[1])}`).join(' L ')} Z`)
  }
  return parts.join(' ')
}

/** True when a path has at least one open line (line ends and thinner-towards apply). */
export const hasOpenLine = (paths: SubPath[] | undefined) => !!paths?.some((s) => !s.closed && s.anchors.length >= 2)

/** Outline pieces for drawing: the (trimmed) line, its ends, or the tapered shape. Cached per node object. */
export interface StrokeParts {
  /** Path data for a normal outline, already pulled back under the ends. */
  lineD: string
  /** Filled shape instead of a normal outline (thinner towards). */
  taperD?: string
  ends: { d: string; filled: boolean; line?: number }[]
}

const cache = new WeakMap<object, StrokeParts>()

export function strokeParts(n: StrokeLook & { paths?: SubPath[] }, shapeD: () => string): StrokeParts {
  const hit = cache.get(n)
  if (hit) return hit
  const st = strokeStyle(n)
  let parts: StrokeParts
  if (!n.paths || !hasOpenLine(n.paths)) parts = { lineD: shapeD(), ends: [] }
  else {
    const closed = n.paths.filter((s) => s.closed)
    const tapered = st.taper !== 'none'
    parts = {
      // Closed sub-paths of a tapered path keep a normal outline.
      lineD: tapered ? pathD(closed) : pathD(trimmedPaths(n.paths, n)),
      taperD: tapered ? taperD(n.paths, st.width, st.taper) : undefined,
      ends: endsOf(n.paths, n),
    }
  }
  cache.set(n, parts)
  return parts
}
