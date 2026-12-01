import { newId } from '@/core/model'
import { createScene, renderOrder, type NodeBase, type Scene, type TextNode } from '@/shared/canvas'
import { nodeMatrix, pathD, type SubPath } from './paths'
import type { Board, Slice } from './boards'
import type { Repeat, Repeating } from './repeat'
import { SHAPE_DEFAULTS, shapePath, type ShapeGeometry, type ShapeKind } from './shapes'
import { strokeParts, strokeStyle, type StrokeLook } from './stroke'

/** How a shape or path is painted. Every field is optional, so older drawings keep their look. */
export interface Look extends StrokeLook {
  fillColor?: string
  /** Second colour of a gradient; none = one colour. */
  fill2Color?: string
  /** Gradient direction in degrees: 0 = top to bottom, 90 = right to left… */
  gradAngle?: number
  /** Round gradient: first colour in the middle. */
  gradRadial?: boolean
  /** Colours between the first and the second one. */
  gradMid?: GradStop[]
  /** Where the gradient runs, dragged on the drawing: start x, y and end x, y as parts (0..1) of the shape's box. Round: centre to edge. */
  gradLine?: [number, number, number, number]
  opacity?: number
  shadow?: boolean
  /** Glow instead of a drop shadow (no offset, all around). */
  glow?: boolean
  shadowColor?: string
  /** Shadow or glow size, % of the normal size. */
  shadowSize?: number
}

/** A middle colour of a gradient; `at` is 0..1 along it. */
export interface GradStop {
  id: string
  at: number
  color: string
}

/** Every gradient colour in order as [offset, colour] pairs (first colour, middle ones, second colour). */
export function gradStops(look: Look): [number, string][] {
  const mid = [...(look.gradMid ?? [])].sort((a, b) => a.at - b.at).map((m) => [Math.min(1, Math.max(0, m.at)), m.color] as [number, string])
  return [[0, look.fillColor ?? 'transparent'], ...mid, [1, look.fill2Color ?? 'transparent']]
}

/** Shared by every node: items with the same group move and get selected together. */
interface Grouped extends Repeating {
  groupId?: string
  /** Put inside: only the part inside this shape shows. */
  clipId?: string
  /** This shape is a frame others were put inside: it is not drawn itself. */
  mask?: boolean
}

/** A live shape: kind + sliders + look. Resizing changes width/height, so outlines stay sharp. */
export interface ShapeNode extends NodeBase, ShapeGeometry, Look, Grouped {
  kind: 'vshape'
}

/** Points you can edit: from the pen, the pencil, "Edit points", combining shapes or an SVG file. */
export interface PathNode extends NodeBase, Look, Grouped {
  kind: 'vpath'
  /** In the node's own space, inside (0, 0)–(width, height). */
  paths: SubPath[]
  width: number
  height: number
  /** Overlapping parts make holes. */
  evenOdd?: boolean
  /** The shapes this came from by combining, so "Take apart" can bring them back. */
  from?: VectorNode[]
}

export interface VTextNode extends TextNode, Grouped {
  fontFamily?: string
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
}

/** A symbol placed in the drawing: the symbol's items drawn into this box. Edit the symbol once, every copy changes. */
export interface SymbolNode extends NodeBase, Grouped {
  kind: 'vsymbol'
  symbolId: string
  width: number
  height: number
}

/** A reusable piece (gem, frame, badge) shared by every Vector drawing in the project. */
export interface VSymbol {
  id: string
  name: string
  width: number
  height: number
  /** In the symbol's own box, (0, 0)–(width, height). */
  nodes: VectorNode[]
}

/** The project's symbols, one document for all Vector drawings. */
export interface SymbolLib {
  symbols: VSymbol[]
}

export const SYMBOLS_DOC = 'symbols'
export const createSymbolLib = (): SymbolLib => ({ symbols: [] })

export type VectorNode = ShapeNode | PathNode | VTextNode | SymbolNode
export type PaintNode = ShapeNode | PathNode

export const isPaint = (n: VectorNode | undefined): n is PaintNode => n?.kind === 'vshape' || n?.kind === 'vpath'

/** SVG path data of a shape or path in its own space. */
export const nodeD = (n: PaintNode) => (n.kind === 'vshape' ? shapePath(n) : pathD(n.paths))

/** A shape for the shape maths, placed in the drawing. */
export const geomOf = (n: PaintNode) => ({ d: nodeD(n), m: nodeMatrix(n), evenodd: n.kind === 'vpath' && !!n.evenOdd })

/** Gradient line (or centre and radius) in the shape's own box. */
export function gradientGeometry(look: Look, w: number, h: number) {
  if (look.gradLine) {
    const [x1, y1, x2, y2] = look.gradLine
    const start = { x: x1 * w, y: y1 * h }
    const end = { x: x2 * w, y: y2 * h }
    return { start, end, centre: start, radius: Math.max(0.5, Math.hypot(end.x - start.x, end.y - start.y)) }
  }
  const a = ((look.gradAngle ?? 0) * Math.PI) / 180
  const dir = { x: -Math.sin(a), y: Math.cos(a) }
  const half = Math.abs(dir.x) * (w / 2) + Math.abs(dir.y) * (h / 2)
  const c = { x: w / 2, y: h / 2 }
  return { start: { x: c.x - dir.x * half, y: c.y - dir.y * half }, end: { x: c.x + dir.x * half, y: c.y + dir.y * half }, centre: c, radius: Math.max(w, h) / 2 }
}

/** Drop shadow / glow numbers shared by the canvas and the SVG file. */
export function shadowOf(n: Look & { width: number; height: number }) {
  const base = shadowOffset(n) * ((n.shadowSize ?? 100) / 100)
  return n.glow
    ? { dx: 0, dy: 0, blur: base * 1.6, color: n.shadowColor ?? '#ffd43b', opacity: 0.9 }
    : { dx: 0, dy: base, blur: base, color: n.shadowColor ?? '#000000', opacity: 0.35 }
}

export interface VectorDoc {
  /** What the user picked on the start screen; null until then. */
  presetId: string | null
  /** The drawing area at (0, 0). Exports show exactly this box. */
  artboard: { width: number; height: number; bgColor?: string }
  scene: Scene<VectorNode>
  /** Things stick to edges and centres while moving (default on). */
  snap?: boolean
  /** Whole-pixel positions; default on except for logos and app icons. */
  crisp?: boolean
  /** What things stick to (Snap menu); missing switches use SNAP_DEFAULTS. */
  snapTo?: Partial<Record<SnapKind, boolean>>
  /** Angle steps for lines, the pen and turning, in degrees (default 15). */
  angleStep?: number
  /** Grid size in drawing pixels (default: a sixteenth of the drawing). */
  gridSize?: number
  /** Guide lines dragged out of the rulers. */
  guides?: GuideLine[]
  /** Mirror while drawing: everything drawn gets live copies around the drawing's middle. */
  symmetry?: Omit<Repeat, 'cx' | 'cy'>
  /** More drawings in this file, the same size, to the right of the first one (icon sets, button states). */
  boards?: Board[]
  /** Stretch edges (9-slice) for panels and buttons. */
  slice?: Slice
}

export interface GuideLine {
  id: string
  /** 'x' = an up-and-down line at x = at; 'y' = a left-to-right line at y = at. */
  axis: 'x' | 'y'
  at: number
}

export type SnapKind = 'objects' | 'drawing' | 'points' | 'outlines' | 'guides' | 'angles' | 'gaps' | 'grid'

export const SNAP_DEFAULTS: Record<SnapKind, boolean> = { objects: true, drawing: true, points: true, outlines: false, guides: true, angles: true, gaps: true, grid: false }

export const gridSizeOf = (d: Pick<VectorDoc, 'gridSize' | 'artboard'>) => d.gridSize ?? Math.max(1, Math.round(Math.min(d.artboard.width, d.artboard.height) / 16))

export const createVectorDoc = (): VectorDoc => ({ presetId: null, artboard: { width: 512, height: 512 }, scene: createScene<VectorNode>() })

export const OUTLINE_DARK = '#1d1a2b'

export function makeShape(layerId: string, shapeId: ShapeKind, x: number, y: number, width: number, height: number, look: Partial<ShapeNode> = {}): ShapeNode {
  return { id: newId(), kind: 'vshape', layerId, shapeId, x, y, width, height, ...SHAPE_DEFAULTS[shapeId], fillColor: '#4dabf7', strokeWidth: 0, ...look }
}

/** Mixes a #rrggbb colour towards black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  const v = parseInt(hex.replace('#', '').slice(0, 6).padEnd(6, '0'), 16)
  const ch = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)
  return `#${((1 << 24) | (ch((v >> 16) & 255) << 16) | (ch((v >> 8) & 255) << 8) | ch(v & 255)).toString(16).slice(1)}`
}

/** One-click looks: they only set the look fields, so every part can still be changed afterwards. */
export const LOOKS: { id: string; label: string; hint: string; apply(n: Look, art: { width: number; height: number }): Partial<ShapeNode> }[] = [
  { id: 'flat', label: 'Flat', hint: 'One colour, no outline', apply: () => ({ strokeWidth: 0, fill2Color: undefined, shadow: false, glow: false }) },
  {
    id: 'game',
    label: 'Game icon',
    hint: 'Thick dark outline, soft shading and a shadow',
    apply: (n, art) => ({ strokeColor: OUTLINE_DARK, strokeWidth: Math.max(2, Math.round(Math.min(art.width, art.height) * 0.03)), fill2Color: shade(n.fillColor ?? '#4dabf7', -0.35), shadow: true }),
  },
  {
    id: 'glossy',
    label: 'Glossy',
    hint: 'Light top, darker bottom, thin outline',
    apply: (n, art) => ({ fillColor: shade(n.fillColor ?? '#4dabf7', 0.25), fill2Color: shade(n.fillColor ?? '#4dabf7', -0.25), strokeColor: shade(n.fillColor ?? '#4dabf7', -0.5), strokeWidth: Math.max(1, Math.round(Math.min(art.width, art.height) * 0.012)), gradAngle: 0, gradRadial: false, shadow: false }),
  },
  {
    id: 'glow',
    label: 'Glow',
    hint: 'Soft light all around, for magic and rare items',
    apply: (n) => ({ shadow: true, glow: true, shadowColor: n.fillColor && n.fillColor !== 'transparent' ? shade(n.fillColor, 0.4) : '#ffd43b', shadowSize: 150 }),
  },
  {
    id: 'outline',
    label: 'Outline only',
    hint: 'No fill, just the line',
    apply: (n, art) => ({ strokeColor: n.fillColor && n.fillColor !== 'transparent' ? n.fillColor : (n.strokeColor ?? OUTLINE_DARK), fillColor: 'transparent', fill2Color: undefined, strokeWidth: Math.max(2, Math.round(Math.min(art.width, art.height) * 0.03)), shadow: false }),
  },
]

/** Shadow size follows the shape, so it looks the same on a 128 px icon and a 1024 px logo. */
export const shadowOffset = (n: { width: number; height: number }) => Math.max(1.5, Math.min(n.width, n.height) * 0.05)

export const TEXT_FONT = "'Lexend Deca', sans-serif"

/** CSS font of a text item (Lexend Deca unless one was picked). */
export const textFont = (n: VTextNode) => (n.fontFamily ? `'${n.fontFamily.replace(/'/g, '')}', sans-serif` : TEXT_FONT)

// ---------- start screen ----------

export interface Preset {
  id: string
  label: string
  hint: string
  width: number
  height: number
}

export const PRESETS: Preset[] = [
  { id: 'inventory', label: 'Inventory icon', hint: 'Items for bags, shops and loot', width: 128, height: 128 },
  { id: 'skill', label: 'Skill icon', hint: 'Abilities, spells and talents', width: 128, height: 128 },
  { id: 'app', label: 'App / game icon', hint: 'The icon people click to start your game', width: 512, height: 512 },
  { id: 'logo', label: 'Logo', hint: 'Your studio or game name with a mark', width: 1024, height: 512 },
  { id: 'button', label: 'Button', hint: 'Menu buttons like Play and Options', width: 256, height: 80 },
  { id: 'bar', label: 'Health bar', hint: 'Health, mana or progress', width: 400, height: 64 },
  { id: 'panel', label: 'Panel / window', hint: 'Menus, dialogue boxes and pop-ups', width: 400, height: 300 },
  { id: 'badge', label: 'Badge / medal', hint: 'Achievements, ranks and rewards', width: 256, height: 256 },
  { id: 'empty', label: 'Empty', hint: 'Any size; change it under Drawing size', width: 512, height: 512 },
]

export function startFrom(p: Preset, d: VectorDoc): VectorDoc {
  return { ...d, presetId: p.id, artboard: { width: p.width, height: p.height } }
}

// ---------- SVG ----------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const num = (v: number) => String(Math.round(v * 100) / 100)

function transformOf(nd: NodeBase) {
  const t = [`translate(${num(nd.x)} ${num(nd.y)})`]
  if (nd.rotation) t.push(`rotate(${num(nd.rotation)})`)
  if ((nd.scaleX ?? 1) !== 1 || (nd.scaleY ?? 1) !== 1) t.push(`scale(${num(nd.scaleX ?? 1)} ${num(nd.scaleY ?? 1)})`)
  return t.join(' ')
}

/** The artboard as a standalone SVG file. Hidden layers and items are left out. */
/** The drawing as SVG; `at` picks another drawing of the file (its top-left corner). */
export function toSvg(d: Pick<VectorDoc, 'artboard' | 'scene'>, symbols?: SymbolLib, at = { x: 0, y: 0 }): string {
  const { width: w, height: h, bgColor } = d.artboard
  const defs: string[] = []
  const body: string[] = []
  if (bgColor) body.push(`<rect${at.x || at.y ? ` x="${num(at.x)}" y="${num(at.y)}"` : ''} width="${num(w)}" height="${num(h)}" fill="${esc(bgColor)}"/>`)
  const byId = new Map(d.scene.nodes.map((n) => [n.id, n]))
  for (const { layer, nodes } of renderOrder(d.scene)) {
    if (layer.hidden) continue
    for (const nd of nodes) {
      if (nd.hidden) continue
      body.push(clipped(nd, nodeSvg(nd, transformOf(nd), defs, symbols, 0), defs, byId))
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}" height="${num(h)}" viewBox="${num(at.x)} ${num(at.y)} ${num(w)} ${num(h)}">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${body.join('')}</svg>`
}

/** The frame a node was put inside, if it is still there and can be a frame. */
export function clipOf(nd: VectorNode, find: (id: string) => VectorNode | undefined): PaintNode | undefined {
  const m = nd.clipId ? find(nd.clipId) : undefined
  return m && isPaint(m) ? m : undefined
}

/** Wraps an item's SVG in its frame's outline (frames themselves are not drawn). */
function clipped(nd: VectorNode, svg: string, defs: string[], byId: Map<string, VectorNode>): string {
  if (nd.mask) return ''
  const m = clipOf(nd, (id) => byId.get(id))
  if (!m || !svg) return svg
  const id = `c${defs.length}`
  defs.push(`<clipPath id="${id}"><path d="${nodeD(m)}" transform="${transformOf(m)}"${m.kind === 'vpath' && m.evenOdd ? ' clip-rule="evenodd"' : ''}/></clipPath>`)
  return `<g clip-path="url(#${id})">${svg}</g>`
}

function nodeSvg(nd: VectorNode, tr: string, defs: string[], symbols: SymbolLib | undefined, depth: number): string {
  if (nd.kind === 'vsymbol') {
    const sym = symbols?.symbols.find((x) => x.id === nd.symbolId)
    if (!sym || depth > 3) return ''
    const inside = new Map(sym.nodes.map((n) => [n.id, n]))
    const inner = sym.nodes.filter((p) => !p.hidden).map((p) => clipped(p, nodeSvg(p, transformOf(p), defs, symbols, depth + 1), defs, inside))
    return `<g transform="${tr} scale(${num(nd.width / (sym.width || 1))} ${num(nd.height / (sym.height || 1))})">${inner.join('')}</g>`
  }
  if (nd.kind === 'text') {
    const anchor = nd.align === 'center' ? 'middle' : nd.align === 'right' ? 'end' : 'start'
    const x = nd.align === 'center' ? nd.width / 2 : nd.align === 'right' ? nd.width : 0
    const lines = nd.text.split('\n')
    const tspans = lines.map((line, i) => `<tspan x="${num(x)}" y="${num(nd.fontSize * (0.92 + i * 1.2))}">${esc(line)}</tspan>`).join('')
    const style = `${nd.bold ? ' font-weight="bold"' : ''}${nd.italic ? ' font-style="italic"' : ''}${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}`
    return `<text transform="${tr}" font-family="${esc(textFont(nd))}" font-size="${num(nd.fontSize)}"${style} fill="${esc(nd.textColor ?? '#000000')}">${tspans}</text>`
  }
  return paintSvg(nd, tr, defs)
}

/** One shape or path as SVG: fill, outline (inside/outside, dashes, thinner towards) and line ends, in one group. */
function paintSvg(nd: ShapeNode | PathNode, tr: string, defs: string[]): string {
  const d = nodeD(nd)
  const rule = nd.kind === 'vpath' && nd.evenOdd ? ' fill-rule="evenodd"' : ''
  const g: string[] = [`transform="${tr}"`]
  if (nd.opacity !== undefined && nd.opacity < 1) g.push(`opacity="${num(nd.opacity)}"`)
  if (nd.shadow) {
    const id = `s${defs.length}`
    const sh = shadowOf(nd)
    defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="${num(sh.dx)}" dy="${num(sh.dy)}" stdDeviation="${num(sh.blur / 2)}" flood-color="${esc(sh.color)}" flood-opacity="${sh.opacity}"/></filter>`)
    g.push(`filter="url(#${id})"`)
  }
  const out: string[] = []
  const fill = nd.fillColor ?? 'none'
  const filled = fill !== 'transparent' && fill !== 'none'
  if (filled) {
    let paint = esc(fill)
    if (nd.fill2Color) {
      const id = `g${defs.length}`
      const gg = gradientGeometry(nd, nd.width, nd.height)
      const stops = gradStops(nd)
        .map(([at, c]) => (c === 'transparent' ? `<stop offset="${num(at)}" stop-color="#000" stop-opacity="0"/>` : `<stop offset="${num(at)}" stop-color="${esc(c)}"/>`))
        .join('')
      defs.push(
        nd.gradRadial
          ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${num(gg.centre.x)}" cy="${num(gg.centre.y)}" r="${num(gg.radius)}">${stops}</radialGradient>`
          : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num(gg.start.x)}" y1="${num(gg.start.y)}" x2="${num(gg.end.x)}" y2="${num(gg.end.y)}">${stops}</linearGradient>`,
      )
      paint = `url(#${id})`
    }
    out.push(`<path d="${d}"${rule} fill="${paint}"/>`)
  }
  const st = strokeStyle(nd)
  if (st.width && nd.strokeColor) {
    const col = esc(nd.strokeColor)
    const parts = strokeParts(nd, () => d)
    const lineAttrs = (w: number) =>
      `fill="none" stroke="${col}" stroke-width="${num(w)}" stroke-linejoin="${st.canvasJoin}" stroke-linecap="${st.canvasCap}"${st.pattern ? ` stroke-dasharray="${st.pattern.map(num).join(' ')}"` : ''}`
    const closedShape = nd.kind === 'vshape' || nd.paths.every((p) => p.closed)
    if (parts.lineD) {
      if (st.align !== 'middle' && closedShape) {
        const id = `c${defs.length}`
        // Inside: twice as wide, cut to the shape. Outside: twice as wide, with the shape itself masked away.
        if (st.align === 'inside') defs.push(`<clipPath id="${id}"><path d="${d}"${rule.replace('fill-rule', 'clip-rule')}/></clipPath>`)
        else defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000"><rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff"/><path d="${d}"${rule} fill="#000"/></mask>`)
        out.push(`<path d="${parts.lineD}" ${lineAttrs(st.width * 2)} ${st.align === 'inside' ? 'clip-path' : 'mask'}="url(#${id})"/>`)
      } else out.push(`<path d="${parts.lineD}" ${lineAttrs(st.width)}/>`)
    }
    if (parts.taperD) out.push(`<path d="${parts.taperD}" fill="${col}"/>`)
    for (const e of parts.ends) out.push(e.filled ? `<path d="${e.d}" fill="${col}"/>` : `<path d="${e.d}" fill="none" stroke="${col}" stroke-width="${num(e.line ?? st.width)}" stroke-linejoin="round" stroke-linecap="round"/>`)
  }
  return `<g ${g.join(' ')}>${out.join('')}</g>`
}
