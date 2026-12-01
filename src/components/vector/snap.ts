/**
 * Snapping for the Vector tool: things stick to other things' edges and middles, the drawing, points, guides,
 * angles, equal gaps, the grid and whole pixels. A session is built once when a drag starts (what can be snapped
 * to doesn't change while you drag), so each pointer move only looks at nearby targets and stays fast.
 */
import type { Rect } from '@/shared/canvas'
import type { XY } from './paths'

export interface SnapPrefs {
  on: boolean
  objects: boolean
  drawing: boolean
  points: boolean
  outlines: boolean
  guides: boolean
  angles: boolean
  gaps: boolean
  grid: boolean
  pixels: boolean
  angleStep: number
  gridSize: number
}

/** A pink snap line (x or y) or a short gap mark between two boxes. */
export interface Guide {
  x?: number
  y?: number
  /** Gap mark: from–to along the axis, drawn at `at` across it. */
  gap?: { axis: 'x' | 'y'; from: number; to: number; at: number }
}

export interface SnapResult {
  guides: Guide[]
  /** What it stuck to, in plain words ("Middle of the drawing", "45°"). */
  label?: string
}

interface Line {
  at: number
  label: string
}

/** Everything that can be snapped to, gathered once per drag. */
export interface SnapTargets {
  prefs: SnapPrefs
  xs: Line[]
  ys: Line[]
  /** Points (corners, centres, path points) in buckets for quick lookups. */
  points: Map<string, XY[]>
  cell: number
  /** Other things' boxes, for equal gaps. */
  boxes: Rect[]
  /** Outline sample points (when "Outlines" is on), bucketed like points. */
  outline: Map<string, XY[]>
}

export interface SnapSource {
  prefs: SnapPrefs
  artboard: { width: number; height: number }
  /** Other things (not the ones being moved). */
  others: { box: Rect; points?: XY[]; outline?: XY[] }[]
  guides: { axis: 'x' | 'y'; at: number }[]
  /** Screen pixels → drawing pixels, so buckets fit the snap distance. */
  tol: number
}

const MAX_POINTS = 20000
const key = (x: number, y: number, cell: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`

function bucket(pts: XY[], cell: number) {
  const m = new Map<string, XY[]>()
  for (const p of pts.slice(0, MAX_POINTS)) {
    const k = key(p[0], p[1], cell)
    const b = m.get(k)
    if (b) b.push(p)
    else m.set(k, [p])
  }
  return m
}

export function buildTargets(s: SnapSource): SnapTargets {
  const { prefs } = s
  const xs: Line[] = []
  const ys: Line[] = []
  const pts: XY[] = []
  const outline: XY[] = []
  if (prefs.drawing) {
    const { width: w, height: h } = s.artboard
    xs.push({ at: 0, label: 'Left edge of the drawing' }, { at: w / 2, label: 'Middle of the drawing' }, { at: w, label: 'Right edge of the drawing' })
    ys.push({ at: 0, label: 'Top edge of the drawing' }, { at: h / 2, label: 'Middle of the drawing' }, { at: h, label: 'Bottom edge of the drawing' })
    if (prefs.points) pts.push([0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2])
  }
  for (const o of s.others) {
    const b = o.box
    if (prefs.objects) {
      xs.push({ at: b.x, label: 'Edge' }, { at: b.x + b.width / 2, label: 'Middle' }, { at: b.x + b.width, label: 'Edge' })
      ys.push({ at: b.y, label: 'Edge' }, { at: b.y + b.height / 2, label: 'Middle' }, { at: b.y + b.height, label: 'Edge' })
    }
    if (prefs.points) {
      pts.push([b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height], [b.x + b.width / 2, b.y + b.height / 2])
      if (o.points) pts.push(...o.points)
    }
    if (prefs.outlines && o.outline) outline.push(...o.outline)
  }
  if (prefs.guides)
    for (const g of s.guides) (g.axis === 'x' ? xs : ys).push({ at: g.at, label: 'Guide' })
  const cell = Math.max(1e-6, s.tol * 4)
  return { prefs, xs, ys, points: bucket(pts, cell), cell, boxes: prefs.gaps ? s.others.map((o) => o.box) : [], outline: bucket(outline, cell) }
}

function nearestLine(lines: Line[], values: number[], tol: number) {
  let best: { off: number; line: Line } | null = null
  for (const l of lines)
    for (const v of values) {
      const off = l.at - v
      if (Math.abs(off) <= tol && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, line: l }
    }
  return best
}

function nearestPoint(m: Map<string, XY[]>, cell: number, p: XY, tol: number): XY | null {
  let best: XY | null = null
  let bd = tol
  const cx = Math.floor(p[0] / cell)
  const cy = Math.floor(p[1] / cell)
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const q of m.get(`${cx + i},${cy + j}`) ?? []) {
        const dd = Math.hypot(q[0] - p[0], q[1] - p[1])
        if (dd <= bd) {
          bd = dd
          best = q
        }
      }
  return best
}

const snapGrid = (v: number, size: number) => Math.round(v / size) * size

/** Straight-line angle snap: `force` (Shift) always snaps; otherwise only when close to a step. */
export function snapAngle(from: XY, to: XY, step: number, force: boolean, tolDeg = 4): { p: XY; label?: string } {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const len = Math.hypot(dx, dy)
  if (len < 1e-6 || step <= 0) return { p: to }
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI
  const snapped = Math.round(deg / step) * step
  if (!force && Math.abs(snapped - deg) > tolDeg) return { p: to }
  const r = (snapped * Math.PI) / 180
  const shown = ((Math.round(-snapped) % 360) + 360) % 360
  return { p: [from[0] + Math.cos(r) * len, from[1] + Math.sin(r) * len], label: `${shown}°` }
}

/** Snaps one point (pen clicks, line ends, points being moved, shape corners). */
export function snapPoint(t: SnapTargets, p: XY, tol: number, o: { from?: XY; shift?: boolean } = {}): { p: XY } & SnapResult {
  const pr = t.prefs
  if (!pr.on) return { p, guides: [] }
  // Angles first: a line at 45° is what you meant when you drew roughly 45°.
  if (o.from && (pr.angles || o.shift)) {
    const a = snapAngle(o.from, p, pr.angleStep || 15, !!o.shift)
    if (a.label) return { p: a.p, guides: [], label: a.label }
  }
  const pt = nearestPoint(t.points, t.cell, p, tol)
  if (pt) return { p: [pt[0], pt[1]], guides: [{ x: pt[0] }, { y: pt[1] }], label: 'Point' }
  const on = nearestPoint(t.outline, t.cell, p, tol)
  if (on) return { p: [on[0], on[1]], guides: [], label: 'Outline' }
  const gx = nearestLine(t.xs, [p[0]], tol)
  const gy = nearestLine(t.ys, [p[1]], tol)
  let [x, y] = p
  const guides: Guide[] = []
  const labels: string[] = []
  if (gx) {
    x += gx.off
    guides.push({ x: gx.line.at })
    labels.push(gx.line.label)
  } else if (pr.grid) x = snapGrid(x, pr.gridSize)
  else if (pr.pixels) x = Math.round(x)
  if (gy) {
    y += gy.off
    guides.push({ y: gy.line.at })
    if (!labels.includes(gy.line.label)) labels.push(gy.line.label)
  } else if (pr.grid) y = snapGrid(y, pr.gridSize)
  else if (pr.pixels) y = Math.round(y)
  return { p: [x, y], guides, label: labels.join(' · ') || (pr.grid && !gx && !gy ? 'Grid' : undefined) }
}

/** Equal gaps: the moved box sits the same distance from its neighbours as they are from theirs, or centred between two. */
function gapSnap(t: SnapTargets, box: Rect, axis: 'x' | 'y', tol: number): { off: number; guides: Guide[] } | null {
  const [pos, size, cpos, csize] = axis === 'x' ? (['x', 'width', 'y', 'height'] as const) : (['y', 'height', 'x', 'width'] as const)
  // Neighbours on the same row (or column): they overlap the box across the axis.
  const row = t.boxes.filter((b) => b[cpos] < box[cpos] + box[csize] && b[cpos] + b[csize] > box[cpos]).sort((a, b) => a[pos] - b[pos])
  if (!row.length) return null
  const before = row.filter((b) => b[pos] + b[size] <= box[pos] + box[size] / 2).at(-1)
  const after = row.find((b) => b[pos] >= box[pos] + box[size] / 2)
  const across = box[cpos] + box[csize] / 2
  const mark = (from: number, to: number): Guide => ({ gap: { axis, from, to, at: across } })
  const cands: { at: number; guides: (at: number) => Guide[] }[] = []
  if (before && after) {
    const room = after[pos] - (before[pos] + before[size]) - box[size]
    if (room > 0) cands.push({ at: before[pos] + before[size] + room / 2, guides: (at) => [mark(before[pos] + before[size], at), mark(at + box[size], after[pos])] })
  }
  // Gaps that already exist between neighbours on this row.
  const gaps: number[] = []
  for (let i = 1; i < row.length; i++) {
    const g = row[i][pos] - (row[i - 1][pos] + row[i - 1][size])
    if (g > 0) gaps.push(g)
  }
  for (const g of gaps) {
    if (before) cands.push({ at: before[pos] + before[size] + g, guides: (at) => [mark(before[pos] + before[size], at)] })
    if (after) cands.push({ at: after[pos] - g - box[size], guides: (at) => [mark(at + box[size], after[pos])] })
  }
  let best: { off: number; guides: Guide[] } | null = null
  for (const c of cands) {
    const off = c.at - box[pos]
    if (Math.abs(off) <= tol && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, guides: c.guides(c.at) }
  }
  return best
}

/** Snaps a box being moved by (dx, dy): its edges and middle stick to lines, then equal gaps, then the grid or whole pixels. */
export function snapMove(t: SnapTargets, box: Rect, dx: number, dy: number, tol: number): { dx: number; dy: number } & SnapResult {
  const pr = t.prefs
  if (!pr.on) return { dx, dy, guides: [] }
  const guides: Guide[] = []
  const labels: string[] = []
  const axis = (a: 'x' | 'y', d: number) => {
    const start = (a === 'x' ? box.x : box.y) + d
    const size = a === 'x' ? box.width : box.height
    const line = nearestLine(a === 'x' ? t.xs : t.ys, [start, start + size / 2, start + size], tol)
    if (line) {
      guides.push(a === 'x' ? { x: line.line.at } : { y: line.line.at })
      if (!labels.includes(line.line.label)) labels.push(line.line.label)
      return d + line.off
    }
    if (pr.gaps) {
      const moved = { ...box, [a]: start }
      const g = gapSnap(t, moved, a, tol)
      if (g) {
        guides.push(...g.guides)
        if (!labels.includes('Same gap')) labels.push('Same gap')
        return d + g.off
      }
    }
    if (pr.grid) return snapGrid(start, pr.gridSize) - (a === 'x' ? box.x : box.y)
    if (pr.pixels) return Math.round(start) - (a === 'x' ? box.x : box.y)
    return d
  }
  return { dx: axis('x', dx), dy: axis('y', dy), guides, label: labels.join(' · ') || undefined }
}

/** Snaps the edges being dragged while resizing (the others stay). Box in drawing space. */
export function snapResize(t: SnapTargets, old: Rect, next: Rect, tol: number): { box: Rect } & SnapResult {
  const pr = t.prefs
  if (!pr.on) return { box: next, guides: [] }
  const guides: Guide[] = []
  const labels: string[] = []
  const eps = 1e-6
  const edge = (v: number, lines: Line[], horizontal: boolean) => {
    const l = nearestLine(lines, [v], tol)
    if (l) {
      guides.push(horizontal ? { x: l.line.at } : { y: l.line.at })
      if (!labels.includes(l.line.label)) labels.push(l.line.label)
      return l.line.at
    }
    return pr.grid ? snapGrid(v, pr.gridSize) : pr.pixels ? Math.round(v) : v
  }
  let { x, y, width, height } = next
  const right = x + width
  const bottom = y + height
  const movedL = Math.abs(next.x - old.x) > eps
  const movedR = Math.abs(right - (old.x + old.width)) > eps
  const movedT = Math.abs(next.y - old.y) > eps
  const movedB = Math.abs(bottom - (old.y + old.height)) > eps
  if (movedL && !movedR) {
    x = edge(x, t.xs, true)
    width = right - x
  } else if (movedR && !movedL) width = edge(right, t.xs, true) - x
  if (movedT && !movedB) {
    y = edge(y, t.ys, false)
    height = bottom - y
  } else if (movedB && !movedT) height = edge(bottom, t.ys, false) - y
  return { box: { x, y, width: Math.max(1, width), height: Math.max(1, height) }, guides, label: labels.join(' · ') || undefined }
}
