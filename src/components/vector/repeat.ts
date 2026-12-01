/**
 * Mirror and repeat with live copies. A shape with `repeat` gets copies that are ordinary items in the drawing
 * (so they export, snap and show in the layers), each marked `linked` and rebuilt from the shape on every change.
 * Change the shape and every copy follows; "Make separate" drops `repeat` and the copies stay as they are.
 */
import { newId } from '@/core/model'
import type { NodeBase, Scene } from '@/shared/canvas'
import { nodeMatrix } from './paths'

export type RepeatKind = 'mirror-x' | 'mirror-y' | 'mirror-4' | 'around' | 'grid'

export interface Repeat {
  kind: RepeatKind
  /** Centre of the mirror lines or of the circle, in drawing pixels. */
  cx: number
  cy: number
  /** Around: how many in the circle (the shape itself included). */
  count?: number
  /** Around: every second slice mirrored, like a kaleidoscope. */
  mirror?: boolean
  /** Grid: columns, rows and the distance between them. */
  cols?: number
  rows?: number
  stepX?: number
  stepY?: number
}

/** On a copy: which shape it belongs to and which copy it is. */
export interface Linked {
  from: string
  i: number
}

export interface Repeating {
  repeat?: Repeat
  linked?: Linked
}

type M = number[]
export const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
const about = (cx: number, cy: number, m: M): M => mul([1, 0, 0, 1, cx, cy], mul(m, [1, 0, 0, 1, -cx, -cy]))
const turn = (deg: number): M => {
  const r = (deg * Math.PI) / 180
  return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]
}
/** Mirror across a line through the origin that points `deg` degrees from the x axis. */
const flipAt = (deg: number): M => {
  const r = (2 * deg * Math.PI) / 180
  return [Math.cos(r), Math.sin(r), Math.sin(r), -Math.cos(r), 0, 0]
}

/** Where each copy goes, in drawing space (the shape itself is not in the list). */
export function repeatMatrices(r: Repeat): M[] {
  const { cx, cy } = r
  switch (r.kind) {
    case 'mirror-x':
      return [about(cx, cy, [-1, 0, 0, 1, 0, 0])]
    case 'mirror-y':
      return [about(cx, cy, [1, 0, 0, -1, 0, 0])]
    case 'mirror-4':
      return [about(cx, cy, [-1, 0, 0, 1, 0, 0]), about(cx, cy, [1, 0, 0, -1, 0, 0]), about(cx, cy, [-1, 0, 0, -1, 0, 0])]
    case 'around': {
      const n = Math.max(2, Math.min(64, Math.round(r.count ?? 6)))
      const out: M[] = []
      for (let k = 0; k < n; k++) {
        const a = (360 * k) / n
        if (k) out.push(about(cx, cy, turn(a)))
        // Kaleidoscope: n mirror lines, 180/n degrees apart, the first half a slice right of straight up.
        if (r.mirror) out.push(about(cx, cy, flipAt(-90 + 180 / n + (180 * k) / n)))
      }
      return out
    }
    case 'grid': {
      const out: M[] = []
      const cols = Math.max(1, Math.min(50, Math.round(r.cols ?? 3)))
      const rows = Math.max(1, Math.min(50, Math.round(r.rows ?? 1)))
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (i || j) out.push([1, 0, 0, 1, i * (r.stepX ?? 0), j * (r.stepY ?? 0)])
      return out
    }
  }
}

/** Position, turn and scale of a matrix without skew (mirrors and turns of a shape never skew it). */
export function decompose(m: M) {
  const sx = Math.hypot(m[0], m[1])
  const round = (v: number) => Math.round(v * 1000) / 1000
  return { x: round(m[4]), y: round(m[5]), rotation: round((Math.atan2(m[1], m[0]) * 180) / Math.PI), scaleX: round(sx), scaleY: round((m[0] * m[3] - m[1] * m[2]) / (sx || 1)) }
}

type RNode = NodeBase & Repeating & { name?: string }

/** Copies we made, so unchanged shapes keep their copies as the same objects (nothing redrawn). */
const made = new WeakMap<object, RNode[]>()

function copiesOf<N extends RNode>(src: N, old: N[]): N[] {
  const cached = made.get(src) as N[] | undefined
  if (cached && cached.length === old.length && cached.every((c, i) => c === old[i])) return cached
  const mats = repeatMatrices(src.repeat!)
  const m0 = nodeMatrix(src)
  const out = mats.map((m, i) => {
    const prev = old.find((o) => o.linked!.i === i)
    return { ...src, ...decompose(mul(m, m0)), id: prev?.id ?? newId(), repeat: undefined, linked: { from: src.id, i }, name: `${src.name ?? 'Shape'} (copy)` } as N
  })
  made.set(src, out)
  return out
}

/** Rebuilds every live copy from its shape; copies whose shape is gone or no longer repeats stay as normal items. */
export function syncRepeats<N extends RNode>(scene: Scene<N>): Scene<N> {
  const nodes = scene.nodes
  if (!nodes.some((n) => n.repeat || n.linked)) return scene
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const old = new Map<string, N[]>()
  for (const n of nodes) if (n.linked) old.set(n.linked.from, [...(old.get(n.linked.from) ?? []), n])
  const out: N[] = []
  let changed = false
  for (const n of nodes) {
    if (n.linked) {
      if (byId.get(n.linked.from)?.repeat) continue
      out.push({ ...n, linked: undefined })
      changed = true
      continue
    }
    out.push(n)
    if (!n.repeat) continue
    const before = (old.get(n.id) ?? []).sort((a, b) => a.linked!.i - b.linked!.i)
    const after = copiesOf(n, before)
    out.push(...after)
    // Copies move up to sit right above their shape; only a real change makes a new scene.
    if (after.length !== before.length || after.some((c, i) => c !== before[i])) changed = true
  }
  if (!changed && out.length === nodes.length && out.every((n, i) => n === nodes[i])) return scene
  return { ...scene, nodes: out }
}

/** The copies a repeat would add to some not-yet-saved items (for the preview while drawing). */
export function withCopies<N extends RNode>(nodes: N[], r: Omit<Repeat, 'cx' | 'cy'> | undefined, cx: number, cy: number): N[] {
  if (!r) return nodes
  const mats = repeatMatrices({ ...r, cx, cy })
  return nodes.flatMap((n) => [n, ...mats.map((m, i) => ({ ...n, ...decompose(mul(m, nodeMatrix(n))), id: `${n.id}-c${i}` }) as N)])
}
