/**
 * The Vector tool's own canvas tools. Each drag is shown as a preview and saved as ONE undo step when it ends.
 */
import { Blend, Brush, Combine, MousePointer2, PenTool, Pipette, Slash, Spline } from 'lucide-react'
import { newId } from '@/core/model'
import { addNodes, deleteNodes, startMarquee, startMove, translateNodes, type CanvasApi, type CanvasTool, type Id, type Rect, type Scene, type ToolPointerEvent } from '@/shared/canvas'
import { combine, fitCurve, regions, type Piece } from './geom'
import { movePoints } from './pathEdit'
import { geomOf, isPaint, type Look, type PaintNode, type PathNode, type VectorNode } from './model'
import type { Guide } from './snap'
import { applyMatrix, dragPart, insertAnchor, invertMatrix, nearestSegment, nodeMatrix, normalize, pathD, removeAnchor, toggleSmooth, type Anchor, type SubPath, type XY } from './paths'

type Api = CanvasApi<VectorNode>

/** Screen pixels within which a point, handle, outline or snap line counts as "under the pointer". */
const GRAB_PX = 8

// ---------- helpers ----------

/** A new point path from points in drawing space (x/y take the box corner). */
export function pathNode(layerId: Id, paths: SubPath[], look: Partial<PathNode>): PathNode {
  const nm = normalize(paths)
  return { id: newId(), kind: 'vpath', layerId, x: nm.dx, y: nm.dy, width: nm.width, height: nm.height, ...look, paths: nm.paths }
}

/** Only the paint fields, to copy a look from one item to a new one. */
const LOOK_KEYS = ['fillColor', 'fill2Color', 'gradAngle', 'gradRadial', 'gradMid', 'gradLine', 'strokeColor', 'strokeWidth', 'strokeDash', 'strokeSharp', 'opacity', 'shadow', 'glow', 'shadowColor', 'shadowSize', 'startEnd', 'endEnd', 'endSize', 'lineCap', 'lineJoin', 'strokeAlign', 'dash', 'dashScale', 'taper'] as const satisfies readonly (keyof Look)[]

export function lookOf(n: Look): Look {
  return Object.fromEntries(LOOK_KEYS.map((k) => [k, n[k]]).filter(([, v]) => v !== undefined)) as Look
}

/** After editing points: keep them inside (0, 0)–(w, h) and move the node so nothing jumps on screen. */
export function withPaths(n: PathNode, paths: SubPath[]): PathNode {
  const nm = normalize(paths)
  const [x, y] = applyMatrix(nodeMatrix(n), [nm.dx, nm.dy])
  return { ...n, x, y, paths: nm.paths, width: nm.width, height: nm.height }
}

/** Selected items plus everything in their groups. */
export function expandGroups(scene: Scene<VectorNode>, ids: Id[]): Id[] {
  const groups = new Set(scene.nodes.filter((n) => ids.includes(n.id) && n.groupId).map((n) => n.groupId))
  if (!groups.size) return ids
  return [...new Set([...ids, ...scene.nodes.filter((n) => n.groupId && groups.has(n.groupId)).map((n) => n.id)])]
}

/** Combines the selected shapes (back to front) into new paths. `keepFrom` stores the originals for "Take apart". */
export function combineNodes(scene: Scene<VectorNode>, ids: Id[], mode: Parameters<typeof combine>[0]): { scene: Scene<VectorNode>; ids: Id[] } {
  const stack = scene.nodes.filter((n): n is PaintNode => ids.includes(n.id) && isPaint(n))
  if (stack.length < 2) throw new Error('Select at least two shapes first.')
  const pieces = combine(mode, stack.map(geomOf)).filter((p) => p.paths.length)
  const layerId = stack[stack.length - 1].layerId
  const keep = mode !== 'divide'
  const made = pieces.map((p) => pathNode(layerId, p.paths, { ...lookOf(stack[p.sources[0]] ?? stack[0]), name: 'Combined shape', evenOdd: false, ...(keep ? { from: stack } : {}) }))
  // The result takes the place of the back-most shape, so things in between keep their order.
  const at = scene.nodes.findIndex((n) => n.id === stack[0].id)
  const rest = deleteNodes(scene, stack.map((n) => n.id))
  const nodes = [...rest.nodes]
  nodes.splice(Math.min(at, nodes.length), 0, ...made)
  return { scene: { ...rest, nodes }, ids: made.map((n) => n.id) }
}

// ---------- select: groups, snapping, double-click to edit points ----------

export type { Guide }

/** Snapping during one drag (built by the view from the Snap menu). Hold Ctrl (mod) to skip it. */
export interface SnapSession {
  point(p: XY, o?: { from?: XY; shift?: boolean; mod?: boolean }): XY
  move(box: Rect, dx: number, dy: number, mod?: boolean): { dx: number; dy: number }
  end(): void
}
export type Snapper = (api: Api, exclude: Id[]) => SnapSession

const unionRect = (rs: Rect[]): Rect => {
  const x0 = Math.min(...rs.map((r) => r.x))
  const y0 = Math.min(...rs.map((r) => r.y))
  return { x: x0, y: y0, width: Math.max(...rs.map((r) => r.x + r.width)) - x0, height: Math.max(...rs.map((r) => r.y + r.height)) - y0 }
}

export function vectorSelectTool(o: { snapper: Snapper; onEditPoints(id: Id): void }): CanvasTool<VectorNode> {
  return {
    id: 'select',
    label: 'Select',
    icon: MousePointer2,
    shortcut: 'V',
    keyId: 'vector.select',
    pointerDown(e, api) {
      if (e.button !== 0) return
      // Selecting through this wrapper always takes the whole group along.
      const grouped: Api = Object.create(api, { select: { value: (ids: Id[], mode?: 'replace' | 'add' | 'toggle') => api.select(expandGroups(api.scene, ids), mode) } })
      if (!e.targetId) return startMarquee(e, grouped)
      const target = api.scene.nodes.find((n) => n.id === e.targetId)
      if (e.clickCount === 2 && isPaint(target)) return void o.onEditPoints(target.id)
      if (!e.shift && !e.mod && !api.selection.includes(e.targetId)) api.select(expandGroups(api.scene, [e.targetId]))
      const moving = expandGroups(api.scene, api.selection.includes(e.targetId) ? api.selection : [e.targetId])
      const boxes = moving.map((id) => api.getWorldBounds(id)).filter((b): b is Rect => !!b)
      const snap = o.snapper(api, moving)
      let mod = false
      const box = boxes.length ? unionRect(boxes) : null
      const first = api.scene.nodes.find((n) => n.id === moving[0])
      // Moves go through `preview`; read how far the recipe moved things and snap that distance instead.
      const snapping: Api = Object.create(grouped, {
        preview: {
          value: (recipe: ((s: Scene<VectorNode>) => Scene<VectorNode>) | null) => {
            if (!recipe || !box || !first) return api.preview(recipe)
            const moved = recipe(api.scene).nodes.find((n) => n.id === first.id)
            if (!moved) return api.preview(recipe)
            const s = snap.move(box, moved.x - first.x, moved.y - first.y, mod)
            api.preview((sc) => translateNodes(sc, moving, s.dx, s.dy))
          },
        },
      })
      const g = startMove(e, snapping, e.targetId)
      if (!g) return snap.end()
      return {
        move: (m) => {
          mod = m.mod
          g.move?.(m)
        },
        up: () => (g.up(), snap.end()),
        cancel: () => (g.cancel?.(), snap.end()),
      }
    },
  }
}

// ---------- pen ----------

/** What a new open line looks like: the outline settings, or a line in the fill colour when there is no outline. */
export function lineLook(look: Look): Partial<PathNode> {
  return { ...look, fillColor: 'transparent', strokeColor: look.strokeWidth ? look.strokeColor : (look.fillColor && look.fillColor !== 'transparent' ? look.fillColor : '#1d1a2b'), strokeWidth: look.strokeWidth || 4 }
}

export function penTool(o: { look(): Look; layer(): Id; done(id: Id): void; snapper: Snapper }): CanvasTool<VectorNode> {
  let anchors: Anchor[] = []
  let hoverAt: XY | null = null
  let snap: SnapSession | null = null
  const draft = (api: Api, closed = false) => {
    const pts = hoverAt && !closed ? [...anchors, { p: hoverAt }] : anchors
    api.setDraft(pts.length > 1 ? [{ ...pathNode(o.layer(), [{ anchors: pts, closed }], { strokeColor: '#4dabf7', strokeWidth: 1.5 / api.viewport.scale, fillColor: 'transparent' }), x: 0, y: 0, paths: [{ anchors: pts, closed }] }] : null)
  }
  const session = (api: Api) => (snap ??= o.snapper(api, []))
  const finish = (api: Api, closed: boolean) => {
    const pts = anchors
    anchors = []
    hoverAt = null
    api.setDraft(null)
    snap?.end()
    snap = null
    if (pts.length < 2) return
    const look = o.look()
    const fillable = closed && pts.length > 2
    const n = pathNode(o.layer(), [{ anchors: pts, closed: fillable }], { ...(fillable ? look : lineLook(look)), name: fillable ? 'Shape' : 'Line' })
    api.update((s) => addNodes(s, [n]))
    o.done(n.id)
  }
  const at = (e: ToolPointerEvent, api: Api): XY => session(api).point([e.world.x, e.world.y], { from: anchors.at(-1)?.p, shift: e.shift, mod: e.mod })
  return {
    id: 'pen',
    label: 'Pen (P): click for corners, drag for curves, click the first point to close. Enter or double-click ends a line.',
    icon: PenTool,
    shortcut: 'P',
    keyId: 'vector.pen',
    cursor: 'crosshair',
    pointerDown(e, api) {
      if (e.button !== 0) return
      const tol = GRAB_PX / api.viewport.scale
      const raw: XY = [e.world.x, e.world.y]
      if (anchors.length > 2 && Math.hypot(raw[0] - anchors[0].p[0], raw[1] - anchors[0].p[1]) < tol) return void finish(api, true)
      if (e.clickCount === 2 && anchors.length > 1) return void finish(api, false)
      const p = at(e, api)
      anchors = [...anchors, { p }]
      draft(api)
      return {
        move(m) {
          const h: XY = [m.world.x, m.world.y]
          if (Math.hypot(h[0] - p[0], h[1] - p[1]) < tol / 2) return
          // Dragging pulls out a smooth curve: the next curve follows the drag, the last one mirrors it.
          anchors[anchors.length - 1] = { p, out: h, in: [2 * p[0] - h[0], 2 * p[1] - h[1]], kind: 'Smooth' }
          hoverAt = null
          draft(api)
        },
      }
    },
    hover(e, api) {
      if (!anchors.length) return
      hoverAt = e ? at(e, api) : null
      draft(api)
    },
    keyDown(e, api) {
      if (!anchors.length) return false
      if (e.key === 'Enter') return finish(api, false), true
      if (e.key === 'Escape') return finish(api, false), e.preventDefault(), true
      if (e.key === 'Backspace' || e.key === 'Delete') return (anchors = anchors.slice(0, -1)), draft(api), true
      return false
    },
    deactivate(api) {
      finish(api, false)
    },
  }
}

// ---------- line ----------

/** Line (L): drag for a straight line; or click, click, click for a line with corners (double-click or Enter ends it). */
export function lineTool(o: { look(): Look; layer(): Id; done(id: Id): void; snapper: Snapper }): CanvasTool<VectorNode> {
  let pts: XY[] = []
  let hoverAt: XY | null = null
  let snap: SnapSession | null = null
  const session = (api: Api) => (snap ??= o.snapper(api, []))
  const show = (api: Api) => {
    const all = hoverAt ? [...pts, hoverAt] : pts
    if (all.length < 2) return api.setDraft(null)
    const sub = [{ anchors: all.map((p) => ({ p })), closed: false }]
    api.setDraft([{ ...pathNode(o.layer(), sub, lineLook(o.look())), x: 0, y: 0, paths: sub }])
  }
  const finish = (api: Api) => {
    const done = pts
    pts = []
    hoverAt = null
    api.setDraft(null)
    snap?.end()
    snap = null
    if (done.length < 2) return
    const n = pathNode(o.layer(), [{ anchors: done.map((p) => ({ p })), closed: false }], { ...lineLook(o.look()), name: 'Line' })
    api.update((s) => addNodes(s, [n]))
    o.done(n.id)
  }
  const at = (e: ToolPointerEvent, api: Api): XY => session(api).point([e.world.x, e.world.y], { from: pts.at(-1), shift: e.shift, mod: e.mod })
  return {
    id: 'line',
    label: 'Line (L): drag for a straight line, or click from corner to corner and double-click to end. Shift keeps the angle.',
    icon: Slash,
    shortcut: 'L',
    keyId: 'vector.line',
    cursor: 'crosshair',
    pointerDown(e, api) {
      if (e.button !== 0) return
      if (e.clickCount === 2 && pts.length > 1) return void finish(api)
      const p = at(e, api)
      // A second click on the last point ends the line too.
      if (pts.length > 1 && Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) < GRAB_PX / api.viewport.scale) return void finish(api)
      const first = !pts.length
      pts = [...pts, p]
      hoverAt = null
      let dragged = false
      return {
        move(m) {
          if (!first) return
          if (!dragged && Math.hypot(m.screen.x - e.screen.x, m.screen.y - e.screen.y) < 4) return
          dragged = true
          hoverAt = at(m, api)
          show(api)
        },
        up(m) {
          // A drag makes a finished straight line; a click starts a line with corners.
          if (dragged) {
            pts = [p, at(m, api)]
            finish(api)
          } else show(api)
        },
        cancel() {
          pts = []
          api.setDraft(null)
        },
      }
    },
    hover(e, api) {
      if (!pts.length) return
      hoverAt = e ? at(e, api) : null
      show(api)
    },
    keyDown(e, api) {
      if (!pts.length) return false
      if (e.key === 'Enter') return finish(api), true
      if (e.key === 'Escape') return finish(api), e.preventDefault(), true
      if (e.key === 'Backspace' || e.key === 'Delete') return (pts = pts.slice(0, -1)), show(api), true
      return false
    },
    deactivate(api) {
      finish(api)
    },
  }
}

// ---------- eyedropper ----------

/** Eyedropper (I): click a shape to take its look. With things selected they get it too (one undo step). */
export function eyedropperTool(o: { take(look: Look): void }): CanvasTool<VectorNode> {
  return {
    id: 'eyedropper',
    label: 'Eyedropper (I): click a shape to take its colours and outline',
    icon: Pipette,
    shortcut: 'I',
    keyId: 'vector.eyedropper',
    cursor: 'copy',
    pointerDown(e, api) {
      if (e.button !== 0 || !e.targetId) return
      const n = api.scene.nodes.find((x) => x.id === e.targetId)
      if (isPaint(n)) o.take(lookOf(n))
      else if (n?.kind === 'text') o.take({ fillColor: n.textColor })
    },
  }
}

// ---------- pencil ----------

export function pencilTool(o: { look(): Look; layer(): Id; smooth(): number; done(id: Id): void }): CanvasTool<VectorNode> {
  return {
    id: 'pencil',
    label: 'Pencil (N): draw freely, it turns into smooth curves',
    icon: Brush,
    shortcut: 'N',
    keyId: 'vector.pencil',
    cursor: 'crosshair',
    pointerDown(e, api) {
      if (e.button !== 0) return
      const pts: XY[] = [[e.world.x, e.world.y]]
      const show = () => api.setDraft([{ ...pathNode(o.layer(), [{ anchors: pts.map((p) => ({ p })), closed: false }], { strokeColor: '#4dabf7', strokeWidth: 2 / api.viewport.scale, fillColor: 'transparent' }), x: 0, y: 0, paths: [{ anchors: pts.map((p) => ({ p })), closed: false }] }])
      return {
        move(m) {
          pts.push([m.world.x, m.world.y])
          show()
        },
        up() {
          api.setDraft(null)
          if (pts.length < 3) return
          const tol = GRAB_PX / api.viewport.scale
          const closed = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < tol * 2
          let fit: Piece | undefined
          try {
            fit = fitCurve(pts, closed, (o.smooth() / 100) * 6 / api.viewport.scale + 0.2)
          } catch {
            fit = { paths: [{ anchors: pts.map((p) => ({ p })), closed }], sources: [0] }
          }
          if (!fit?.paths.length) return
          const look = o.look()
          const n = pathNode(o.layer(), fit.paths, { ...(closed ? look : lineLook(look)), name: closed ? 'Drawn shape' : 'Drawn line' })
          api.update((s) => addNodes(s, [n]))
          o.done(n.id)
        },
        cancel: () => api.setDraft(null),
      }
    },
  }
}

// ---------- edit points ----------

export interface PointPick {
  sp: number
  i: number
}

/** What is under the pointer on the path being edited, in its own space. */
export function pickPart(n: PathNode, world: XY, tolWorld: number, picked: PointPick | null) {
  const inv = invertMatrix(nodeMatrix(n))
  const q = applyMatrix(inv, world)
  const tol = tolWorld / Math.max(0.01, Math.min(Math.abs(n.scaleX ?? 1), Math.abs(n.scaleY ?? 1)))
  const near = (p?: XY) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol
  // The picked point's handles first: they sit on top.
  if (picked) {
    const a = n.paths[picked.sp]?.anchors[picked.i]
    if (a && near(a.out)) return { kind: 'out' as const, ...picked, q }
    if (a && near(a.in)) return { kind: 'in' as const, ...picked, q }
  }
  for (let sp = 0; sp < n.paths.length; sp++) for (let i = 0; i < n.paths[sp].anchors.length; i++) if (near(n.paths[sp].anchors[i].p)) return { kind: 'p' as const, sp, i, q }
  const seg = nearestSegment(n.paths, q)
  if (seg && seg.dist <= tol) return { kind: 'segment' as const, sp: seg.sp, i: seg.i, t: seg.t, q }
  return null
}

export function pointsTool(o: {
  editing(): PathNode | null
  /** Picked points; the last one is the one whose handles show. */
  picks(): PointPick[]
  setPicks(p: PointPick[]): void
  /** Clicked another shape: edit that one instead (live shapes become points first). */
  switchTo(id: Id | null): void
  snapper: Snapper
}): CanvasTool<VectorNode> {
  const same = (a: PointPick, b: PointPick) => a.sp === b.sp && a.i === b.i
  const removePicked = (api: Api) => {
    const n = o.editing()
    const picks = o.picks()
    if (!n || !picks.length) return false
    // Highest numbers first, so the others keep theirs.
    const order = [...picks].sort((a, b) => b.sp - a.sp || b.i - a.i)
    let paths = n.paths
    for (const p of order) paths = removeAnchor(paths, p.sp, p.i)
    o.setPicks([])
    api.update((s) => (paths.length ? { ...s, nodes: s.nodes.map((x) => (x.id === n.id ? withPaths(n, paths) : x)) } : deleteNodes(s, [n.id])))
    if (!paths.length) o.switchTo(null)
    return true
  }
  return {
    id: 'points',
    label: 'Edit points (A): drag points and handles, click the outline to add a point, Shift-click or drag a box to pick several, double-click a point for corner/smooth, Delete removes it',
    icon: Spline,
    shortcut: 'A',
    keyId: 'vector.points',
    pointerDown(e, api) {
      if (e.button !== 0) return
      const n = o.editing()
      const picks = o.picks()
      const picked = picks[picks.length - 1] ?? null
      const hit = n ? pickPart(n, [e.world.x, e.world.y], GRAB_PX / api.viewport.scale, picked) : null
      if (!n || !hit) {
        // Empty space: drag a box to pick points; a plain click leaves (or edits the shape clicked).
        if (!n || (e.targetId && e.targetId !== n.id)) {
          o.setPicks([])
          o.switchTo(e.targetId)
          return
        }
        const a: XY = [e.world.x, e.world.y]
        let b = a
        const keep = e.shift ? picks : []
        return {
          move(m) {
            b = [m.world.x, m.world.y]
            const box: SubPath = { closed: true, anchors: [{ p: a }, { p: [b[0], a[1]] }, { p: b }, { p: [a[0], b[1]] }] }
            api.setDraft([{ ...pathNode(n.layerId, [box], { strokeColor: '#4dabf7', strokeWidth: 1 / api.viewport.scale, fillColor: '#4dabf722' }), x: 0, y: 0, paths: [box] }])
          },
          up() {
            api.setDraft(null)
            if (Math.hypot(b[0] - a[0], b[1] - a[1]) * api.viewport.scale < 3) {
              if (!e.shift) {
                o.setPicks([])
                o.switchTo(null)
              }
              return
            }
            const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
            const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
            const m0 = nodeMatrix(n)
            const inside: PointPick[] = []
            n.paths.forEach((s, sp) =>
              s.anchors.forEach((an, i) => {
                const [x, y] = applyMatrix(m0, an.p)
                if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !keep.some((k) => same(k, { sp, i }))) inside.push({ sp, i })
              }),
            )
            o.setPicks([...keep, ...inside])
          },
          cancel: () => api.setDraft(null),
        }
      }
      const inv = invertMatrix(nodeMatrix(n))
      let base = n.paths
      let part: 'p' | 'in' | 'out' = hit.kind === 'segment' ? 'p' : hit.kind
      let pick: PointPick = { sp: hit.sp, i: hit.i }
      if (hit.kind === 'p' && e.shift) {
        // Shift-click adds or takes away one point.
        o.setPicks(picks.some((p) => same(p, pick)) ? picks.filter((p) => !same(p, pick)) : [...picks, pick])
        return
      }
      if (hit.kind === 'segment') {
        base = insertAnchor(n.paths, hit.sp, hit.i, hit.t)
        pick = { sp: hit.sp, i: hit.i + 1 }
        part = 'p'
      } else if (e.clickCount === 2 && hit.kind === 'p') {
        o.setPicks([pick])
        api.update((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === n.id ? withPaths(n, toggleSmooth(n.paths, pick.sp, pick.i)) : x)) }))
        return
      }
      // Grabbing one of several picked points moves them all together.
      const group = hit.kind === 'p' && picks.length > 1 && picks.some((p) => same(p, pick)) ? picks : null
      o.setPicks(group ? [...picks.filter((p) => !same(p, pick)), pick] : [pick])
      const show = (paths: SubPath[]) => api.preview((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === n.id ? withPaths(n, paths) : x)) }))
      if (hit.kind === 'segment') show(base)
      let moved = hit.kind === 'segment'
      const start = hit.q
      // Points stick to other things; handles keep their angle steps from their point with Shift.
      const snap = o.snapper(api, [n.id])
      const m0 = nodeMatrix(n)
      const anchorAt = base[pick.sp]?.anchors[pick.i]?.p
      return {
        move(m) {
          const raw: XY = [m.world.x, m.world.y]
          const w = part === 'p' ? snap.point(raw, { mod: m.mod }) : anchorAt && m.shift ? snap.point(raw, { from: applyMatrix(m0, anchorAt), shift: true, mod: m.mod }) : raw
          const q = applyMatrix(inv, w)
          if (!moved && Math.hypot(q[0] - start[0], q[1] - start[1]) * api.viewport.scale < 3) return
          moved = true
          if (group && anchorAt) {
            const d: XY = [q[0] - anchorAt[0], q[1] - anchorAt[1]]
            show(movePoints(base, group, () => d))
          } else show(dragPart(base, pick.sp, pick.i, part, q, m.alt))
        },
        up() {
          snap.end()
          if (moved) api.commitPreview()
          else api.preview(null)
        },
        cancel: () => (snap.end(), api.preview(null)),
      }
    },
    keyDown(e, api) {
      if (e.key === 'Delete' || e.key === 'Backspace') return removePicked(api)
      if (e.key === 'Escape') {
        e.preventDefault()
        o.switchTo(null)
        return true
      }
      return false
    },
  }
}

// ---------- shape builder ----------

let probe: CanvasRenderingContext2D | null = null
/** Is the point inside a piece? Uses the browser's own path test. */
function inside(paths: SubPath[], [x, y]: XY) {
  probe ??= document.createElement('canvas').getContext('2d')
  return !!probe?.isPointInPath(new Path2D(pathD(paths)), x, y)
}

export function shapeBuilderTool(o: { shapes(api: Api): PaintNode[]; onError(msg: string): void }): CanvasTool<VectorNode> {
  let cache: { key: string; stack: PaintNode[]; pieces: Piece[] } | null = null
  const piecesFor = (api: Api) => {
    const stack = o.shapes(api)
    const key = stack.map((n) => JSON.stringify(n)).join('|')
    if (cache?.key !== key) {
      try {
        cache = { key, stack, pieces: stack.length ? regions(stack.map(geomOf)) : [] }
      } catch (err) {
        o.onError((err as Error).message)
        cache = { key, stack, pieces: [] }
      }
    }
    return cache
  }
  const at = (c: ReturnType<typeof piecesFor>, w: XY) => {
    // Front-most first, so a small piece on top wins.
    for (let i = c.pieces.length - 1; i >= 0; i--) if (inside(c.pieces[i].paths, w)) return i
    return -1
  }
  const mark = (api: Api, c: ReturnType<typeof piecesFor>, hits: number[], remove: boolean) =>
    api.setDraft(hits.length ? hits.map((i) => ({ ...pathNode(api.activeLayerId, c.pieces[i].paths, { fillColor: remove ? '#fa5252' : '#4dabf7', opacity: 0.55, strokeColor: '#ffffff', strokeWidth: 1.5 / api.viewport.scale, strokeDash: true }), x: 0, y: 0, paths: c.pieces[i].paths })) : null)
  return {
    id: 'builder',
    label: 'Shape builder (M): drag across pieces to join them, hold Alt to remove them',
    icon: Combine,
    shortcut: 'M',
    keyId: 'vector.builder',
    cursor: 'crosshair',
    hover(e, api) {
      if (!e) return api.setDraft(null)
      const c = piecesFor(api)
      const i = at(c, [e.world.x, e.world.y])
      mark(api, c, i < 0 ? [] : [i], e.alt)
    },
    pointerDown(e, api) {
      if (e.button !== 0) return
      const c = piecesFor(api)
      const hits = new Set<number>()
      const add = (m: ToolPointerEvent) => {
        const i = at(c, [m.world.x, m.world.y])
        if (i >= 0) hits.add(i)
        mark(api, c, [...hits], m.alt)
      }
      add(e)
      return {
        move: add,
        up(m) {
          api.setDraft(null)
          if (!hits.size || !c.stack.length) return
          const layerId = c.stack[c.stack.length - 1].layerId
          const lookFor = (p: Piece) => lookOf(c.stack[p.sources[p.sources.length - 1]] ?? c.stack[0])
          const kept = c.pieces.flatMap((p, i) => (hits.has(i) ? [] : [pathNode(layerId, p.paths, { ...lookFor(p), name: 'Piece' })]))
          const made: PathNode[] = []
          if (!m.alt) {
            const picked = [...hits].map((i) => c.pieces[i])
            try {
              const joined = picked.length > 1 ? combine('unite', picked.map((p) => ({ d: pathD(p.paths) })))[0] : picked[0]
              if (joined) made.push(pathNode(layerId, joined.paths, { ...lookFor(picked[0]), name: 'Joined piece' }))
            } catch (err) {
              return o.onError((err as Error).message)
            }
          }
          const at0 = api.scene.nodes.findIndex((n) => n.id === c.stack[0].id)
          api.update((s) => {
            const rest = deleteNodes(s, c.stack.map((n) => n.id))
            const nodes = [...rest.nodes]
            nodes.splice(Math.min(at0, nodes.length), 0, ...kept, ...made)
            return { ...rest, nodes }
          })
          api.select(made.map((n) => n.id))
          cache = null
        },
        cancel: () => api.setDraft(null),
      }
    },
    deactivate(api) {
      api.setDraft(null)
      cache = null
    },
  }
}

// ---------- gradient ----------

/**
 * Gradient (G): drag across a shape to set where its colours run (round gradients: from the centre out).
 * Works on the shape under the pointer, else the selected one; a shape without a gradient gets one.
 */
export function gradientTool(o: { pick(api: Api, id: Id | null | undefined): PaintNode | null; snapper: Snapper }): CanvasTool<VectorNode> {
  return {
    id: 'gradient',
    label: 'Gradient (G): drag across a shape to set where its colours run',
    icon: Blend,
    shortcut: 'G',
    keyId: 'vector.gradient',
    cursor: 'crosshair',
    pointerDown(e, api) {
      if (e.button !== 0) return
      const n = o.pick(api, e.targetId)
      if (!n) return
      const inv = invertMatrix(nodeMatrix(n))
      const snap = o.snapper(api, [])
      const start = snap.point([e.world.x, e.world.y], { mod: e.mod })
      const rel = (p: XY): [number, number] => {
        const q = applyMatrix(inv, p)
        return [q[0] / Math.max(1e-6, n.width), q[1] / Math.max(1e-6, n.height)]
      }
      const a = rel(start)
      const set = (m: ToolPointerEvent) => {
        const b = rel(snap.point([m.world.x, m.world.y], { from: start, shift: m.shift, mod: m.mod }))
        const line: [number, number, number, number] = [a[0], a[1], b[0], b[1]]
        api.preview((s) =>
          ({ ...s, nodes: s.nodes.map((x) => (x.id === n.id && isPaint(x) ? ({ ...x, gradLine: line, fill2Color: x.fill2Color ?? (x.fillColor && x.fillColor !== 'transparent' ? '#1c7ed6' : undefined), fillColor: x.fillColor && x.fillColor !== 'transparent' ? x.fillColor : '#4dabf7' } as VectorNode) : x)) }),
        )
      }
      let moved = false
      return {
        move(m) {
          if (!moved && Math.hypot(m.screen.x - e.screen.x, m.screen.y - e.screen.y) < 4) return
          moved = true
          set(m)
        },
        up() {
          snap.end()
          if (moved) api.commitPreview()
          else api.preview(null)
        },
        cancel: () => (api.preview(null), snap.end()),
      }
    },
  }
}
