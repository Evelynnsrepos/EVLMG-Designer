/** Point and line edits: cut, join, reverse, smooth, rounded corners, align points. All pure, on a path's sub-paths. */
import type { Anchor, SubPath, XY } from './paths'

const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lerp = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const copy = (a: Anchor): Anchor => ({ ...a, p: [...a.p] as XY, ...(a.in ? { in: [...a.in] as XY } : {}), ...(a.out ? { out: [...a.out] as XY } : {}) })

/** Cut at a point: a closed path opens there, an open line becomes two lines (the point is in both). */
export function cutAt(paths: SubPath[], sp: number, i: number): SubPath[] {
  const s = paths[sp]
  if (!s) return paths
  const a = s.anchors
  let parts: SubPath[]
  if (s.closed) {
    const start = copy(a[i])
    const end = copy(a[i])
    delete start.in
    delete end.out
    parts = [{ closed: false, anchors: [start, ...a.slice(i + 1), ...a.slice(0, i), end] }]
  } else {
    if (i <= 0 || i >= a.length - 1) return paths
    const left = a.slice(0, i + 1).map(copy)
    const right = a.slice(i).map(copy)
    delete left[left.length - 1].out
    delete right[0].in
    parts = [
      { closed: false, anchors: left },
      { closed: false, anchors: right },
    ]
  }
  return [...paths.slice(0, sp), ...parts, ...paths.slice(sp + 1)]
}

/** Runs every line the other way (start and end swap, so its line ends swap too). */
export function reversePaths(paths: SubPath[]): SubPath[] {
  return paths.map((s) => ({ closed: s.closed, anchors: [...s.anchors].reverse().map((a) => ({ ...copy(a), in: a.out && ([...a.out] as XY), out: a.in && ([...a.in] as XY) })) }))
}

/**
 * Joins the two closest open ends into one line (ends closer than `snap` melt into one point).
 * A single open line is closed instead. Returns null when there is nothing to join.
 */
export function joinEnds(paths: SubPath[], snap = 0.5): SubPath[] | null {
  const open = paths.map((s, k) => ({ s, k })).filter((x) => !x.s.closed && x.s.anchors.length > 1)
  if (!open.length) return null
  if (open.length === 1) {
    const { s, k } = open[0]
    const a = s.anchors.map(copy)
    if (a.length > 2 && dist(a[0].p, a[a.length - 1].p) <= snap) {
      a[0].in = a[a.length - 1].in
      a.pop()
    }
    return paths.map((x, j) => (j === k ? { closed: true, anchors: a } : x))
  }
  // Closest pair of ends of two different lines.
  let best: { a: number; b: number; aEnd: boolean; bEnd: boolean; d: number } | null = null
  for (let x = 0; x < open.length; x++)
    for (let y = x + 1; y < open.length; y++) {
      const A = open[x].s.anchors
      const B = open[y].s.anchors
      for (const aEnd of [true, false])
        for (const bEnd of [true, false]) {
          const d = dist(aEnd ? A[A.length - 1].p : A[0].p, bEnd ? B[B.length - 1].p : B[0].p)
          if (!best || d < best.d) best = { a: x, b: y, aEnd, bEnd, d }
        }
    }
  const b = best!
  // A runs towards the join, B runs away from it.
  let A = open[b.a].s.anchors.map(copy)
  let B = open[b.b].s.anchors.map(copy)
  if (!b.aEnd) A = reversePaths([{ closed: false, anchors: A }])[0].anchors
  if (b.bEnd) B = reversePaths([{ closed: false, anchors: B }])[0].anchors
  if (b.d <= snap) {
    A[A.length - 1].out = B[0].out
    B = B.slice(1)
  }
  const joined: SubPath = { closed: false, anchors: [...A, ...B] }
  const ka = open[b.a].k
  const kb = open[b.b].k
  return paths.flatMap((x, j) => (j === ka ? [joined] : j === kb ? [] : [x]))
}

/** Gives every point soft handles, so corners become smooth curves. */
export function smoothAll(paths: SubPath[], amount = 1 / 3): SubPath[] {
  return paths.map((s) => {
    const a = s.anchors
    const n = a.length
    return {
      closed: s.closed,
      anchors: a.map((x, i) => {
        const prev = s.closed ? a[(i - 1 + n) % n] : a[i - 1]
        const next = s.closed ? a[(i + 1) % n] : a[i + 1]
        if (!prev || !next) return { ...copy(x), in: undefined, out: undefined, kind: x.kind }
        const t: XY = [next.p[0] - prev.p[0], next.p[1] - prev.p[1]]
        const len = Math.hypot(t[0], t[1]) || 1
        const u: XY = [t[0] / len, t[1] / len]
        const dIn = dist(x.p, prev.p) * amount
        const dOut = dist(x.p, next.p) * amount
        return { p: [...x.p] as XY, in: [x.p[0] - u[0] * dIn, x.p[1] - u[1] * dIn] as XY, out: [x.p[0] + u[0] * dOut, x.p[1] + u[1] * dOut] as XY, kind: 'Smooth' as const }
      }),
    }
  })
}

/** Is this point a sharp corner? The line comes in and goes out in different directions (handles count, else the neighbours). */
function isCorner(s: SubPath, i: number) {
  const a = s.anchors
  const n = a.length
  const c = a[i]
  const prev = s.closed ? a[(i - 1 + n) % n] : a[i - 1]
  const next = s.closed ? a[(i + 1) % n] : a[i + 1]
  if (!prev || !next) return false
  const from = c.in && dist(c.in, c.p) > 1e-6 ? c.in : (prev.out ?? prev.p)
  const to = c.out && dist(c.out, c.p) > 1e-6 ? c.out : (next.in ?? next.p)
  const u: XY = [c.p[0] - from[0], c.p[1] - from[1]]
  const v: XY = [to[0] - c.p[0], to[1] - c.p[1]]
  const lu = Math.hypot(...u)
  const lv = Math.hypot(...v)
  if (lu < 1e-6 || lv < 1e-6) return false
  return (u[0] * v[0] + u[1] * v[1]) / (lu * lv) < 0.995
}

/** Rounds one corner point with a curve of about `r` pixels (never more than half of either side). */
export function roundCorner(paths: SubPath[], sp: number, i: number, r: number): SubPath[] {
  const s = paths[sp]
  const a = s?.anchors
  if (!a || r <= 0) return paths
  const n = a.length
  const prev = s.closed ? a[(i - 1 + n) % n] : a[i - 1]
  const next = s.closed ? a[(i + 1) % n] : a[i + 1]
  if (!prev || !next) return paths
  const c = a[i]
  // Directions along the sides: towards the neighbour's handle if it has one, else towards the neighbour.
  const from = c.in && dist(c.in, c.p) > 1e-6 ? c.in : (prev.out ?? prev.p)
  const to = c.out && dist(c.out, c.p) > 1e-6 ? c.out : (next.in ?? next.p)
  const rr = Math.min(r, dist(c.p, prev.p) / 2, dist(c.p, next.p) / 2)
  if (rr <= 1e-6) return paths
  const p1 = lerp(c.p, from, rr / (dist(c.p, from) || 1))
  const p2 = lerp(c.p, to, rr / (dist(c.p, to) || 1))
  // 0.55: a circle-like curve for a right angle.
  const k = 0.55
  const a1: Anchor = { p: p1, out: lerp(p1, c.p, k), kind: 'Corner' }
  const a2: Anchor = { p: p2, in: lerp(p2, c.p, k), kind: 'Corner' }
  const anchors = [...a.slice(0, i).map(copy), a1, a2, ...a.slice(i + 1).map(copy)]
  return paths.map((x, j) => (j === sp ? { closed: x.closed, anchors } : x))
}

/** Rounds every sharp corner of the path. */
export function roundAll(paths: SubPath[], r: number): SubPath[] {
  let out = paths
  for (let sp = 0; sp < out.length; sp++) {
    // Go backwards so the points still to do keep their numbers.
    for (let i = out[sp].anchors.length - 1; i >= 0; i--) if (isCorner(out[sp], i)) out = roundCorner(out, sp, i, r)
  }
  return out
}

export type PointAlign = 'left' | 'hcentre' | 'right' | 'top' | 'vcentre' | 'bottom'

/** Lines up the picked points (their handles move with them). */
export function alignPoints(paths: SubPath[], picks: { sp: number; i: number }[], how: PointAlign): SubPath[] {
  const pts = picks.map((p) => paths[p.sp]?.anchors[p.i]?.p).filter((p): p is XY => !!p)
  if (pts.length < 2) return paths
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const tx = how === 'left' ? Math.min(...xs) : how === 'right' ? Math.max(...xs) : how === 'hcentre' ? (Math.min(...xs) + Math.max(...xs)) / 2 : null
  const ty = how === 'top' ? Math.min(...ys) : how === 'bottom' ? Math.max(...ys) : how === 'vcentre' ? (Math.min(...ys) + Math.max(...ys)) / 2 : null
  return movePoints(paths, picks, (p) => [tx === null ? 0 : tx - p[0], ty === null ? 0 : ty - p[1]])
}

/** Moves picked points (with their handles) by a delta worked out per point. */
export function movePoints(paths: SubPath[], picks: { sp: number; i: number }[], delta: (p: XY) => XY): SubPath[] {
  const on = new Set(picks.map((p) => `${p.sp}:${p.i}`))
  return paths.map((s, sp) => ({
    closed: s.closed,
    anchors: s.anchors.map((a, i) => {
      if (!on.has(`${sp}:${i}`)) return a
      const [dx, dy] = delta(a.p)
      const mv = (q?: XY): XY | undefined => q && [q[0] + dx, q[1] + dy]
      return { ...a, p: mv(a.p)!, ...(a.in ? { in: mv(a.in) } : {}), ...(a.out ? { out: mv(a.out) } : {}) }
    }),
  }))
}
