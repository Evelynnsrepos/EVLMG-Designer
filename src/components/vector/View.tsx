import { zipSync } from 'fflate'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowLeftRight,
  Blend,
  Brush,
  ChevronDown,
  ChevronUp,
  Combine,
  Component,
  Copy,
  Download,
  FileUp,
  FlipHorizontal2,
  FlipVertical2,
  Frame,
  Grid2x2,
  Grid3x3,
  Group as GroupIcon,
  Hand,
  Keyboard,
  Layers as LayersIcon,
  LayoutGrid,
  LocateFixed,
  Magnet,
  MoreHorizontal,
  MousePointer2,
  PanelRightClose,
  Pencil,
  PanelRightOpen,
  PenTool,
  PictureInPicture2,
  Plus,
  Pipette,
  Redo2,
  Ruler as RulerIcon,
  Scissors,
  SquareDashed,
  Shapes,
  Slash,
  Spline,
  Sun,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlink,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { safeFileName, saveBinaryFile, saveTextFile } from '@/core/export'
import { newId } from '@/core/model'
import { readDocument } from '@/core/project'
import type { PanelProps } from '@/core/registry'
import { isShortcut, keysOf } from '@/core/shortcuts'
import { useDocument, useProjectStore } from '@/core/state'
import {
  addNodes,
  CanvasEditor,
  createScene,
  deleteNodes,
  fitRect,
  handTool,
  rectFromPoints,
  resolveActiveLayer,
  textTool,
  updateNodes,
  useCanvasState,
  type CanvasApi,
  type CanvasTool,
  type Rect,
  type Scene,
} from '@/shared/canvas'
import { LayersPanel } from '@/shared/moodboard/LayersPanel'
import type { MoodNode } from '@/shared/moodboard/model'
import '@/shared/moodboard/moodboard.css'
import { confirmDialog, promptDialog } from '@/shared/dialogs'
import { keyHint } from '@/shared/hotkeyHints'
import { useHotwheel, type HotAction } from '@/shared/hotwheel'
import { systemFonts } from '@/shared/fontList'
import { FloatingPanel, useSpot } from '@/shared/sketch/FloatingPanel'
import { Modal } from '@/shared/ui'
import { anchorsOf, fitCurve, geomReady, loadGeom, offset, outline, combine, type CombineMode } from './geom'
import {
  createSymbolLib,
  createVectorDoc,
  geomOf,
  gradientGeometry,
  gridSizeOf,
  isPaint,
  LOOKS,
  makeShape,
  OUTLINE_DARK,
  PRESETS,
  SNAP_DEFAULTS,
  SYMBOLS_DOC,
  startFrom,
  toSvg,
  type GuideLine,
  type Look,
  type PaintNode,
  type PathNode,
  type Preset,
  type ShapeNode,
  type SymbolLib,
  type SymbolNode,
  type VSymbol,
  type SnapKind,
  type VectorDoc,
  type VectorNode,
  type VTextNode,
} from './model'
import { applyMatrix, invertMatrix, mapPaths, nodeMatrix, pathD, removeAnchor, toggleSmooth, type SubPath, type XY } from './paths'
import { buildTargets, snapMove, snapPoint, snapResize, type Guide, type SnapPrefs, type SnapTargets } from './snap'
import { END_KINDS, endsOf, hasOpenLine, samplePath, strokeStyle, taperD, type DashKind, type EndKind, type LineCap, type LineJoin, type StrokeAlign, type Taper } from './stroke'
import { importSvg } from './svgImport'
import { decompose, mul, syncRepeats, withCopies, type Repeat, type RepeatKind } from './repeat'
import { combineNodes, expandGroups, eyedropperTool, gradientTool, lineTool, lookOf, pathNode, penTool, pencilTool, pointsTool, shapeBuilderTool, vectorSelectTool, withPaths, type PointPick, type Snapper } from './tools'
import { boardsOf, copyForState, godotStyleBox, MAIN_BOARD, nextBoardSpot, onBoard, STATE_NAMES, type Board, type Slice } from './boards'
import { alignPoints, cutAt, joinEnds, reversePaths, roundAll, roundCorner, smoothAll } from './pathEdit'
import { ColourButton, CombineIcon, EndIcon, GradientEditor, MenuButton, NumBox, Ruler, Seg, ShapeIcon, Slider } from './ui'
import { setSymbolLibrary, VECTOR_NODE_TYPES } from './nodeTypes'
import { SHAPE_DEFAULTS, SHAPE_LABEL, SHAPE_SLIDERS, SHAPES, shapePath, type ShapeKind } from './shapes'
import './vector.css'
import { atlasGrid, godotAtlasTexture } from '../card-designer/exportFormats'
import { canvasBytes } from '@/shared/print'
import { SendMenu } from '@/shell/editor/SendMenu'

const T = {
  start: 'What are you making?',
  startHint: 'Pick one to get the right size. You can change the size later.',
  look: 'Look',
  place: 'Place',
  layers: 'Layers',
  looks: 'One-click looks',
  fill: 'Colour',
  gradient: 'Fade to a second colour',
  outline: 'Outline',
  opacity: 'See-through',
  corner: 'Rounded corners',
  artboard: 'Drawing size',
  background: 'Background',
  preview: 'At game size',
  exportTitle: 'Save as',
  png: 'Save PNG',
  svg: 'Save SVG',
  godot: 'Godot: all icons',
  godotHint: 'Every Vector drawing in this project on one sprite sheet, at the smallest size you ticked, with a .tres file for each icon (put the folder in res://icons/).',
  nothing: 'Nothing selected: new shapes and lines get these settings.',
}

const PREVIEW_SIZES = [16, 32, 64, 128]
const EXPORT_SIZES = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
/** Screen pixels within which things snap. */
const SNAP_PX = 6

const SNAP_ROWS: { id: SnapKind | 'pixels'; label: string; hint: string }[] = [
  { id: 'objects', label: "Other things' edges and middles", hint: 'Line up with the shapes around it' },
  { id: 'drawing', label: "The drawing's edges and middle", hint: 'Centre on the drawing, or touch its edges' },
  { id: 'points', label: 'Points and corners', hint: 'Line ends and points stick to other points and corners' },
  { id: 'outlines', label: 'Outlines', hint: 'Points can sit anywhere on another outline' },
  { id: 'guides', label: 'Guides', hint: 'The lines you drag out of the rulers' },
  { id: 'angles', label: 'Angles', hint: 'Lines, the pen and turning stick to angle steps (Shift always does)' },
  { id: 'gaps', label: 'Same gaps', hint: 'Shows when the gaps on both sides are equal' },
  { id: 'grid', label: 'Grid', hint: 'Positions stick to the grid' },
  { id: 'pixels', label: 'Whole pixels (crisp)', hint: 'Keeps positions and sizes on whole pixels, so small icons stay sharp' },
]

const COMBINE: { mode: CombineMode; label: string; pro: string; hint: string }[] = [
  { mode: 'unite', label: 'Join', pro: 'Union', hint: 'Melt the shapes into one' },
  { mode: 'minus_front', label: 'Cut out', pro: 'Subtract', hint: 'The front shapes cut holes in the back one' },
  { mode: 'intersect', label: 'Keep overlap', pro: 'Intersect', hint: 'Keep only where all of them overlap' },
  { mode: 'exclude', label: 'Remove overlap', pro: 'Exclude', hint: 'Keep everything except where they overlap' },
  { mode: 'divide', label: 'Split into pieces', pro: 'Divide', hint: 'Every overlap becomes its own piece' },
]

type Tab = 'look' | 'place' | 'layers'

const REPEAT_KINDS: { id: RepeatKind; label: string; title: string }[] = [
  { id: 'mirror-x', label: 'Left and right', title: 'A mirrored copy on the other side of the middle line' },
  { id: 'mirror-y', label: 'Top and bottom', title: 'A mirrored copy below or above the middle line' },
  { id: 'mirror-4', label: 'Four ways', title: 'Mirrored left and right and top and bottom' },
  { id: 'around', label: 'Around the middle', title: 'Copies turned around a centre, like sun rays or petals (radial)' },
  { id: 'grid', label: 'In a grid', title: 'Copies in rows and columns' },
]

/** Dashed lines that show where symmetry mirrors or turns things. */
function SymmetryLines({ r, cx, cy, scale }: { r: Pick<Repeat, 'kind' | 'count' | 'mirror'>; cx: number; cy: number; scale: number }) {
  if (r.kind === 'grid') return null
  const far = 1e5
  const angles = r.kind === 'mirror-x' ? [90] : r.kind === 'mirror-y' ? [0] : r.kind === 'mirror-4' ? [0, 90] : []
  const n = Math.max(2, Math.round(r.count ?? 6))
  const rays = r.kind === 'around' ? Array.from({ length: n }, (_, k) => -90 + (360 * k) / n + (r.mirror ? 180 / n : 0)) : []
  const w = 1.2 / scale
  const dash = `${6 / scale} ${4 / scale}`
  return (
    <svg className="vec-overlay" aria-hidden>
      {angles.map((a) => {
        const [dx, dy] = [Math.cos((a * Math.PI) / 180) * far, Math.sin((a * Math.PI) / 180) * far]
        return <line key={a} x1={cx - dx} y1={cy - dy} x2={cx + dx} y2={cy + dy} stroke="#7950f2" strokeWidth={w} strokeDasharray={dash} />
      })}
      {rays.map((a) => (
        <line key={a} x1={cx} y1={cy} x2={cx + Math.cos((a * Math.PI) / 180) * far} y2={cy + Math.sin((a * Math.PI) / 180) * far} stroke="#7950f2" strokeWidth={w} strokeDasharray={dash} />
      ))}
      <circle cx={cx} cy={cy} r={4 / scale} fill="#7950f2" />
    </svg>
  )
}

/** Per-person view choices (which tab, panels, rulers): kept in this browser, never in the file. */
function remembered<V>(key: string, fallback: V): V {
  try {
    const v = localStorage.getItem(`vector.${key}`)
    return v === null ? fallback : (JSON.parse(v) as V)
  } catch {
    return fallback
  }
}
function useRemembered<V>(key: string, fallback: V): [V, (v: V) => void] {
  const [v, setV] = useState<V>(() => remembered(key, fallback))
  const set = useCallback(
    (next: V) => {
      setV(next)
      try {
        localStorage.setItem(`vector.${key}`, JSON.stringify(next))
      } catch {
        // Only a convenience.
      }
    },
    [key],
  )
  return [v, set]
}

function dataUrlBytes(url: string) {
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
}

/** A Vector drawing as a canvas with its longest side `size` px, drawn from its SVG. shortcut: text uses a fallback font (an SVG picture can't load app fonts), render on the canvas if icons with text look off. */
async function svgCanvas(d: Pick<VectorDoc, 'artboard' | 'scene'>, size: number, symbols?: SymbolLib, at?: { x: number; y: number }) {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg(d, symbols, at))}`
  await img.decode()
  const k = size / Math.max(d.artboard.width, d.artboard.height)
  const c = document.createElement('canvas')
  c.width = Math.round(d.artboard.width * k)
  c.height = Math.round(d.artboard.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c
}

/** The drawing stretched wide and tall with its stretch edges, to check the corners stay as they are. */
function StretchPreview({ picture, slice, w, h }: { picture: string | null | undefined; slice: Slice; w: number; h: number }) {
  if (!picture) return null
  const k = Math.min(1, 64 / Math.max(w, h)) * 1.5
  const edge = `${slice.top}px ${slice.right}px ${slice.bottom}px ${slice.left}px`
  const style = (sw: number, sh: number): React.CSSProperties => ({ width: w * k * sw, height: h * k * sh, borderStyle: 'solid', borderWidth: `${slice.top * k}px ${slice.right * k}px ${slice.bottom * k}px ${slice.left * k}px`, borderImage: `url(${picture}) ${edge.replaceAll('px', '')} fill stretch`, boxSizing: 'border-box' })
  return (
    <div className="vec-stretch" aria-label="Stretched preview">
      <div style={style(1, 1)} />
      <div style={style(3, 1)} />
      <div style={style(1.6, 2)} />
    </div>
  )
}

function StartScreen({ onPick }: { onPick(p: Preset): void }) {
  return (
    <div className="vec-start">
      <h2>{T.start}</h2>
      <p className="vec-muted">{T.startHint}</p>
      <div className="vec-start-grid">
        {PRESETS.map((p) => (
          <button key={p.id} className="vec-start-pick" onClick={() => onPick(p)}>
            <span className="vec-start-thumb">
              {/* The drawing's shape, so the size is easy to picture. */}
              <span className="vec-start-size" style={{ width: p.width * Math.min(150 / p.width, 90 / p.height), height: p.height * Math.min(150 / p.width, 90 / p.height) }} />
            </span>
            <strong>{p.label}</strong>
            <span className="vec-muted">{p.hint}</span>
            <span className="vec-muted vec-small">
              {p.width} × {p.height} px
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** A top-bar button (icon, plain name on hover, key in the corner in hotkey hint mode). */
function ToolBtn({ icon, label, onClick, active, disabled, keyId, combo }: { icon: ReactNode; label: string; onClick(): void; active?: boolean; disabled?: boolean; keyId?: string; combo?: string }) {
  const key = combo ?? (keyId ? keysOf(keyId)[0] : undefined)
  return (
    <button className={`vec-tool${active ? ' is-active' : ''}`} title={key ? `${label} (${key.toUpperCase()})` : label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick} {...keyHint(key)}>
      {icon}
    </button>
  )
}

/** Point handles of the path being edited, drawn above the canvas in drawing space. */
function PointsOverlay({ node, picks, scale }: { node: PathNode; picks: PointPick[]; scale: number }) {
  const picked = picks[picks.length - 1]
  const m = nodeMatrix(node)
  const s = 1 / scale
  const out: React.ReactNode[] = []
  node.paths.forEach((sp, k) =>
    sp.anchors.forEach((a, i) => {
      const p = applyMatrix(m, a.p)
      const on = picks.some((q) => q.sp === k && q.i === i)
      if (picked?.sp === k && picked.i === i)
        for (const h of [a.in, a.out]) {
          if (!h || (h[0] === a.p[0] && h[1] === a.p[1])) continue
          const q = applyMatrix(m, h)
          out.push(<line key={`l${k}-${i}-${q}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="var(--accent)" strokeWidth={s} />, <circle key={`h${k}-${i}-${q}`} cx={q[0]} cy={q[1]} r={4 * s} fill="var(--bg-elevated)" stroke="var(--accent)" strokeWidth={1.5 * s} />)
        }
      out.push(<rect key={`a${k}-${i}`} x={p[0] - 4.5 * s} y={p[1] - 4.5 * s} width={9 * s} height={9 * s} rx={a.kind === 'Smooth' ? 4.5 * s : 1 * s} fill={on ? 'var(--accent)' : 'var(--bg-elevated)'} stroke="var(--accent)" strokeWidth={1.5 * s} />)
    }),
  )
  return (
    <svg className="vec-overlay" aria-hidden>
      <path d={pathD(node.paths)} transform={`matrix(${m.join(' ')})`} fill="none" stroke="var(--accent)" strokeWidth={1.2 / (scale * Math.abs(node.scaleX ?? 1))} />
      {out}
    </svg>
  )
}

/** Live mirror and repeat copies follow their shapes after every change. */
function synced(x: VectorDoc): VectorDoc {
  const scene = syncRepeats(x.scene)
  return scene === x.scene ? x : { ...x, scene }
}

/** Tools that draw something new; with symmetry on, their preview shows the copies too. */
const DRAWING_TOOLS = new Set(['shape', 'line', 'pen', 'pencil'])

/** Copied items, shared by every Vector drawing in this window. */
let clipboard: VectorNode[] = []

/** Outline sample points of a shape for "snap to outlines" (browser path maths, only when that switch is on). */
let probePath: SVGPathElement | null = null
function outlineSamples(n: PaintNode): XY[] {
  const m = nodeMatrix(n)
  if (n.kind === 'vpath') return n.paths.flatMap((s) => samplePath(s, 8)).map((p) => applyMatrix(m, p))
  probePath ??= document.createElementNS('http://www.w3.org/2000/svg', 'path')
  probePath.setAttribute('d', shapePath(n))
  const len = probePath.getTotalLength?.() ?? 0
  const out: XY[] = []
  for (let i = 0; len && i < 96; i++) {
    const q = probePath.getPointAtLength((len * i) / 96)
    out.push(applyMatrix(m, [q.x, q.y]))
  }
  return out
}

export default function View({ documentId, active }: PanelProps) {
  const doc = useDocument<VectorDoc>('vector', documentId!, createVectorDoc)
  const lib = useDocument<SymbolLib>('vector', SYMBOLS_DOC, createSymbolLib)
  const symbols = lib.data?.symbols
  const [symEdit, setSymEdit] = useState<{ inst: SymbolNode; before: Set<string> } | null>(null)
  const title = useProjectStore((s) => s.meta?.documents.find((x) => x.id === documentId)?.title ?? 'Vector')
  const canvas = useCanvasState()
  const apiRef = useRef<CanvasApi<VectorNode> | null>(null)
  const [kind, setKind] = useState<ShapeKind>('rect')
  const [newLook, setNewLook] = useState<Look>({ fillColor: '#4dabf7', strokeColor: OUTLINE_DARK, strokeWidth: 0 })
  const [previews, setPreviews] = useState<string[]>([])
  const [sizes, setSizes] = useState<number[]>([64, 128])
  const [msg, setMsg] = useState<string | null>(null)
  const [snapUi, setSnapUi] = useState<{ guides: Guide[]; label?: string; at?: XY } | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [picks, setPicks] = useState<PointPick[]>([])
  const picked = picks[picks.length - 1] ?? null
  const setPicked = (p: PointPick | null) => setPicks(p ? [p] : [])
  const [roundBy, setRoundBy] = useState(8)
  const [grow, setGrow] = useState(4)
  const [smooth, setSmooth] = useState(50)
  const [copiedLook, setCopiedLook] = useState<Look | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'drawing' | 'export' | null>(null)
  const [pull, setPull] = useState<{ id: string | null; axis: 'x' | 'y'; at: number; out: boolean } | null>(null)
  const [tab, setTab] = useRemembered<Tab>('tab', 'look')
  const [sideOpen, setSideOpen] = useRemembered('side', true)
  const [layersFloat, setLayersFloat] = useRemembered('layersFloat', false)
  const [layersShown, setLayersShown] = useRemembered('layersShown', true)
  const [rulers, setRulers] = useRemembered('rulers', true)
  const [gridShown, setGridShown] = useRemembered('grid', false)
  const [guidesShown, setGuidesShown] = useRemembered('guides', true)
  const [previewOpen, setPreviewOpen] = useRemembered('preview', true)
  const [symKind, setSymKind] = useRemembered<RepeatKind>('symKind', 'mirror-x')
  const [layersSpot, setLayersSpot] = useSpot('vector.layersSpot', () => ({ x: Math.max(8, window.innerWidth - 330), y: 120 }))
  const lastTweak = useRef(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const thumbs = useRef(new WeakMap<object, string>())
  const layerThumbs = useRef(new WeakMap<object, Map<string, string>>())

  useEffect(() => void loadGeom().catch(() => setMsg('The shape maths could not start, so combining shapes is off.')), [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(t)
  }, [msg])

  const d = doc.data
  const artW = d?.artboard.width ?? 512
  const artH = d?.artboard.height ?? 512
  // Tools read the latest document and choices through refs, so they don't need rebuilding on every change.
  const live = useRef({ d, newLook, editId, picks, smooth, selection: canvas.selection, kind })
  live.current = { d, newLook, editId, picks, smooth, selection: canvas.selection, kind }

  const snapOn = d?.snap !== false
  const crisp = d?.crisp ?? (d?.presetId !== 'logo' && d?.presetId !== 'app')
  const snapTo = { ...SNAP_DEFAULTS, ...d?.snapTo }
  const prefs: SnapPrefs = { on: snapOn, ...snapTo, pixels: crisp, angleStep: d?.angleStep ?? 15, gridSize: d ? gridSizeOf(d) : 16 }
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const crispRef = useRef(crisp)
  crispRef.current = crisp

  /** Changes the document; quick slider moves merge into the last undo step. */
  const update = (fn: (x: VectorDoc) => VectorDoc) => doc.update((x) => synced(fn(x)))
  const tweak = (fn: (x: VectorDoc) => VectorDoc) => {
    // oxlint-disable-next-line react/purity -- runs on input events, not while rendering
    const now = Date.now()
    doc.update((x) => synced(fn(x)), { undoable: now - lastTweak.current > 800 })
    lastTweak.current = now
  }

  /** Snap targets for one drag: built once, so moving the pointer stays fast with many shapes. */
  const targetsFor = (api: CanvasApi<VectorNode>, exclude: string[]): SnapTargets | null => {
    const cur = live.current.d
    if (!cur) return null
    const p = prefsRef.current
    const ex = new Set(expandGroups(cur.scene, exclude))
    const hiddenLayers = new Set(cur.scene.layers.filter((l) => l.hidden).map((l) => l.id))
    const others = cur.scene.nodes
      .filter((n) => !ex.has(n.id) && !n.hidden && !hiddenLayers.has(n.layerId))
      .map((n) => {
        const box = api.getWorldBounds(n.id)
        if (!box) return null
        const m = nodeMatrix(n)
        return {
          box,
          points: p.points && n.kind === 'vpath' ? n.paths.flatMap((s) => s.anchors.map((a) => applyMatrix(m, a.p))) : undefined,
          outline: p.outlines && isPaint(n) ? outlineSamples(n) : undefined,
        }
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
    return buildTargets({ prefs: p, artboard: cur.artboard, others, guides: cur.guides ?? [], tol: SNAP_PX / api.viewport.scale })
  }

  const snapper: Snapper = (api, exclude) => {
    const t = targetsFor(api, exclude)
    const tol = SNAP_PX / api.viewport.scale
    return {
      point(p, o) {
        if (!t || o?.mod) return setSnapUi(null), p
        const r = snapPoint(t, p, tol, o)
        setSnapUi(r.guides.length || r.label ? { guides: r.guides, label: r.label, at: r.p } : null)
        return r.p
      },
      move(box, dx, dy, mod) {
        if (!t || mod) return setSnapUi(null), { dx, dy }
        const r = snapMove(t, box, dx, dy, tol)
        setSnapUi(r.guides.length || r.label ? { guides: r.guides, label: r.label, at: [box.x + r.dx, box.y + r.dy] } : null)
        return r
      },
      end: () => setSnapUi(null),
    }
  }
  const snapperRef = useRef(snapper)
  snapperRef.current = snapper
  const snapVia: Snapper = (api, ex) => snapperRef.current(api, ex)

  /** Turns a live shape into points (one undo step) and starts editing it; null leaves point editing. */
  const editPoints = (id: string | null) => {
    setPicked(null)
    const api = apiRef.current
    const cur = live.current.d
    const n = id ? cur?.scene.nodes.find((x) => x.id === id) : undefined
    if (!api || !cur || !isPaint(n)) {
      const was = live.current.editId
      setEditId(null)
      canvas.setToolId('select')
      if (was) canvas.setSelection([was])
      return
    }
    if (n.kind === 'vshape') {
      if (!geomReady()) return setMsg('Shape maths are still loading. Try again in a moment.')
      const paths = anchorsOf({ d: shapePath(n) })?.paths ?? []
      const { shapeId: _s, corner: _c, sides: _n, inner: _i, kind: _k, ...rest } = n
      const asPath: PathNode = { ...rest, kind: 'vpath', paths, width: n.width, height: n.height }
      update((x) => ({ ...x, scene: updateNodes(x.scene, [n.id], () => asPath) }))
    }
    canvas.setSelection([])
    setEditId(n.id)
    canvas.setToolId('points')
  }

  /** Eyedropper: the clicked look goes to the selection (one undo step) and to new shapes. */
  const takeLook = (look: Look) => {
    setNewLook((l) => ({ ...l, ...look }))
    const ids = live.current.selection
    if (ids.length) update((x) => ({ ...x, scene: updateNodes(x.scene, ids, (n) => (isPaint(n) ? ({ ...n, ...look } as VectorNode) : n.kind === 'text' && look.fillColor ? { ...n, textColor: look.fillColor } : n)) }))
    setMsg('Look taken. New shapes get it too.')
  }

  const tools = useMemo<CanvasTool<VectorNode>[]>(() => {
    const layer = () => apiRef.current?.activeLayerId ?? ''
    const lookNow = () => live.current.newLook
    const done = (id: string) => {
      canvas.setSelection([id])
      canvas.setToolId('select')
    }
    const list: CanvasTool<VectorNode>[] = [
      vectorSelectTool({ snapper: snapVia, onEditPoints: (id) => editPoints(id) }),
      { ...handTool, keyId: 'vector.hand' },
      shapeTool(snapVia),
      lineTool({ look: lookNow, layer, done, snapper: snapVia }),
      penTool({ look: lookNow, layer, done, snapper: snapVia }),
      pencilTool({ look: lookNow, layer, smooth: () => live.current.smooth, done }),
      pointsTool({
        editing: () => {
          const n = live.current.d?.scene.nodes.find((x) => x.id === live.current.editId)
          return n?.kind === 'vpath' ? n : null
        },
        picks: () => live.current.picks,
        setPicks,
        switchTo: (id) => editPoints(id),
        snapper: snapVia,
      }),
      shapeBuilderTool({
        shapes: (api) => {
          const nodes = (live.current.d?.scene.nodes ?? []).filter((n): n is PaintNode => isPaint(n) && !n.hidden && n.layerId === api.activeLayerId)
          const chosen = nodes.filter((n) => live.current.selection.includes(n.id))
          return chosen.length >= 2 ? chosen : nodes
        },
        onError: setMsg,
      }),
      { ...textTool({ defaults: () => ({ textColor: live.current.newLook.fillColor ?? OUTLINE_DARK }) }), keyId: 'vector.text' },
      eyedropperTool({ take: (l) => takeLook(l) }),
      gradientTool({
        pick: (_api, id) => {
          const nodes = live.current.d?.scene.nodes ?? []
          const hit = nodes.find((x) => x.id === id)
          if (isPaint(hit)) return hit
          const ids = live.current.selection
          const one = ids.length === 1 ? nodes.find((x) => x.id === ids[0]) : undefined
          if (isPaint(one)) return one
          setMsg('Drag across a shape to give it a gradient.')
          return null
        },
        snapper: snapVia,
      }),
    ]
    // With symmetry on, drawing tools show the copies in their preview: their canvas gets a setDraft that adds them.
    const views = new WeakMap<CanvasApi<VectorNode>, CanvasApi<VectorNode>>()
    const viewOf = (api: CanvasApi<VectorNode>) => {
      let v = views.get(api)
      if (!v) {
        v = new Proxy(api, {
          get(target, key) {
            if (key !== 'setDraft') return Reflect.get(target, key)
            return (nodes: VectorNode[] | null) => {
              const cur = live.current.d
              target.setDraft(nodes && cur?.symmetry ? withCopies(nodes, cur.symmetry, cur.artboard.width / 2, cur.artboard.height / 2) : nodes)
            }
          },
        })
        views.set(api, v)
      }
      return v
    }
    return list.map((t) =>
      DRAWING_TOOLS.has(t.id)
        ? {
            ...t,
            pointerDown: t.pointerDown && ((e, api) => t.pointerDown!(e, viewOf(api))),
            hover: t.hover && ((e, api) => t.hover!(e, viewOf(api))),
            keyDown: t.keyDown && ((e, api) => t.keyDown!(e, viewOf(api))),
            deactivate: t.deactivate && ((api) => t.deactivate!(viewOf(api))),
          }
        : t,
    )
    // Everything is read through refs and stable setters.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Drag a box to draw the picked shape; Shift keeps it even (square, circle). A click places a default size. */
  function shapeTool(snap: Snapper): CanvasTool<VectorNode> {
    return {
      id: 'shape',
      label: 'Shapes (S): drag to draw, click to place one; Shift keeps it even',
      icon: Shapes,
      shortcut: 'S',
      keyId: 'vector.shape',
      cursor: 'crosshair',
      pointerDown(e, api) {
        if (e.button !== 0) return
        const k = live.current.kind
        const s = snap(api, [])
        const start = s.point([e.world.x, e.world.y], { mod: e.mod })
        let moved = false
        const box = (p: XY, even: boolean) => {
          let end = p
          if (even) {
            const size = Math.max(Math.abs(p[0] - start[0]), Math.abs(p[1] - start[1]))
            end = [start[0] + Math.sign(p[0] - start[0] || 1) * size, start[1] + Math.sign(p[1] - start[1] || 1) * size]
          }
          return rectFromPoints({ x: start[0], y: start[1] }, { x: end[0], y: end[1] })
        }
        const make = (r: Rect) => makeShape(api.activeLayerId, k, r.x, r.y, Math.max(2, r.width), Math.max(2, r.height), { ...live.current.newLook, name: SHAPE_LABEL[k] })
        return {
          move(m) {
            if (!moved && Math.hypot(m.screen.x - e.screen.x, m.screen.y - e.screen.y) < 4) return
            moved = true
            api.setDraft([make(box(s.point([m.world.x, m.world.y], { mod: m.mod }), m.shift))])
          },
          up(m) {
            api.setDraft(null)
            s.end()
            const art = live.current.d?.artboard ?? { width: 512, height: 512 }
            const size = Math.round(Math.min(art.width, art.height) * 0.4)
            const h = k === 'arrow' ? Math.round(size * 0.6) : size
            const node = make(moved ? box(s.point([m.world.x, m.world.y], { mod: m.mod }), m.shift) : { x: start[0] - size / 2, y: start[1] - h / 2, width: size, height: h })
            api.update((sc) => addNodes(sc, [node]))
            api.select([node.id])
            api.setTool('select')
          },
          cancel: () => (api.setDraft(null), s.end()),
        }
      },
    }
  }

  // Pressing A (or picking Edit points) with one shape selected starts editing that shape.
  useEffect(() => {
    if (canvas.toolId !== 'points' || editId) return
    const id = canvas.selection.length === 1 ? canvas.selection[0] : null
    if (id) editPoints(id)
    else {
      setMsg('Select one shape first, then press A or double-click it.')
      canvas.setToolId('select')
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas.toolId, editId])
  // Leaving the tool any other way ends point editing.
  useEffect(() => {
    if (canvas.toolId !== 'points' && editId) {
      setEditId(null)
      setPicked(null)
    }
  }, [canvas.toolId, editId])

  // Open zoomed so the drawing fills the view (icons are small, so this zooms in up to 8×).
  const setViewport = canvas.setViewport
  // With more drawings in the file, fitting shows all of them.
  const spanW = Math.max(0, ...(d?.boards ?? []).map((b) => b.x)) + artW
  const spanH = Math.max(0, ...(d?.boards ?? []).map((b) => b.y)) + artH
  const fitArt = useCallback(() => {
    const el = boxRef.current
    if (el) setViewport(fitRect({ x: 0, y: 0, width: spanW, height: spanH }, { width: el.clientWidth, height: el.clientHeight }, 48, 8))
  }, [spanW, spanH, setViewport])
  const started = !!d?.presetId
  useEffect(() => {
    if (!started) return
    const raf = requestAnimationFrame(fitArt)
    return () => cancelAnimationFrame(raf)
  }, [started, fitArt])

  // Game-size preview: real small renders, so blur and lost details show up honestly. Waits until changes stop.
  const scene = d?.scene
  // Placed symbols are drawn from the project's symbols: when those change, the canvas gets new symbol items to redraw.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- a fresh cache whenever the symbols change
  const symClones = useMemo(() => new WeakMap<VectorNode, VectorNode>(), [symbols])
  const [clipClones] = useState(() => new WeakMap<VectorNode, { frame?: VectorNode; node: VectorNode }>())
  const canvasScene = useMemo(() => {
    setSymbolLibrary(symbols ?? [])
    if (!scene?.nodes.some((n) => n.kind === 'vsymbol' || n.clipId)) return scene
    const clone = (n: VectorNode) => symClones.get(n) ?? (symClones.set(n, { ...n }), symClones.get(n)!)
    // Items put inside a frame redraw when their frame changes.
    const byId = new Map(scene.nodes.map((n) => [n.id, n]))
    const framed = (n: VectorNode) => {
      const m = byId.get(n.clipId!)
      const c = clipClones.get(n)
      if (c && c.frame === m) return c.node
      const node = { ...n }
      clipClones.set(n, { frame: m, node })
      return node
    }
    return { ...scene, nodes: scene.nodes.map((n) => (n.kind === 'vsymbol' ? clone(n) : n.clipId ? framed(n) : n)) }
  }, [scene, symbols, symClones, clipClones])
  const art = d?.artboard
  useEffect(() => {
    if (!scene || !art || !previewOpen) return
    const t = setTimeout(() => {
      const api = apiRef.current
      if (!api) return
      const long = Math.max(art.width, art.height)
      setPreviews(PREVIEW_SIZES.map((s) => api.exportPng({ area: { x: 0, y: 0, width: art.width, height: art.height }, padding: 0, pixelRatio: s / long, background: art.bgColor ?? 'transparent' }) ?? ''))
    }, 250)
    return () => clearTimeout(t)
  }, [scene, art, previewOpen])
  // A finished resize or turn clears the snap lines.
  useEffect(() => setSnapUi(null), [scene])
  // A click on a live copy picks its shape: the copies follow the shape, so that is the one to change.
  const selection = canvas.selection
  const setSelection = canvas.setSelection
  useEffect(() => {
    if (!scene) return
    const byId = new Map(scene.nodes.map((n) => [n.id, n]))
    if (!selection.some((id) => byId.get(id)?.linked)) return
    setSelection([...new Set(selection.map((id) => byId.get(id)?.linked?.from ?? id))])
  }, [selection, scene, setSelection])

  // QuickSelect (hold Q): every Vector action; pick and order the ring in this tool's shortcuts window.
  const wheel = useRef<{ actions: HotAction[]; size?: { label: string; smaller(): void; bigger(): void }; sliders: () => import('@/shared/hotwheel').HotSlider[] }>({ actions: [], sliders: () => [] })
  useHotwheel(() => wheel.current.actions, false, { label: 'Outline width', smaller: () => wheel.current.size?.smaller(), bigger: () => wheel.current.size?.bigger() }, () => wheel.current.sliders())

  // Resize snapping: targets are kept for the drag (rebuilt when the selection changes or after a pause).
  const resizeTargets = useRef<{ t: SnapTargets; at: number; key: string } | null>(null)

  if (!d) return null

  if (!d.presetId) return <StartScreen onPick={(p) => update((x) => startFrom(p, x))} />

  const activeLayerId = resolveActiveLayer(d.scene, canvas.activeLayerId)
  const sel = d.scene.nodes.filter((n) => canvas.selection.includes(n.id))
  const selIds = sel.map((n) => n.id)
  const first = sel[0]
  const firstShape = sel.find((n): n is ShapeNode => n.kind === 'vshape')
  const paints = sel.filter(isPaint)
  const texts = sel.filter((n): n is VTextNode => n.kind === 'text')
  const editing = editId ? d.scene.nodes.find((n): n is PathNode => n.id === editId && n.kind === 'vpath') : undefined
  const lookNow: Look = first ? (isPaint(first) ? first : first.kind === 'text' ? { fillColor: first.textColor } : newLook) : newLook
  const tool = canvas.toolId

  const setScene = (fn: (s: Scene<VectorNode>) => Scene<VectorNode>) => update((x) => ({ ...x, scene: fn(x.scene) }))

  const patch = (p: (n: Look) => Look, textPatch?: (n: VTextNode) => Partial<VTextNode>, undoStep = false) => {
    if (!sel.length) return setNewLook((l) => ({ ...l, ...p(l) }))
    const fn = (x: VectorDoc) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (isPaint(n) ? ({ ...n, ...p(n) } as VectorNode) : textPatch && n.kind === 'text' ? ({ ...n, ...textPatch(n) } as VectorNode) : n)) })
    if (undoStep) update(fn)
    else tweak(fn)
  }

  /** Runs a shape-maths action and shows its error instead of failing silently. */
  const tryGeom = (f: () => void) => {
    if (!geomReady()) return setMsg('Shape maths are still loading. Try again in a moment.')
    try {
      f()
    } catch (err) {
      setMsg((err as Error).message)
    }
  }

  const doCombine = (mode: CombineMode) =>
    tryGeom(() => {
      const r = combineNodes(d.scene, selIds, mode)
      setScene(() => r.scene)
      canvas.setSelection(r.ids)
    })

  const takeApart = () => {
    const withFrom = paints.filter((n): n is PathNode => n.kind === 'vpath' && !!n.from?.length)
    if (!withFrom.length) return
    const back = withFrom.flatMap((n) => n.from!)
    setScene((s) => {
      const at = s.nodes.findIndex((n) => n.id === withFrom[0].id)
      const rest = deleteNodes(s, withFrom.map((n) => n.id))
      const nodes = [...rest.nodes]
      nodes.splice(Math.min(at, nodes.length), 0, ...back.map((n) => ({ ...n, layerId: withFrom[0].layerId })))
      return { ...rest, nodes }
    })
    canvas.setSelection(back.map((n) => n.id))
  }

  const growShrink = (amount: number) =>
    tryGeom(() => {
      const made = paints.map((n) => {
        const r = offset(geomOf(n), amount, strokeStyle(n).join === 'round')
        if (!r?.paths.length) throw new Error('Shrunk too far: nothing is left of the shape.')
        return { old: n.id, node: { ...pathNode(n.layerId, r.paths, { ...lookOf(n), name: n.name }), id: n.id } }
      })
      setScene((s) => ({ ...s, nodes: s.nodes.map((x) => made.find((m) => m.old === x.id)?.node ?? x) }))
    })

  /** The outline as a fillable shape: with its line ends, thinner-towards shape and inside/outside placement. */
  const outlineShape = (n: PaintNode) => {
    const st = strokeStyle(n)
    const m = nodeMatrix(n)
    const g = geomOf(n)
    const parts: { d: string; m: number[] }[] = []
    const open = n.kind === 'vpath' && hasOpenLine(n.paths)
    if (st.taper !== 'none' && n.kind === 'vpath' && open) {
      parts.push({ d: taperD(n.paths, st.width, st.taper), m })
      const closed = n.paths.filter((p) => p.closed)
      if (closed.length) parts.push(...(outline({ d: pathD(closed), m }, st.width, st.join === 'round')?.paths.length ? [{ d: pathD(outline({ d: pathD(closed), m }, st.width, st.join === 'round')!.paths), m: [1, 0, 0, 1, 0, 0] }] : []))
    } else if (st.align !== 'middle' && !open) {
      const wide = outline(g, st.width * 2, st.join === 'round')
      if (wide?.paths.length) {
        const cut = combine(st.align === 'inside' ? 'intersect' : 'minus_front', [{ d: pathD(wide.paths) }, g])
        for (const c of cut) parts.push({ d: pathD(c.paths), m: [1, 0, 0, 1, 0, 0] })
      }
    } else {
      const r = outline(g, st.width, st.join === 'round')
      if (r?.paths.length) parts.push({ d: pathD(r.paths), m: [1, 0, 0, 1, 0, 0] })
    }
    if (n.kind === 'vpath') for (const e of endsOf(n.paths, n)) parts.push(e.filled ? { d: e.d, m } : { d: pathD(outline({ d: e.d, m }, e.line ?? st.width, true)?.paths ?? []), m: [1, 0, 0, 1, 0, 0] })
    const usable = parts.filter((p) => p.d.trim())
    if (!usable.length) return null
    return usable.length === 1 && usable[0].m.join() === '1,0,0,1,0,0' ? anchorsOf(usable[0]) : combine('unite', usable)[0]
  }

  const outlineToShape = () =>
    tryGeom(() => {
      const withLine = paints.filter((n) => n.strokeWidth && n.strokeColor)
      if (!withLine.length) throw new Error('The selected shapes have no outline.')
      const made: VectorNode[] = []
      const shapes = withLine.map((n) => ({ n, r: outlineShape(n) }))
      setScene((s) => {
        let nodes = [...s.nodes]
        for (const { n, r } of shapes) {
          if (!r?.paths.length) continue
          const line = pathNode(n.layerId, r.paths, { fillColor: n.strokeColor, opacity: n.opacity, name: `${n.name ?? 'Shape'} outline` })
          const at = nodes.findIndex((x) => x.id === n.id)
          const filled = n.fillColor && n.fillColor !== 'transparent'
          nodes = filled ? nodes.map((x) => (x.id === n.id ? ({ ...n, strokeWidth: 0 } as VectorNode) : x)) : nodes.filter((x) => x.id !== n.id)
          nodes.splice(filled ? at + 1 : at, 0, line)
          made.push(line)
        }
        return { ...s, nodes }
      })
      canvas.setSelection(made.map((n) => n.id))
    })

  const pickShape = (k: ShapeKind) => {
    setKind(k)
    canvas.setToolId('shape')
    setMenu(null)
  }

  // ---------- place ----------

  const boxes = () => {
    const api = apiRef.current
    return api ? sel.map((n) => ({ n, b: api.getWorldBounds(n.id) })).filter((x): x is { n: VectorNode; b: Rect } => !!x.b) : []
  }
  const unionBox = (bs: Rect[]): Rect | null => {
    if (!bs.length) return null
    const x0 = Math.min(...bs.map((b) => b.x))
    const y0 = Math.min(...bs.map((b) => b.y))
    return { x: x0, y: y0, width: Math.max(...bs.map((b) => b.x + b.width)) - x0, height: Math.max(...bs.map((b) => b.y + b.height)) - y0 }
  }

  const align = (how: 'left' | 'hcentre' | 'right' | 'top' | 'vcentre' | 'bottom') => {
    const bs = boxes()
    if (!bs.length) return
    // One item lines up with the drawing, several with each other.
    const ref: Rect = bs.length === 1 ? { x: 0, y: 0, width: d.artboard.width, height: d.artboard.height } : unionBox(bs.map((x) => x.b))!
    const shift = new Map(
      bs.map(({ n, b }) => {
        const dx = how === 'left' ? ref.x - b.x : how === 'hcentre' ? ref.x + ref.width / 2 - (b.x + b.width / 2) : how === 'right' ? ref.x + ref.width - (b.x + b.width) : 0
        const dy = how === 'top' ? ref.y - b.y : how === 'vcentre' ? ref.y + ref.height / 2 - (b.y + b.height / 2) : how === 'bottom' ? ref.y + ref.height - (b.y + b.height) : 0
        return [n.id, [dx, dy]] as const
      }),
    )
    setScene((s) => updateNodes(s, selIds, (n) => ({ ...n, x: n.x + (shift.get(n.id)?.[0] ?? 0), y: n.y + (shift.get(n.id)?.[1] ?? 0) })))
  }

  const spread = (axis: 'x' | 'y') => {
    const bs = boxes().sort((a, b) => (axis === 'x' ? a.b.x - b.b.x : a.b.y - b.b.y))
    if (bs.length < 3) return
    const size = (r: Rect) => (axis === 'x' ? r.width : r.height)
    const pos = (r: Rect) => (axis === 'x' ? r.x : r.y)
    const span = pos(bs[bs.length - 1].b) + size(bs[bs.length - 1].b) - pos(bs[0].b)
    const gap = (span - bs.reduce((t, x) => t + size(x.b), 0)) / (bs.length - 1)
    let at = pos(bs[0].b)
    const shift = new Map<string, number>()
    for (const { n, b } of bs) {
      shift.set(n.id, at - pos(b))
      at += size(b) + gap
    }
    setScene((s) => updateNodes(s, selIds, (n) => ({ ...n, [axis]: n[axis] + (shift.get(n.id) ?? 0) })))
  }

  const setGeom = (p: { x?: number; y?: number; width?: number; height?: number; rotation?: number }) => {
    if (sel.length !== 1) return
    setScene((s) =>
      updateNodes(s, selIds, (n) => {
        let next = { ...n, ...(p.x !== undefined ? { x: p.x } : {}), ...(p.y !== undefined ? { y: p.y } : {}), ...(p.rotation !== undefined ? { rotation: p.rotation } : {}) } as VectorNode
        const w = Math.max(1, p.width ?? ('width' in n ? n.width : 1))
        const h = Math.max(1, p.height ?? ('height' in n ? n.height : 1))
        if (next.kind === 'vshape') next = { ...next, width: w, height: h }
        else if (next.kind === 'vpath') next = { ...next, paths: mapPaths(next.paths, ([x, y]) => [(x * w) / next.width, (y * h) / (next as PathNode).height]), width: w, height: h }
        else if (next.kind === 'text' && p.width !== undefined) next = { ...next, width: w, autoWidth: undefined }
        else if (next.kind === 'vsymbol') next = { ...next, width: w, height: h }
        return next
      }),
    )
  }

  /** Mirror: paths flip their points; live shapes and text flip with a negative scale. */
  const flip = (axis: 'x' | 'y') =>
    setScene((s) =>
      updateNodes(s, selIds, (n) => {
        if (n.kind === 'vpath') return { ...n, paths: mapPaths(n.paths, ([x, y]) => (axis === 'x' ? [n.width - x, y] : [x, n.height - y])) }
        const api = apiRef.current
        const b = api?.getWorldBounds(n.id)
        // shortcut: flips about the item's box for unrotated items; rotated ones may shift a little.
        if (axis === 'x') return { ...n, scaleX: -(n.scaleX ?? 1), x: b ? (n.x === b.x ? n.x + b.width : n.x - b.width) : n.x }
        return { ...n, scaleY: -(n.scaleY ?? 1), y: b ? (n.y === b.y ? n.y + b.height : n.y - b.height) : n.y }
      }),
    )

  const group = () => {
    if (sel.length < 2) return
    const g = newId()
    setScene((s) => updateNodes(s, selIds, (n) => ({ ...n, groupId: g })))
  }
  const ungroup = () => setScene((s) => updateNodes(s, selIds, (n) => ({ ...n, groupId: undefined })))
  const grouped = sel.some((n) => n.groupId)

  // ---------- put inside a frame ----------

  /** The top picked shape becomes a frame; the rest only show inside it and move with it. */
  const putInside = () => {
    const order = new Map((d?.scene.nodes ?? []).map((n, i) => [n.id, i]))
    const frame = [...paints].filter((n) => !n.mask).sort((a, b) => (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0))[0]
    if (!frame || sel.length < 2) return
    const g = frame.groupId ?? newId()
    setScene((s) => updateNodes(s, selIds, (n) => (n.id === frame.id ? { ...n, mask: true, clipId: undefined, groupId: g } : { ...n, clipId: frame.id, groupId: g })))
  }
  const framesHere = new Set(sel.flatMap((n) => (n.mask ? [n.id] : n.clipId ? [n.clipId] : [])))
  /** Everything comes out of its frame, and the frame is drawn again. */
  const takeOut = () =>
    setScene((s) =>
      updateNodes(
        s,
        s.nodes.filter((n) => framesHere.has(n.id) || (n.clipId && framesHere.has(n.clipId))).map((n) => n.id),
        (n) => ({ ...n, mask: undefined, clipId: undefined, groupId: undefined }),
      ),
    )

  // ---------- mirror and repeat ----------

  const repeatOf: Repeat | undefined = sel.length === 1 ? first?.repeat : undefined
  const setSymmetry = (kind: RepeatKind | undefined) => {
    if (kind) setSymKind(kind)
    update((x) => ({ ...x, symmetry: kind ? { count: 6, ...x.symmetry, kind } : undefined }))
  }
  /** Gives the selected shapes live copies (or changes them); undefined removes the copies. */
  const setRepeat = (fn: (r: Repeat | undefined, n: VectorNode) => Repeat | undefined) => update((x) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (n.linked ? n : ({ ...n, repeat: fn(n.repeat, n) } as VectorNode))) }))
  const tweakRepeat = (p: Partial<Repeat>) => tweak((x) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (n.repeat ? ({ ...n, repeat: { ...n.repeat, ...p } } as VectorNode) : n)) }))
  const startRepeat = (kind: RepeatKind) =>
    setRepeat((r, n) => {
      const b = apiRef.current?.getWorldBounds(n.id)
      const gap = Math.max(4, Math.round(Math.min(d.artboard.width, d.artboard.height) / 32))
      return { cx: d.artboard.width / 2, cy: d.artboard.height / 2, count: 6, cols: 3, rows: 1, stepX: Math.round((b?.width ?? 32) + gap), stepY: Math.round((b?.height ?? 32) + gap), ...r, kind }
    })
  const makeSeparate = () => setRepeat(() => undefined)
  // ---------- symbols ----------

  const symOf = (id: string) => symbols?.find((x) => x.id === id)
  const thisInst = sel.length === 1 && first?.kind === 'vsymbol' ? first : undefined
  /** A symbol's items placed where an instance is, as normal items with new ids. */
  const unpack = (inst: SymbolNode): VectorNode[] => {
    const sym = symOf(inst.symbolId)
    if (!sym) return []
    const m = mul(nodeMatrix(inst), [inst.width / (sym.width || 1), 0, 0, inst.height / (sym.height || 1), 0, 0])
    // shortcut: a symbol stretched unevenly and turned would skew its turned pieces; they come out unskewed. Fine for icons.
    return sym.nodes.map((n) => ({ ...structuredClone(n), id: newId(), layerId: inst.layerId, ...decompose(mul(m, nodeMatrix(n))) }) as VectorNode)
  }
  const makeSymbol = async () => {
    const api = apiRef.current
    if (!api || !sel.length) return
    const name = await promptDialog('Name of the new symbol (you can use it in every Vector drawing of this project)', sel.length === 1 ? (first?.name ?? 'Symbol') : 'Symbol')
    if (name === null) return
    const all = d.scene.nodes.filter((n) => selIds.includes(n.id) || (n.linked && selIds.includes(n.linked.from)))
    const box = unionBox(all.map((n) => api.getWorldBounds(n.id)).filter((b): b is Rect => !!b))
    if (!box) return
    const sym: VSymbol = { id: newId(), name: name.trim() || 'Symbol', width: Math.max(1, box.width), height: Math.max(1, box.height), nodes: all.map((n) => ({ ...structuredClone(n), x: n.x - box.x, y: n.y - box.y, repeat: undefined, linked: undefined, groupId: undefined }) as VectorNode) }
    lib.update((l) => ({ symbols: [...l.symbols, sym] }))
    const inst: SymbolNode = { id: newId(), kind: 'vsymbol', layerId: all[0].layerId, symbolId: sym.id, name: sym.name, x: box.x, y: box.y, width: sym.width, height: sym.height }
    const gone = new Set(all.map((n) => n.id))
    setScene((sc) => {
      const at = sc.nodes.findIndex((n) => gone.has(n.id))
      const nodes = sc.nodes.filter((n) => !gone.has(n.id))
      nodes.splice(Math.max(0, Math.min(at, nodes.length)), 0, inst)
      return { ...sc, nodes }
    })
    canvas.setSelection([inst.id])
  }
  /** Replaces a placed symbol with its pieces; with `edit`, Done puts them back into the symbol for every drawing. */
  const openSymbol = (inst: SymbolNode, edit: boolean) => {
    const parts = unpack(inst)
    if (!parts.length) return setMsg('This symbol was deleted, so there is nothing to take out.')
    if (edit) setSymEdit({ inst, before: new Set(d.scene.nodes.filter((n) => n.id !== inst.id).map((n) => n.id)) })
    setScene((sc) => {
      const at = sc.nodes.findIndex((n) => n.id === inst.id)
      const nodes = [...sc.nodes]
      nodes.splice(at, 1, ...parts)
      return { ...sc, nodes }
    })
    canvas.setSelection(parts.map((n) => n.id))
  }
  const finishSymbol = () => {
    const api = apiRef.current
    if (!api || !symEdit) return
    const parts = d.scene.nodes.filter((n) => !symEdit.before.has(n.id))
    setSymEdit(null)
    const box = unionBox(parts.map((n) => api.getWorldBounds(n.id)).filter((b): b is Rect => !!b))
    if (!box) return
    const sid = symEdit.inst.symbolId
    lib.update((l) => ({ symbols: l.symbols.map((x) => (x.id === sid ? { ...x, width: Math.max(1, box.width), height: Math.max(1, box.height), nodes: parts.map((n) => ({ ...structuredClone(n), x: n.x - box.x, y: n.y - box.y, linked: undefined, repeat: undefined, groupId: undefined }) as VectorNode) } : x)) }))
    const inst: SymbolNode = { ...symEdit.inst, x: box.x, y: box.y, width: Math.max(1, box.width), height: Math.max(1, box.height), rotation: 0, scaleX: 1, scaleY: 1 }
    const gone = new Set(parts.map((n) => n.id))
    setScene((sc) => {
      const at = sc.nodes.findIndex((n) => gone.has(n.id))
      const nodes = sc.nodes.filter((n) => !gone.has(n.id))
      nodes.splice(Math.max(0, Math.min(at, nodes.length)), 0, inst)
      return { ...sc, nodes }
    })
    canvas.setSelection([inst.id])
  }
  const placeSymbol = (sym: VSymbol) => {
    const k = Math.min(1, (Math.min(d.artboard.width, d.artboard.height) * 0.6) / Math.max(sym.width, sym.height))
    const w = Math.round(sym.width * k)
    const h = Math.round(sym.height * k)
    const inst: SymbolNode = { id: newId(), kind: 'vsymbol', layerId: activeLayerId, symbolId: sym.id, name: sym.name, x: Math.round((d.artboard.width - w) / 2), y: Math.round((d.artboard.height - h) / 2), width: w, height: h }
    setScene((sc) => addNodes(sc, [inst]))
    canvas.setSelection([inst.id])
    canvas.setToolId('select')
  }
  const renameSymbol = async (sym: VSymbol) => {
    const name = await promptDialog('Rename the symbol', sym.name)
    if (name?.trim()) lib.update((l) => ({ symbols: l.symbols.map((x) => (x.id === sym.id ? { ...x, name: name.trim() } : x)) }))
  }
  const deleteSymbol = async (sym: VSymbol) => {
    if (!(await confirmDialog({ title: `Delete the symbol “${sym.name}”?`, message: 'Drawings that use it show an empty red box in its place. Turn those into shapes first to keep them.', confirmLabel: 'Delete', danger: true }))) return
    lib.update((l) => ({ symbols: l.symbols.filter((x) => x.id !== sym.id) }))
  }
  const symbolThumb = (sym: VSymbol) => {
    const sc = createScene()
    const inst: SymbolNode = { id: 'p', kind: 'vsymbol', layerId: sc.layers[0].id, symbolId: sym.id, x: 0, y: 0, width: sym.width, height: sym.height }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg({ artboard: { width: sym.width, height: sym.height }, scene: { ...sc, nodes: [inst] } as Scene<VectorNode> }, lib.data))}`
  }

  const symbolSection = (
    <section className="vec-section">
      <h3>Symbols</h3>
      <p className="vec-muted vec-small">Pieces you reuse (a gem, a frame, a badge) in every Vector drawing of this project. Change a symbol once and every drawing with it changes.</p>
      {sel.length > 0 && !thisInst && (
        <button className="btn vec-small-btn" title="Turn the selection into a symbol you can place again anywhere" onClick={() => void makeSymbol()}>
          <Component size={14} /> Make a symbol from the selection
        </button>
      )}
      {thisInst && (
        <div className="vec-row vec-wrap">
          <button className="btn vec-small-btn" title="Change the symbol; every drawing that uses it changes too" onClick={() => openSymbol(thisInst, true)}>
            Edit the symbol
          </button>
          <button className="btn vec-small-btn" title="Only here: becomes normal shapes, no longer linked to the symbol" onClick={() => openSymbol(thisInst, false)}>
            <Unlink size={14} /> Turn into shapes
          </button>
        </div>
      )}
      {!!symbols?.length && (
        <div className="vec-symbols">
          {symbols.map((sym) => (
            <div key={sym.id} className="vec-symbol">
              <button className="vec-symbol-pick" title={`Place “${sym.name}” in the middle of the drawing`} onClick={() => placeSymbol(sym)}>
                <img src={symbolThumb(sym)} alt="" />
                <span>{sym.name}</span>
              </button>
              <button className="vec-tool" title="Rename" aria-label={`Rename ${sym.name}`} onClick={() => void renameSymbol(sym)}>
                <Pencil size={13} />
              </button>
              <button className="vec-tool" title="Delete the symbol" aria-label={`Delete ${sym.name}`} onClick={() => void deleteSymbol(sym)}>
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )

  const removeCopies = () => {
    setScene((sc) => ({ ...sc, nodes: sc.nodes.filter((n) => !(n.linked && selIds.includes(n.linked.from))).map((n) => (selIds.includes(n.id) ? ({ ...n, repeat: undefined } as VectorNode) : n)) }))
  }

  const repeatSection = (
    <>
      <h3>Mirror and repeat</h3>
      {!repeatOf ? (
        <>
          <div className="vec-repeat-picks">
            {REPEAT_KINDS.map((k) => (
              <button key={k.id} className="btn vec-small-btn" title={`${k.title}. The copies stay linked: change the shape and they follow.`} onClick={() => startRepeat(k.id)}>
                {k.id === 'mirror-x' ? <FlipHorizontal2 size={14} /> : k.id === 'mirror-y' ? <FlipVertical2 size={14} /> : k.id === 'mirror-4' ? <Grid2x2 size={14} /> : k.id === 'around' ? <Sun size={14} /> : <LayoutGrid size={14} />} {k.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <select className="input" aria-label="How to repeat" value={repeatOf.kind} onChange={(e) => startRepeat(e.target.value as RepeatKind)}>
            {REPEAT_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          {repeatOf.kind === 'around' && (
            <>
              <Slider label="How many" value={repeatOf.count ?? 6} min={2} max={24} onChange={(v) => tweakRepeat({ count: v })} />
              <label className="vec-row vec-wrap">
                <input type="checkbox" checked={!!repeatOf.mirror} onChange={(e) => setRepeat((r) => r && { ...r, mirror: e.target.checked })} /> Mirror each slice too (kaleidoscope)
              </label>
            </>
          )}
          {repeatOf.kind === 'grid' ? (
            <div className="vec-row vec-wrap">
              <NumBox label="Across" title="Columns" value={repeatOf.cols ?? 3} onSet={(v) => tweakRepeat({ cols: Math.max(1, Math.min(50, Math.round(v))) })} />
              <NumBox label="Down" title="Rows" value={repeatOf.rows ?? 1} onSet={(v) => tweakRepeat({ rows: Math.max(1, Math.min(50, Math.round(v))) })} />
              <NumBox label="Every X" title="Distance between columns (px)" value={repeatOf.stepX ?? 0} onSet={(v) => tweakRepeat({ stepX: v })} />
              <NumBox label="Every Y" title="Distance between rows (px)" value={repeatOf.stepY ?? 0} onSet={(v) => tweakRepeat({ stepY: v })} />
            </div>
          ) : (
            <div className="vec-row vec-wrap">
              <NumBox label="Centre X" value={repeatOf.cx} onSet={(v) => tweakRepeat({ cx: v })} />
              <NumBox label="Y" value={repeatOf.cy} onSet={(v) => tweakRepeat({ cy: v })} />
              <button className="btn vec-small-btn" title="Put the centre in the middle of the drawing" onClick={() => tweakRepeat({ cx: d.artboard.width / 2, cy: d.artboard.height / 2 })}>
                Middle
              </button>
            </div>
          )}
          <p className="vec-muted vec-small">Change the shape and its copies follow. A click on a copy picks the shape.</p>
          <div className="vec-row vec-wrap">
            <button className="btn vec-small-btn" title="The copies become normal shapes you can change one by one" onClick={makeSeparate}>
              <Unlink size={14} /> Make separate
            </button>
            <button className="btn vec-small-btn" onClick={removeCopies}>
              Remove copies
            </button>
          </div>
        </>
      )}
    </>
  )
  const remove = () => {
    setScene((s) => deleteNodes(s, selIds))
    canvas.setSelection([])
  }

  const copy = () => {
    if (sel.length) clipboard = structuredClone(sel)
  }
  const paste = () => {
    if (!clipboard.length) return
    const groups = new Map<string, string>()
    const made = clipboard.map((n) => ({ ...structuredClone(n), id: newId(), layerId: activeLayerId, x: n.x + 10, y: n.y + 10, ...(n.groupId ? { groupId: groups.get(n.groupId) ?? (groups.set(n.groupId, newId()), groups.get(n.groupId)!) } : {}) }) as VectorNode)
    clipboard = made
    setScene((s) => addNodes(s, made))
    canvas.setSelection(made.map((n) => n.id))
  }

  // ---------- snapping, grid, guides ----------

  const setSnapKind = (k: SnapKind | 'pixels', on: boolean) => {
    if (k === 'pixels') update((x) => ({ ...x, crisp: on }))
    else update((x) => ({ ...x, snapTo: { ...x.snapTo, [k]: on } }))
    if (k === 'grid' && on) setGridShown(true)
  }
  const toggleSnap = () => update((x) => ({ ...x, snap: !snapOn }))

  /** Drag a guide out of a ruler (new) or move an existing one; dropped back on a ruler, it goes away. */
  const startGuide = (e: React.PointerEvent, axis: 'x' | 'y', id: string | null) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const box = boxRef.current?.getBoundingClientRect()
    if (!box) return
    const toWorld = (ev: PointerEvent | React.PointerEvent) => {
      const v = canvas.viewport
      return axis === 'x' ? (ev.clientX - box.left - v.x) / v.scale : (ev.clientY - box.top - v.y) / v.scale
    }
    const outside = (ev: PointerEvent | React.PointerEvent) => (axis === 'x' ? ev.clientX < box.left : ev.clientY < box.top)
    const tidy = (v: number) => {
      const p = prefsRef.current
      return p.on && p.grid ? Math.round(v / p.gridSize) * p.gridSize : crispRef.current ? Math.round(v) : Math.round(v * 100) / 100
    }
    setPull({ id, axis, at: tidy(toWorld(e)), out: id === null })
    const move = (ev: PointerEvent) => setPull({ id, axis, at: tidy(toWorld(ev)), out: outside(ev) })
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setPull(null)
      const at = tidy(toWorld(ev))
      const gone = outside(ev)
      if (id === null && !gone) update((x) => ({ ...x, guides: [...(x.guides ?? []), { id: newId(), axis, at }] }))
      else if (id !== null && gone) update((x) => ({ ...x, guides: (x.guides ?? []).filter((g) => g.id !== id) }))
      else if (id !== null) update((x) => ({ ...x, guides: (x.guides ?? []).map((g) => (g.id === id ? { ...g, at } : g)) }))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const typeGuide = async (g: GuideLine) => {
    const v = await promptDialog(g.axis === 'x' ? 'Guide: distance from the left edge (px)' : 'Guide: distance from the top edge (px)', String(g.at))
    if (v === null || !Number.isFinite(Number(v))) return
    update((x) => ({ ...x, guides: (x.guides ?? []).map((q) => (q.id === g.id ? { ...q, at: Number(v) } : q)) }))
  }

  /** Resize with the handles: the dragged edges stick like moving does (unturned items only). */
  const resizeBox = (oldB: { x: number; y: number; width: number; height: number; rotation: number }, next: { x: number; y: number; width: number; height: number; rotation: number }) => {
    const api = apiRef.current
    if (!api || !snapOn || Math.abs(next.rotation) > 0.01) return next
    const v = canvas.viewport
    const toW = (b: typeof next): Rect => ({ x: (b.x - v.x) / v.scale, y: (b.y - v.y) / v.scale, width: b.width / v.scale, height: b.height / v.scale })
    const key = selIds.join()
    const now = performance.now()
    let t = resizeTargets.current
    if (!t || t.key !== key || now - t.at > 700) {
      const built = targetsFor(api, selIds)
      if (!built) return next
      t = { t: built, at: now, key }
    }
    t.at = now
    resizeTargets.current = t
    const r = snapResize(t.t, toW(oldB), toW(next), SNAP_PX / v.scale)
    setSnapUi(r.guides.length ? { guides: r.guides, label: r.label, at: [r.box.x + r.box.width, r.box.y + r.box.height] } : null)
    return { x: r.box.x * v.scale + v.x, y: r.box.y * v.scale + v.y, width: r.box.width * v.scale, height: r.box.height * v.scale, rotation: next.rotation }
  }
  const step = prefs.angleStep > 0 ? prefs.angleStep : 15
  const rotationSnaps = snapOn && prefs.angles ? Array.from({ length: Math.floor(360 / step) }, (_, i) => i * step) : undefined

  // ---------- view ----------

  const openShortcuts = () => rootRef.current?.closest('.panel')?.querySelector<HTMLButtonElement>('.panel-header [aria-label="Shortcuts"]')?.click()
  const showLayers = () => {
    setLayersShown(true)
    if (!layersFloat) {
      setSideOpen(true)
      setTab('layers')
    }
  }

  const stroke = (dw: number) => patch((n) => ({ strokeWidth: Math.max(0, Math.min(maxStroke, (n.strokeWidth ?? 0) + dw)), strokeColor: n.strokeColor ?? OUTLINE_DARK }))
  const maxStroke = Math.max(4, Math.round(Math.min(d.artboard.width, d.artboard.height) / 8))
  const toolAction = (id: string, label: string, icon: HotAction['icon']): HotAction => ({ id: `vec-${id}`, label, icon, on: tool === id, run: () => (id === 'points' && paints.length === 1 ? editPoints(paints[0].id) : canvas.setToolId(id)) })
  wheel.current = {
    actions: [
      toolAction('select', 'Select', MousePointer2),
      toolAction('shape', `Draw a ${SHAPE_LABEL[kind].toLowerCase()}`, Shapes),
      toolAction('line', 'Line', Slash),
      toolAction('pen', 'Pen', PenTool),
      toolAction('points', 'Edit points', Spline),
      { id: 'vec-combine', label: 'Combine', halves: [{ label: 'Join', run: () => doCombine('unite') }, { label: 'Cut out', run: () => doCombine('minus_front') }] },
      { id: 'vec-snap', label: 'Snapping', icon: Magnet, on: snapOn, run: toggleSnap },
      { id: 'vec-copy', label: 'Copy and paste', halves: [{ label: 'Copy', run: copy }, { label: 'Paste', run: paste }] },
      { id: 'vec-group', label: grouped ? 'Ungroup' : 'Group', icon: GroupIcon, on: grouped, run: () => (grouped ? ungroup() : group()) },
      toolAction('eyedropper', 'Eyedropper', Pipette),
      toolAction('gradient', 'Gradient', Blend),
      toolAction('pencil', 'Pencil', Brush),
      toolAction('builder', 'Shape builder', Combine),
      toolAction('text', 'Text', Type),
      { id: 'vec-mirror', label: 'Mirror', halves: [{ label: 'Left to right', run: () => flip('x') }, { label: 'Top to bottom', run: () => flip('y') }] },
      { id: 'vec-grid', label: 'Show the grid', icon: Grid3x3, on: gridShown, run: () => setGridShown(!gridShown) },
      { id: 'vec-rulers', label: 'Show the rulers', icon: RulerIcon, on: rulers, run: () => setRulers(!rulers) },
      { id: 'vec-panel', label: 'Side panel', icon: PanelRightOpen, on: sideOpen, run: () => setSideOpen(!sideOpen) },
      { id: 'vec-fit', label: 'Fit the drawing in the view', icon: Frame, run: fitArt },
      { id: 'vec-save', label: 'Save as…', icon: Download, run: () => setDialog('export') },
    ],
    size: { label: 'Outline width', smaller: () => stroke(-1), bigger: () => stroke(1) },
    sliders: () => [
      { id: 'stroke', label: 'Outline width', min: 0, max: maxStroke, get: () => lookNow.strokeWidth ?? 0, set: (v) => patch((n) => ({ strokeWidth: Math.round(v * 2) / 2, strokeColor: n.strokeColor ?? OUTLINE_DARK })), format: (v) => `${Math.round(v * 2) / 2} px` },
      { id: 'opacity', label: T.opacity, min: 0, max: 0.9, get: () => 1 - (lookNow.opacity ?? 1), set: (v) => patch(() => ({ opacity: 1 - Math.round(v * 100) / 100 })), format: (v) => `${Math.round(v * 100)}%` },
    ],
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!active) return
    // Undo/redo also right after ticking a box or moving a slider in the side panel (the canvas ignores keys from inputs).
    const t = e.target as HTMLElement
    if (t instanceof HTMLInputElement && ['checkbox', 'radio', 'range'].includes(t.type)) {
      const k = { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, target: e.target }
      if (isShortcut(k, 'app.undo')) return e.preventDefault(), doc.undo()
      if (isShortcut(k, 'app.redo')) return e.preventDefault(), doc.redo()
    }
    if (t.closest('input, textarea, select, [contenteditable="true"]')) return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    if (isShortcut(e, 'vector.snap')) toggleSnap()
    else if (isShortcut(e, 'vector.grid')) setGridShown(!gridShown)
    else if (isShortcut(e, 'vector.rulers')) setRulers(!rulers)
    else if (isShortcut(e, 'vector.panel')) setSideOpen(!sideOpen)
    else if (isShortcut(e, 'vector.symmetry')) setSymmetry(d.symmetry ? undefined : symKind)
    else if (mod && k === 'c') copy()
    else if (mod && k === 'x') {
      copy()
      setScene((s) => deleteNodes(s, selIds))
    } else if (mod && k === 'v') paste()
    else if (mod && k === 'g') {
      if (e.shiftKey) ungroup()
      else group()
    } else return
    e.preventDefault()
  }

  const importFile = async (f: File) => {
    if (!geomReady()) return setMsg('Shape maths are still loading. Try again in a moment.')
    try {
      const made = importSvg(await f.text(), activeLayerId, d.artboard)
      const g = made.length > 1 ? newId() : undefined
      const nodes = made.map((n) => ({ ...n, ...(g ? { groupId: g } : {}) }))
      setScene((s) => addNodes(s, nodes))
      canvas.setSelection(nodes.map((n) => n.id))
      canvas.setToolId('select')
    } catch (err) {
      setMsg((err as Error).message)
    }
  }

  const backToStart = async () => {
    if (d.scene.nodes.length && !(await confirmDialog({ title: 'Start over?', message: 'This removes everything in this drawing. You can undo it.', confirmLabel: 'Start over', danger: true }))) return
    setDialog(null)
    update((x) => ({ ...createVectorDoc(), scene: { ...x.scene, nodes: [] }, presetId: null }))
  }

  // Crisp pixels: whole-pixel positions and live-shape sizes, so 16 and 32 px exports stay sharp.
  const onCanvasChange = (r: (s: Scene<VectorNode>) => Scene<VectorNode>, o?: { undoable?: boolean }) =>
    doc.update(
      (x) => {
        const next = r(x.scene)
        const before = new Map(x.scene.nodes.map((n) => [n.id, n]))
        // Mirror while drawing: what was just drawn gets its live copies.
        const sym = x.symmetry
        const nodes = next.nodes.map((n) => {
          if (before.get(n.id) === n) return n
          let c = n
          if (sym && !before.has(n.id) && !n.linked && !n.repeat && n.kind !== 'text') c = { ...c, repeat: { ...sym, cx: x.artboard.width / 2, cy: x.artboard.height / 2 } }
          if (!crispRef.current || !isPaint(c)) return c
          c = { ...c, x: Math.round(c.x), y: Math.round(c.y) }
          return c.kind === 'vshape' ? { ...c, width: Math.max(1, Math.round(c.width)), height: Math.max(1, Math.round(c.height)) } : c
        })
        return synced({ ...x, scene: { ...next, nodes } })
      },
      o,
    )

  const boards = boardsOf(d, title)
  /** File name of each drawing in the file: the first one is the file's name, the others add their own. */
  const boardName = (b: Board) => (b.id === MAIN_BOARD ? safeFileName(title, 'Vector') : `${safeFileName(title, 'Vector')} ${safeFileName(b.name, 'drawing')}`)
  const savePng = async () => {
    const api = apiRef.current
    if (!api || !sizes.length) return
    const long = Math.max(d.artboard.width, d.artboard.height)
    const name = safeFileName(title, 'Vector')
    const files = boards.flatMap((b) => sizes.map((s) => [`${boardName(b)}-${s}.png`, dataUrlBytes(api.exportPng({ area: { x: b.x, y: b.y, width: d.artboard.width, height: d.artboard.height }, padding: 0, pixelRatio: s / long, background: d.artboard.bgColor ?? 'transparent' }) ?? 'data:,')] as const))
    if (files.length === 1) await saveBinaryFile({ title: 'Save PNG', defaultName: files[0][0], bytes: files[0][1], filter: { name: 'PNG', extensions: ['png'] } })
    else await saveBinaryFile({ title: 'Save PNG sizes', defaultName: `${name} PNG.zip`, bytes: zipSync(Object.fromEntries(files)), filter: { name: 'ZIP', extensions: ['zip'] } })
  }

  /** The drawing as a PNG for Send to, at the biggest ticked size (512 if none). */
  const picture = async () => {
    const url = apiRef.current?.exportPng({ area: { x: 0, y: 0, ...d.artboard }, padding: 0, pixelRatio: (sizes.at(-1) ?? 512) / Math.max(d.artboard.width, d.artboard.height), background: d.artboard.bgColor ?? 'transparent' })
    return url ? new Blob([dataUrlBytes(url)], { type: 'image/png' }) : null
  }

  const saveGodot = async () => {
    const root = useProjectStore.getState().root
    const docs = useProjectStore.getState().meta?.documents.filter((x) => x.type === 'vector') ?? []
    if (!root || !docs.length) return
    const size = sizes[0] ?? 64
    const icons: [string, HTMLCanvasElement][] = []
    const used = new Set<string>()
    const slices = new Map<string, Slice>()
    for (const m of docs) {
      const v = m.id === documentId ? d : await readDocument<VectorDoc | null>(root, 'vector', m.id, () => null).catch(() => null)
      if (!v?.artboard) continue
      // Every drawing in the file is its own icon; a file with stretch edges gives style boxes.
      for (const b of boardsOf(v, m.title)) {
        const base = b.id === MAIN_BOARD ? m.title : `${m.title} ${b.name}`
        let name = safeFileName(base, 'icon')
        for (let i = 2; used.has(name); i++) name = `${safeFileName(base, 'icon')} ${i}`
        used.add(name)
        if (v.slice) {
          const k = size / Math.max(v.artboard.width, v.artboard.height)
          slices.set(name, { left: v.slice.left * k, top: v.slice.top * k, right: v.slice.right * k, bottom: v.slice.bottom * k })
        }
        icons.push([name, await svgCanvas(v, size, lib.data, b)])
      }
    }
    const { cols, rows } = atlasGrid(icons.length)
    const cell = size
    const sheet = document.createElement('canvas')
    sheet.width = cols * cell
    sheet.height = rows * cell
    const g = sheet.getContext('2d')!
    const files: Record<string, Uint8Array> = {}
    icons.forEach(([name, c], i) => {
      const x = (i % cols) * cell
      const y = Math.floor(i / cols) * cell
      g.drawImage(c, x, y)
      const m = slices.get(name)
      files[`${name}.tres`] = new TextEncoder().encode(m ? godotStyleBox('res://icons/icons.png', x, y, c.width, c.height, m) : godotAtlasTexture('res://icons/icons.png', x, y, c.width, c.height))
    })
    files['icons.png'] = await canvasBytes(sheet)
    await saveBinaryFile({ title: 'Export for Godot', defaultName: 'icons Godot.zip', bytes: zipSync(files), filter: { name: 'ZIP', extensions: ['zip'] } })
  }

  const saveSvg = () =>
    boards.length > 1
      ? saveBinaryFile({ title: 'Save SVG files', defaultName: `${safeFileName(title, 'Vector')} SVG.zip`, bytes: zipSync(Object.fromEntries(boards.map((b) => [`${boardName(b)}.svg`, new TextEncoder().encode(toSvg(d, lib.data, b))]))), filter: { name: 'ZIP', extensions: ['zip'] } })
      : saveTextFile({ title: 'Save SVG', defaultName: `${safeFileName(title, 'Vector')}.svg`, text: toSvg(d, lib.data), filter: { name: 'SVG', extensions: ['svg'] } })

  // ---------- more drawings in this file ----------

  const addBoard = () => update((x) => ({ ...x, boards: [...(x.boards ?? []), { id: newId(), name: `Drawing ${(x.boards?.length ?? 0) + 2}`, ...nextBoardSpot(x) }] }))
  const renameBoard = (id: string, name: string) => tweak((x) => ({ ...x, boards: x.boards?.map((b) => (b.id === id ? { ...b, name } : b)) }))
  /** The drawing goes; what was drawn on it stays where it is. */
  const removeBoard = (id: string) => update((x) => ({ ...x, boards: x.boards?.filter((b) => b.id !== id) }))
  const hasStates = (d.boards ?? []).some((b) => b.mode)
  /** Hover, pressed and disabled drawings with changed copies of the first drawing. */
  const makeStates = () => {
    const api = apiRef.current
    const { width: w, height: h } = d.artboard
    const items = d.scene.nodes.filter((n) => {
      const b = api?.getWorldBounds(n.id)
      return b && onBoard({ x: 0, y: 0 }, w, h, { x: b.x + b.width / 2, y: b.y + b.height / 2 })
    })
    update((x) => {
      let next = x
      for (const mode of ['hover', 'pressed', 'disabled'] as const) {
        const b: Board = { id: newId(), name: STATE_NAMES[mode], mode, ...nextBoardSpot(next) }
        next = { ...next, boards: [...(next.boards ?? []), b], scene: copyForState(next.scene, items, b, h) }
      }
      return next
    })
  }
  const setSlice = (p: Partial<Slice> | null) => update((x) => ({ ...x, slice: p ? { ...(x.slice ?? { left: 0, top: 0, right: 0, bottom: 0 }), ...p } : undefined }))

  const setArt = (p: Partial<VectorDoc['artboard']>) => tweak((x) => ({ ...x, artboard: { ...x.artboard, ...p } }))

  const v = canvas.viewport
  const s = v.scale
  const gs = gridSizeOf(d)
  const guides = d.guides ?? []

  const overlay = (api: CanvasApi<VectorNode>, shown: Scene<VectorNode>) => {
    const ed = editId ? shown.nodes.find((n): n is PathNode => n.id === editId && n.kind === 'vpath') : undefined
    return (
      <>
        <div className="vec-artboard" style={{ width: d.artboard.width, height: d.artboard.height, boxShadow: `0 0 0 ${1.5 / s}px var(--accent)` }} />
        {(d.boards ?? []).map((b) => (
          <div key={b.id} className="vec-artboard" style={{ left: b.x, top: b.y, width: d.artboard.width, height: d.artboard.height, boxShadow: `0 0 0 ${1 / s}px var(--accent)` }}>
            <span className="vec-board-name" style={{ fontSize: 12 / s, top: -18 / s }}>
              {b.name}
            </span>
          </div>
        ))}
        {d.slice && (
          <svg className="vec-overlay" aria-hidden>
            {[
              [d.slice.left, 0, d.slice.left, d.artboard.height],
              [d.artboard.width - d.slice.right, 0, d.artboard.width - d.slice.right, d.artboard.height],
              [0, d.slice.top, d.artboard.width, d.slice.top],
              [0, d.artboard.height - d.slice.bottom, d.artboard.width, d.artboard.height - d.slice.bottom],
            ].map(([x1, y1, x2, y2], i) => (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--accent)" strokeWidth={1 / s} strokeDasharray={`${4 / s} ${3 / s}`} />
            ))}
          </svg>
        )}
        {gridShown && gs * s >= 4 && (
          <div
            className="vec-grid"
            style={{ width: d.artboard.width, height: d.artboard.height, backgroundSize: `${gs}px ${gs}px`, backgroundImage: `linear-gradient(to right, var(--vec-grid) ${1 / s}px, transparent ${1 / s}px), linear-gradient(to bottom, var(--vec-grid) ${1 / s}px, transparent ${1 / s}px)` }}
          />
        )}
        {tool === 'gradient' &&
          shown.nodes
            .filter((n): n is PaintNode => isPaint(n) && !!n.fill2Color && canvas.selection.includes(n.id))
            .map((n) => {
              const g = gradientGeometry(n, n.width, n.height)
              const m = nodeMatrix(n)
              const a = applyMatrix(m, [g.start.x, g.start.y])
              const b = n.gradRadial && !n.gradLine ? applyMatrix(m, [g.centre.x + g.radius, g.centre.y]) : applyMatrix(m, [g.end.x, g.end.y])
              return (
                <svg key={n.id} className="vec-overlay" aria-hidden>
                  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--accent)" strokeWidth={1.5 / s} />
                  <circle cx={a[0]} cy={a[1]} r={5 / s} fill={n.fillColor} stroke="var(--accent)" strokeWidth={1.5 / s} />
                  <circle cx={b[0]} cy={b[1]} r={5 / s} fill={n.fill2Color === 'transparent' ? 'var(--bg)' : n.fill2Color} stroke="var(--accent)" strokeWidth={1.5 / s} />
                </svg>
              )
            })}
        {d.symmetry && <SymmetryLines r={d.symmetry} cx={d.artboard.width / 2} cy={d.artboard.height / 2} scale={s} />}
        {!d.symmetry && repeatOf && <SymmetryLines r={repeatOf} cx={repeatOf.cx} cy={repeatOf.cy} scale={s} />}
        {ed && <PointsOverlay node={ed} picks={picks} scale={api.viewport.scale} />}
      </>
    )
  }
  // The drawing's background sits behind the shapes, as the canvas background moved and zoomed with the view.
  const artStyle = {
    '--vec-bg': d.artboard.bgColor ?? 'color-mix(in srgb, var(--text) 9%, var(--bg))',
    '--vec-x': `${v.x}px`,
    '--vec-y': `${v.y}px`,
    '--vec-w': `${d.artboard.width * v.scale}px`,
    '--vec-h': `${d.artboard.height * v.scale}px`,
  } as React.CSSProperties
  const sliders = firstShape ? SHAPE_SLIDERS[firstShape.shapeId] : null
  const defaults = firstShape ? SHAPE_DEFAULTS[firstShape.shapeId] : {}
  const effect = lookNow.shadow ? (lookNow.glow ? 'glow' : 'shadow') : 'none'
  const pickedAnchor = editing && picked ? editing.paths[picked.sp]?.anchors[picked.i] : undefined
  const one = sel.length === 1 ? first : undefined
  const fonts = systemFonts()
  const st = strokeStyle(lookNow)
  const lineTools = tool === 'line' || tool === 'pen' || tool === 'pencil'
  const openLines = sel.length ? paints.some((n) => n.kind === 'vpath' && hasOpenLine(n.paths)) : true
  const closedOnly = sel.length > 0 && paints.length > 0 && paints.every((n) => n.kind === 'vshape' || n.paths.every((p) => p.closed))

  // Snap lines in screen pixels, on whole pixels: one sharp solid line at any zoom (drawn in the zoomed drawing they blur).
  const px = (w: number, o: number) => Math.round(w * s + o) + 0.5
  const snapLines = snapUi?.guides ?? []
  // Guides too: sharp lines in screen pixels, grabbed with the select tool.
  const guideTip = 'Guide: drag to move, drag onto the ruler to remove, double-click to type its place'
  const guideLayer = (guidesShown && guides.length > 0) || (pull && !pull.out) ? (
    <svg className="vec-snaplayer vec-guides" aria-hidden={!guidesShown} shapeRendering="crispEdges">
      {guidesShown &&
        guides.map((g) =>
          pull?.id === g.id ? null : g.axis === 'x' ? (
            <g key={g.id} onPointerDown={(e) => startGuide(e, 'x', g.id)} onDoubleClick={() => void typeGuide(g)}>
              <title>{guideTip}</title>
              <line x1={px(g.at, v.x)} x2={px(g.at, v.x)} y1={0} y2="100%" />
              <line className="vec-guide-hit" x1={px(g.at, v.x)} x2={px(g.at, v.x)} y1={0} y2="100%" />
            </g>
          ) : (
            <g key={g.id} onPointerDown={(e) => startGuide(e, 'y', g.id)} onDoubleClick={() => void typeGuide(g)}>
              <title>{guideTip}</title>
              <line y1={px(g.at, v.y)} y2={px(g.at, v.y)} x1={0} x2="100%" />
              <line className="vec-guide-hit" y1={px(g.at, v.y)} y2={px(g.at, v.y)} x1={0} x2="100%" />
            </g>
          ),
        )}
      {pull && !pull.out && (pull.axis === 'x' ? <line x1={px(pull.at, v.x)} x2={px(pull.at, v.x)} y1={0} y2="100%" /> : <line y1={px(pull.at, v.y)} y2={px(pull.at, v.y)} x1={0} x2="100%" />)}
    </svg>
  ) : null
  const snapLayer = (snapLines.length > 0 || snapUi?.label) && (
    <svg className="vec-snaplayer" aria-hidden shapeRendering="crispEdges">
      {snapLines.map((g, i) => {
        if (g.gap) {
          const at = px(g.gap.at, g.gap.axis === 'x' ? v.y : v.x)
          const [a, b] = g.gap.axis === 'x' ? [px(g.gap.from, v.x), px(g.gap.to, v.x)] : [px(g.gap.from, v.y), px(g.gap.to, v.y)]
          return g.gap.axis === 'x' ? (
            <g key={i}>
              <line x1={a} x2={b} y1={at} y2={at} />
              <line x1={a} x2={a} y1={at - 5} y2={at + 5} />
              <line x1={b} x2={b} y1={at - 5} y2={at + 5} />
            </g>
          ) : (
            <g key={i}>
              <line y1={a} y2={b} x1={at} x2={at} />
              <line y1={a} y2={a} x1={at - 5} x2={at + 5} />
              <line y1={b} y2={b} x1={at - 5} x2={at + 5} />
            </g>
          )
        }
        return g.x !== undefined ? <line key={i} x1={px(g.x, v.x)} x2={px(g.x, v.x)} y1={0} y2="100%" /> : <line key={i} y1={px(g.y!, v.y)} y2={px(g.y!, v.y)} x1={0} x2="100%" />
      })}
      {snapUi?.label && snapUi.at && (
        <foreignObject x={Math.round(snapUi.at[0] * s + v.x) + 10} y={Math.round(snapUi.at[1] * s + v.y) + 10} width={160} height={24}>
          <span className="vec-snap-label">{snapUi.label}</span>
        </foreignObject>
      )}
    </svg>
  )

  // ---------- the bar over the selection ----------

  const selBox = (() => {
    const api = apiRef.current
    if (!api || editing || !sel.length || (tool !== 'select' && tool !== 'builder')) return null
    return unionBox(selIds.map((id) => api.getWorldBounds(id)).filter((b): b is Rect => !!b))
  })()
  const editBox = (() => {
    const api = apiRef.current
    return api && editing ? api.getWorldBounds(editing.id) : null
  })()
  const barAt = (b: Rect) => {
    const el = boxRef.current
    const w = el?.clientWidth ?? 800
    const top = b.y * s + v.y
    return { left: Math.max(8, Math.min(w - 380, b.x * s + v.x)), top: top > 56 ? top - 48 : b.y * s + v.y + b.height * s + 10 }
  }
  const stop = (e: React.PointerEvent) => e.stopPropagation()

  const joinable = paints.filter((n): n is PathNode => n.kind === 'vpath' && hasOpenLine(n.paths))
  /** Puts the picked lines into the first one (in its own space) and joins their closest ends. */
  const joinLines = () => {
    const [first, ...rest] = joinable
    if (!first) return
    const back = invertMatrix(nodeMatrix(first))
    const all = [first, ...rest].flatMap((n) => {
      const m = nodeMatrix(n)
      return mapPaths(n.paths, (p) => applyMatrix(back, applyMatrix(m, p)))
    })
    const joined = joinEnds(all, 2 / (apiRef.current?.viewport.scale ?? 1))
    if (!joined) return
    setScene((sc) => deleteNodes(updateNodes(sc, [first.id], (n) => withPaths(n as PathNode, joined)), rest.map((n) => n.id)))
    canvas.setSelection([first.id])
  }
  const selectionBar = selBox && (
    <div className="vec-actionbar" style={barAt(selBox)} onPointerDown={stop} role="toolbar" aria-label="What to do with the selection">
      {paints.length >= 2 &&
        COMBINE.map((c) => (
          <button key={c.mode} className="vec-tool" title={`${c.label}: ${c.hint} (${c.pro})`} aria-label={c.label} onClick={() => doCombine(c.mode)}>
            <CombineIcon mode={c.mode} size={20} />
          </button>
        ))}
      {paints.length === 1 && (
        <button className="btn vec-small-btn" title="Turn it into points you can drag (A)" onClick={() => editPoints(paints[0].id)} {...keyHint(keysOf('vector.points')[0])}>
          <Spline size={14} /> Edit points
        </button>
      )}
      {joinable.length >= 2 && (
        <button className="btn vec-small-btn" title="Join the closest ends of these lines into one line" onClick={joinLines}>
          Join lines
        </button>
      )}
      {paints.some((n) => n.kind === 'vpath' && n.from?.length) && (
        <button className="btn vec-small-btn" title="Get the shapes back that this was combined from" onClick={takeApart}>
          Take apart
        </button>
      )}
      {paints.some((n) => n.strokeWidth && n.strokeColor) && (
        <button className="btn vec-small-btn" title="Turn the outline (with its ends) into a shape of its own (Outline stroke)" onClick={outlineToShape}>
          Outline to shape
        </button>
      )}
      {paints.length >= 1 && sel.length >= 2 && !framesHere.size && (
        <button className="btn vec-small-btn" title="Show the others only inside the top shape (Clipping mask)" onClick={putInside}>
          <SquareDashed size={14} /> Put inside
        </button>
      )}
      {framesHere.size > 0 && (
        <button className="btn vec-small-btn" title="Take everything out of its frame; the frame shows again" onClick={takeOut}>
          Take out
        </button>
      )}
      {sel.length >= 2 && !grouped && (
        <button className="vec-tool" title="Group (Ctrl+G): move and pick them as one" aria-label="Group" onClick={group}>
          <GroupIcon size={16} />
        </button>
      )}
      {grouped && (
        <button className="vec-tool" title="Ungroup (Ctrl+Shift+G)" aria-label="Ungroup" onClick={ungroup}>
          <Ungroup size={16} />
        </button>
      )}
      {thisInst && (
        <button className="btn vec-small-btn" title="Change the symbol; every drawing that uses it changes too" onClick={() => openSymbol(thisInst, true)}>
          Edit the symbol
        </button>
      )}
      {repeatOf && (
        <button className="btn vec-small-btn" title="The copies become normal shapes you can change one by one" onClick={makeSeparate}>
          <Unlink size={14} /> Make separate
        </button>
      )}
      <button className="vec-tool" title="Mirror left to right" aria-label="Mirror left to right" onClick={() => flip('x')}>
        <FlipHorizontal2 size={16} />
      </button>
      <button className="vec-tool" title="Mirror top to bottom" aria-label="Mirror top to bottom" onClick={() => flip('y')}>
        <FlipVertical2 size={16} />
      </button>
      <button className="vec-tool" title="Copy (Ctrl+C)" aria-label="Copy" onClick={copy}>
        <Copy size={16} />
      </button>
      <button className="vec-tool" title="Delete (Del)" aria-label="Delete" onClick={remove}>
        <Trash2 size={16} />
      </button>
    </div>
  )

  /** Changes the points of the shape being edited (one undo step). */
  const editPaths = (fn: (paths: SubPath[]) => SubPath[] | null, keepPicks = false) => {
    if (!editing) return
    const paths = fn(editing.paths)
    if (!paths) return
    if (!keepPicks) setPicked(null)
    setScene((sc) => (paths.length ? updateNodes(sc, [editing.id], (n) => withPaths(n as PathNode, paths)) : deleteNodes(sc, [editing.id])))
  }
  const simplify = (paths: SubPath[]) =>
    paths.flatMap((s) => {
      const pts = samplePath(s, 10)
      if (pts.length < 3) return [s]
      try {
        // About a 400th of the shape's size: fewer points, the look barely changes.
        return fitCurve(pts, s.closed, Math.max(0.5, Math.hypot(editBox?.width ?? 100, editBox?.height ?? 100) / 400))?.paths ?? [s]
      } catch {
        return [s]
      }
    })
  const openEnd = editing ? editing.paths.some((p) => !p.closed && p.anchors.length > 1) : false
  const pointsBar = editing && editBox && (
    <div className="vec-actionbar" style={barAt(editBox)} onPointerDown={stop} role="toolbar" aria-label="Editing points">
      <span className="vec-bar-hint" title="Drag a point or its handles. Click the outline to add a point. Shift-click or drag a box to pick several. Alt-drag a handle for a sharp bend. Shift keeps handles at angle steps.">
        {picks.length > 1 ? `${picks.length} points` : 'Editing points'}
      </span>
      {picks.length > 1 ? (
        <span className="vec-align" role="group" aria-label="Line up the picked points">
          {(
            [
              ['left', AlignStartVertical, 'Line up left'],
              ['hcentre', AlignCenterVertical, 'Line up in the centre'],
              ['right', AlignEndVertical, 'Line up right'],
              ['top', AlignStartHorizontal, 'Line up at the top'],
              ['vcentre', AlignCenterHorizontal, 'Line up in the middle'],
              ['bottom', AlignEndHorizontal, 'Line up at the bottom'],
            ] as const
          ).map(([how, Icon, label]) => (
            <button key={how} className="vec-tool" title={label} aria-label={label} onClick={() => editPaths((p) => alignPoints(p, picks, how), true)}>
              <Icon size={15} />
            </button>
          ))}
        </span>
      ) : (
        <>
          <button className="btn vec-small-btn" disabled={!pickedAnchor} onClick={() => picked && editPaths((p) => toggleSmooth(p, picked.sp, picked.i), true)}>
            {pickedAnchor?.kind === 'Smooth' || pickedAnchor?.in || pickedAnchor?.out ? 'Make it a corner' : 'Make it smooth'}
          </button>
          <button className="btn vec-small-btn" disabled={!pickedAnchor} title="Turn this sharp corner into a curve" onClick={() => picked && editPaths((p) => roundCorner(p, picked.sp, picked.i, roundBy))}>
            Round it
          </button>
          <button className="btn vec-small-btn" disabled={!pickedAnchor} title="Cut the line in two at this point (a closed shape opens here)" onClick={() => picked && editPaths((p) => cutAt(p, picked.sp, picked.i))}>
            <Scissors size={14} /> Cut here
          </button>
        </>
      )}
      <button className="btn vec-small-btn" disabled={!picks.length} onClick={() => editPaths((p) => [...picks].sort((a, b) => b.sp - a.sp || b.i - a.i).reduce((acc, q) => removeAnchor(acc, q.sp, q.i), p))}>
        {picks.length > 1 ? 'Delete points' : 'Delete point'}
      </button>
      <MenuButton label="More point changes" icon={<MoreHorizontal size={16} />} text="More" open={menu === 'points'} onOpen={(o) => setMenu(o ? 'points' : null)}>
        <div className="vec-menu-list">
          <Slider label="Roundness" value={roundBy} min={1} max={100} unit=" px" onChange={setRoundBy} />
          <button className="vec-menu-item" onClick={() => editPaths((p) => roundAll(p, roundBy))} title="Every sharp corner becomes a curve">
            Round every corner
          </button>
          <button className="vec-menu-item" onClick={() => editPaths(smoothAll)} title="Every point gets soft handles">
            Smooth every point
          </button>
          <button className="vec-menu-item" onClick={() => editPaths(simplify)} title="Fewer points, nearly the same shape (handy after drawing by hand)">
            Fewer points
          </button>
          <button className="vec-menu-item" onClick={() => editPaths(reversePaths)} title="Start and end swap, so line ends and arrows swap too">
            Turn the direction around
          </button>
          <button className="vec-menu-item" disabled={!openEnd} onClick={() => editPaths((p) => joinEnds(p, 2 / (apiRef.current?.viewport.scale ?? 1)))} title="Joins the two closest open ends; a single open line gets closed">
            Join the ends
          </button>
          <button
            className="vec-menu-item"
            title="Open the shape at the picked point, or close an open line"
            onClick={() => editPaths((paths) => paths.map((p, k) => (k === (picked?.sp ?? 0) ? { ...p, closed: !p.closed, anchors: p.closed && picked ? [...p.anchors.slice(picked.i), ...p.anchors.slice(0, picked.i)] : p.anchors } : p)), true)}
          >
            {editing.paths[picked?.sp ?? 0]?.closed ? 'Open the shape' : 'Close the line'}
          </button>
        </div>
      </MenuButton>
      <button className="btn btn-primary vec-small-btn" onClick={() => editPoints(null)}>
        Done
      </button>
    </div>
  )

  // ---------- side panel: Look ----------

  const setEnds = (p: Look) => patch(() => p, undefined, true)
  const lookTab = (
    <>
      {tool === 'shape' && (
        <section className="vec-section">
          <h3>Shapes</h3>
          <div className="vec-shape-grid">
            {SHAPES.map((k) => (
              <button key={k} className={`vec-shape-btn${kind === k ? ' active' : ''}`} title={`${SHAPE_LABEL[k]}: drag on the drawing, or click to place one`} onClick={() => pickShape(k)}>
                <ShapeIcon shapeId={k} />
                <span>{SHAPE_LABEL[k]}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {tool === 'pencil' && (
        <section className="vec-section">
          <Slider label="Smoothing" value={smooth} min={0} max={100} onChange={setSmooth} unit=" %" />
        </section>
      )}
      <section className="vec-section">
        {!sel.length && <p className="vec-muted vec-small">{T.nothing}</p>}
        <div className="vec-looks" role="group" aria-label={T.looks}>
          {LOOKS.map((l) => (
            <button key={l.id} className="btn vec-look-btn" title={l.hint} onClick={() => patch((n) => l.apply(n, d.artboard), undefined, true)}>
              {l.label}
            </button>
          ))}
        </div>
      </section>
      <section className="vec-section">
        <div className="vec-row">
          <h3>{T.fill}</h3>
          <ColourButton label={T.fill} value={lookNow.fillColor} allowNone onPick={(c) => patch(() => ({ fillColor: c ?? 'transparent' }), () => ({ textColor: c ?? OUTLINE_DARK }))} />
        </div>
        {(!first || isPaint(first)) && <GradientEditor look={lookNow} onPatch={(p, u) => patch(p, undefined, u)} />}
      </section>
      {(!first || isPaint(first)) && (
        <section className="vec-section">
          <div className="vec-row">
            <h3>{T.outline}</h3>
            <ColourButton label="Outline colour" value={lookNow.strokeColor} onPick={(c) => patch((n) => ({ strokeColor: c, strokeWidth: n.strokeWidth || Math.max(2, Math.round(maxStroke / 4)) }))} />
          </div>
          <Slider label="Width" value={lookNow.strokeWidth ?? 0} min={0} max={maxStroke} step={0.5} onChange={(val) => patch((n) => ({ strokeWidth: val, strokeColor: n.strokeColor ?? OUTLINE_DARK }))} unit=" px" />
          {(!!lookNow.strokeWidth || lineTools) && (
            <>
              {!openLines || closedOnly || !sel.length ? (
                <div className="vec-field">
                  <span>Where</span>
                  <Seg<StrokeAlign>
                    label="Where the outline sits"
                    value={st.align}
                    onPick={(a) => patch(() => ({ strokeAlign: a }), undefined, true)}
                    options={[
                      { id: 'middle', label: 'Middle', title: 'Half inside, half outside (Centre)' },
                      { id: 'inside', label: 'Inside', title: 'Never bigger than the shape (Inside)' },
                      { id: 'outside', label: 'Outside', title: 'Around the shape, the shape stays whole (Outside)' },
                    ]}
                  />
                </div>
              ) : null}
              <div className="vec-field">
                <span>Corners</span>
                <Seg<LineJoin>
                  label="Corners"
                  value={st.join}
                  onPick={(j) => patch(() => ({ lineJoin: j, strokeSharp: undefined }), undefined, true)}
                  options={[
                    { id: 'round', label: 'Round', title: 'Round corners (Round join)' },
                    { id: 'sharp', label: 'Sharp', title: 'Pointed corners (Miter join)' },
                    { id: 'cut', label: 'Cut off', title: 'Flat-cut corners (Bevel join)' },
                  ]}
                />
              </div>
              <div className="vec-field">
                <span>Pattern</span>
                <Seg<DashKind>
                  label="Pattern"
                  value={st.dash}
                  onPick={(k) => patch(() => ({ dash: k, strokeDash: undefined }), undefined, true)}
                  options={[
                    { id: 'solid', label: 'Solid' },
                    { id: 'dash', label: 'Dashes' },
                    { id: 'dot', label: 'Dots' },
                    { id: 'dashdot', label: 'Dash-dot' },
                  ]}
                />
              </div>
              {st.dash !== 'solid' && <Slider label="Dash and gap length" value={Math.round((lookNow.dashScale ?? 1) * 100)} min={30} max={400} step={10} onChange={(val) => patch(() => ({ dashScale: val / 100 }))} unit=" %" />}
            </>
          )}
        </section>
      )}
      {(!first || isPaint(first)) && openLines && (lineTools || sel.length > 0 || !!lookNow.strokeWidth) && (
        <section className="vec-section">
          <div className="vec-row">
            <h3>Line ends</h3>
            <button className="btn vec-small-btn" title="Swap the start and the end" onClick={() => setEnds({ startEnd: st.endEnd, endEnd: st.startEnd })}>
              <ArrowLeftRight size={13} /> Swap
            </button>
          </div>
          <div className="vec-field">
            <span>Start</span>
            <div className="vec-ends" role="radiogroup" aria-label="Start of the line">
              {END_KINDS.map((k) => (
                <button key={k.id} role="radio" aria-checked={st.startEnd === k.id} className={st.startEnd === k.id ? 'on' : ''} title={`Start: ${k.label}`} onClick={() => setEnds({ startEnd: k.id as EndKind })}>
                  <EndIcon kind={k.id} start />
                </button>
              ))}
            </div>
          </div>
          <div className="vec-field">
            <span>End</span>
            <div className="vec-ends" role="radiogroup" aria-label="End of the line">
              {END_KINDS.map((k) => (
                <button key={k.id} role="radio" aria-checked={st.endEnd === k.id} className={st.endEnd === k.id ? 'on' : ''} title={`End: ${k.label}`} onClick={() => setEnds({ endEnd: k.id as EndKind })}>
                  <EndIcon kind={k.id} />
                </button>
              ))}
            </div>
          </div>
          {(st.startEnd !== 'none' || st.endEnd !== 'none') && <Slider label="End size" value={Math.round((lookNow.endSize ?? 1) * 100)} min={40} max={400} step={10} onChange={(val) => patch(() => ({ endSize: val / 100 }))} unit=" %" />}
          <div className="vec-field">
            <span>Line tips</span>
            <Seg<LineCap>
              label="Line tips"
              value={st.cap}
              onPick={(c) => patch(() => ({ lineCap: c, strokeSharp: undefined }), undefined, true)}
              options={[
                { id: 'round', label: 'Round', title: 'Rounded tips (Round cap)' },
                { id: 'flat', label: 'Flat', title: 'Stops right at the end (Butt cap)' },
                { id: 'square', label: 'Square', title: 'A little past the end, square (Projecting cap)' },
              ]}
            />
          </div>
          <div className="vec-field">
            <span>Thinner towards</span>
            <Seg<Taper>
              label="Thinner towards"
              value={st.taper}
              onPick={(t) => patch(() => ({ taper: t }), undefined, true)}
              options={[
                { id: 'none', label: 'No' },
                { id: 'start', label: 'Start' },
                { id: 'end', label: 'End' },
                { id: 'both', label: 'Both' },
              ]}
            />
          </div>
        </section>
      )}
      {firstShape && sliders && (sliders.corner || sliders.sides || sliders.inner) && (
        <section className="vec-section">
          <h3>{SHAPE_LABEL[firstShape.shapeId]}</h3>
          {sliders.corner && <Slider label={T.corner} value={firstShape.corner ?? defaults.corner ?? 0} min={0} max={100} onChange={(val) => tweak((x) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (n.kind === 'vshape' && n.shapeId === firstShape.shapeId ? { ...n, corner: val } : n)) }))} unit=" %" />}
          {sliders.sides && <Slider label={sliders.sides.label} value={firstShape.sides ?? defaults.sides ?? 5} min={sliders.sides.min} max={sliders.sides.max} onChange={(val) => tweak((x) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (n.kind === 'vshape' && n.shapeId === firstShape.shapeId ? { ...n, sides: val } : n)) }))} />}
          {sliders.inner && <Slider label={sliders.inner} value={firstShape.inner ?? defaults.inner ?? 50} min={5} max={95} onChange={(val) => tweak((x) => ({ ...x, scene: updateNodes(x.scene, selIds, (n) => (n.kind === 'vshape' && n.shapeId === firstShape.shapeId ? { ...n, inner: val } : n)) }))} unit=" %" />}
        </section>
      )}
      {texts.length > 0 && (
        <section className="vec-section">
          <h3>Text</h3>
          <label className="vec-row">
            <span>Font</span>
            <select className="input" value={texts[0].fontFamily ?? 'Lexend Deca'} onChange={(e) => patch(() => ({}), () => ({ fontFamily: e.target.value }), true)}>
              {fonts.map((f) => (
                <option key={f} value={f} style={{ fontFamily: `'${f}'` }}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <Slider label="Size" value={texts[0].fontSize} min={6} max={Math.max(48, Math.round(d.artboard.height / 2))} onChange={(val) => patch(() => ({}), () => ({ fontSize: val }))} unit=" px" />
          <div className="vec-row vec-wrap">
            <button className={`btn${texts[0].bold ? ' btn-primary' : ''}`} aria-pressed={!!texts[0].bold} onClick={() => patch(() => ({}), (n) => ({ bold: !n.bold }), true)}>
              <b>B</b>
            </button>
            <button className={`btn${texts[0].italic ? ' btn-primary' : ''}`} aria-pressed={!!texts[0].italic} onClick={() => patch(() => ({}), (n) => ({ italic: !n.italic }), true)}>
              <i>I</i>
            </button>
            {(['left', 'center', 'right'] as const).map((a) => (
              <button key={a} className={`btn${(texts[0].align ?? 'left') === a ? ' btn-primary' : ''}`} onClick={() => patch(() => ({}), () => ({ align: a, autoWidth: undefined }), true)}>
                {a === 'left' ? 'Left' : a === 'center' ? 'Centre' : 'Right'}
              </button>
            ))}
          </div>
        </section>
      )}
      {(!first || isPaint(first)) && (
        <details className="vec-section" open={effect !== 'none'}>
          <summary>Shadow and glow</summary>
          <Seg<'none' | 'shadow' | 'glow'>
            label="Effect"
            value={effect}
            onPick={(k) => patch(() => ({ shadow: k !== 'none', glow: k === 'glow' }), undefined, true)}
            options={[
              { id: 'none', label: 'None' },
              { id: 'shadow', label: 'Shadow' },
              { id: 'glow', label: 'Glow' },
            ]}
          />
          {effect !== 'none' && (
            <>
              <div className="vec-row">
                <span>{effect === 'glow' ? 'Glow colour' : 'Shadow colour'}</span>
                <ColourButton label="Effect colour" value={lookNow.shadowColor ?? (effect === 'glow' ? '#ffd43b' : '#000000')} onPick={(c) => patch(() => ({ shadowColor: c }))} />
              </div>
              <Slider label="Effect size" value={lookNow.shadowSize ?? 100} min={20} max={400} step={10} onChange={(val) => patch(() => ({ shadowSize: val }))} unit=" %" />
            </>
          )}
        </details>
      )}
      <section className="vec-section">
        <Slider label={T.opacity} value={Math.round((1 - (lookNow.opacity ?? 1)) * 100)} min={0} max={90} onChange={(val) => patch(() => ({ opacity: 1 - val / 100 }))} unit=" %" />
        {paints.length > 0 && (
          <div className="vec-row vec-wrap">
            <button className="btn" title="Remember this look" onClick={() => setCopiedLook(lookOf(paints[0]))}>
              Copy look
            </button>
            <button className="btn" disabled={!copiedLook} title="Give the selected shapes the remembered look" onClick={() => copiedLook && patch(() => copiedLook, undefined, true)}>
              Paste look
            </button>
          </div>
        )}
      </section>
    </>
  )

  // ---------- side panel: Place ----------

  const placeTab = (
    <>
      {!sel.length && <p className="vec-muted vec-small vec-pad">Select something to place it exactly, line it up or mirror it.</p>}
      {sel.length > 0 && (
        <section className="vec-section">
          {one && (
            <div className="vec-row vec-wrap">
              <NumBox label="X" value={one.x} onSet={(x) => setGeom({ x })} />
              <NumBox label="Y" value={one.y} onSet={(y) => setGeom({ y })} />
              {'width' in one && <NumBox label="W" value={one.width} onSet={(width) => setGeom({ width })} />}
              {one.kind !== 'text' && <NumBox label="H" value={one.height} onSet={(height) => setGeom({ height })} />}
              <NumBox label="°" title="Turn (degrees)" value={one.rotation ?? 0} onSet={(rotation) => setGeom({ rotation })} />
            </div>
          )}
          <h3>{sel.length === 1 ? 'Line up with the drawing' : 'Line up with each other'}</h3>
          <div className="vec-align" role="group" aria-label={sel.length === 1 ? 'Line up with the drawing' : 'Line up with each other'}>
            {(
              [
                ['left', AlignStartVertical, 'Left'],
                ['hcentre', AlignCenterVertical, 'Centre'],
                ['right', AlignEndVertical, 'Right'],
                ['top', AlignStartHorizontal, 'Top'],
                ['vcentre', AlignCenterHorizontal, 'Middle'],
                ['bottom', AlignEndHorizontal, 'Bottom'],
              ] as const
            ).map(([how, Icon, label]) => (
              <button key={how} className="vec-tool" title={`${label} ${sel.length === 1 ? 'of the drawing' : '(line up with each other)'}`} aria-label={label} onClick={() => align(how)}>
                <Icon size={16} />
              </button>
            ))}
            <button className="vec-tool" disabled={sel.length < 3} title="Same gaps left to right" aria-label="Spread out across" onClick={() => spread('x')}>
              <AlignHorizontalSpaceAround size={16} />
            </button>
            <button className="vec-tool" disabled={sel.length < 3} title="Same gaps top to bottom" aria-label="Spread out down" onClick={() => spread('y')}>
              <AlignVerticalSpaceAround size={16} />
            </button>
          </div>
          {repeatSection}
          <h3>Flip and group</h3>
          <div className="vec-row vec-wrap">
            <button className="btn" onClick={() => flip('x')}>
              <FlipHorizontal2 size={14} /> Left to right
            </button>
            <button className="btn" onClick={() => flip('y')}>
              <FlipVertical2 size={14} /> Top to bottom
            </button>
            <button className="btn" disabled={sel.length < 2} title="Ctrl+G: move and pick them as one" onClick={group}>
              Group
            </button>
            {grouped && (
              <button className="btn" title="Ctrl+Shift+G" onClick={ungroup}>
                Ungroup
              </button>
            )}
            <button className="btn" title="Ctrl+C" onClick={copy}>
              Copy
            </button>
            <button className="btn" disabled={!clipboard.length} title="Ctrl+V" onClick={paste}>
              Paste
            </button>
          </div>
        </section>
      )}
      {symbolSection}
    </>
  )

  // Small pictures in the layers list: the layer on the whole drawing, each item fitted into its own box.
  const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const shownLayers = d.scene.layers.map((l) => ({ ...l, hidden: false }))
  const itemThumb = (n: VectorNode) => {
    const hit = thumbs.current.get(n)
    if (hit) return hit
    const b = apiRef.current?.getWorldBounds(n.id)
    if (!b) return undefined
    const pad = (isPaint(n) ? (n.strokeWidth ?? 0) : 0) + 1
    const url = svgUrl(toSvg({ artboard: { width: Math.max(1, b.width + pad * 2), height: Math.max(1, b.height + pad * 2) }, scene: { ...d.scene, layers: shownLayers, nodes: [{ ...n, hidden: false, x: n.x - b.x + pad, y: n.y - b.y + pad }] } }, lib.data))
    thumbs.current.set(n, url)
    return url
  }
  const layerThumb = (id: string) => {
    let per = layerThumbs.current.get(d.scene)
    if (!per) layerThumbs.current.set(d.scene, (per = new Map()))
    let url = per.get(id)
    if (!url) {
      url = svgUrl(toSvg({ artboard: { width: d.artboard.width, height: d.artboard.height }, scene: { ...d.scene, layers: shownLayers.filter((l) => l.id === id), nodes: d.scene.nodes.filter((n) => n.layerId === id).map((n) => ({ ...n, hidden: false })) } }, lib.data))
      per.set(id, url)
    }
    return url
  }

  const layersPanel = (
    <LayersPanel
      doc={{ scene: d.scene as unknown as Scene<MoodNode> }}
      onChange={(r) => update((x) => ({ ...x, scene: r(x.scene as unknown as Scene<MoodNode>) as unknown as Scene<VectorNode> }))}
      selection={canvas.selection}
      onSelect={(ids, mode) => {
        const n = d.scene.nodes.find((x) => x.id === ids[0])
        if (n && n.layerId !== activeLayerId) canvas.setActiveLayerId(n.layerId)
        canvas.setSelection(mode === 'toggle' ? [...canvas.selection.filter((x) => !ids.includes(x)), ...ids.filter((x) => !canvas.selection.includes(x))] : ids)
      }}
      activeLayerId={activeLayerId}
      onActiveLayer={(id) => (canvas.setActiveLayerId(id), canvas.setSelection([]))}
      onClose={() => setLayersShown(false)}
      layerPreview={(l) => <img className="vec-thumb" src={layerThumb(l.id)} alt="" />}
      itemPreview={(n) => {
        const src = itemThumb(n as unknown as VectorNode)
        return src ? <img className="vec-thumb" src={src} alt="" /> : null
      }}
    />
  )

  const layersTab = layersFloat ? (
    <div className="vec-pad">
      <p className="vec-muted vec-small">The layers float over the drawing.</p>
      <button className="btn" onClick={() => (setLayersFloat(false), setLayersShown(true))}>
        <PanelRightClose size={14} /> Put them back here
      </button>
    </div>
  ) : (
    <div className="vec-layers">
      <div className="vec-row vec-pad">
        <span className="vec-muted vec-small">Layers and everything on them</span>
        <button className="vec-tool" title="Float the layers over the drawing" aria-label="Float the layers" onClick={() => (setLayersFloat(true), setLayersShown(true), setTab('look'))}>
          <PictureInPicture2 size={15} />
        </button>
      </div>
      {layersPanel}
    </div>
  )

  const TOOLS: { id: string; label: string; icon: ReactNode; keyId: string }[] = [
    { id: 'select', label: 'Select and move', icon: <MousePointer2 size={17} />, keyId: 'vector.select' },
    { id: 'line', label: 'Line: drag, or click corner to corner', icon: <Slash size={17} />, keyId: 'vector.line' },
    { id: 'pen', label: 'Pen: click for corners, drag for curves', icon: <PenTool size={17} />, keyId: 'vector.pen' },
    { id: 'pencil', label: 'Pencil: draw freely, it becomes smooth curves', icon: <Brush size={17} />, keyId: 'vector.pencil' },
    { id: 'points', label: 'Edit points', icon: <Spline size={17} />, keyId: 'vector.points' },
    { id: 'builder', label: 'Shape builder: drag across pieces to join them, Alt removes them', icon: <Combine size={17} />, keyId: 'vector.builder' },
    { id: 'text', label: 'Text', icon: <Type size={17} />, keyId: 'vector.text' },
    { id: 'gradient', label: 'Gradient: drag across a shape to set where its colours run', icon: <Blend size={17} />, keyId: 'vector.gradient' },
    { id: 'eyedropper', label: 'Eyedropper: click a shape to take its look', icon: <Pipette size={17} />, keyId: 'vector.eyedropper' },
    { id: 'hand', label: 'Hand: move the view (or hold Space)', icon: <Hand size={17} />, keyId: 'vector.hand' },
  ]
  const setTool = (id: string) => (id === 'points' && paints.length === 1 ? editPoints(paints[0].id) : canvas.setToolId(id))

  return (
    <div className="vec" ref={rootRef} onKeyDown={onKeyDown}>
      <div className="vec-topbar" onPointerDown={stop} role="toolbar" aria-label="Vector tools">
        <ToolBtn icon={TOOLS[0].icon} label={TOOLS[0].label} keyId={TOOLS[0].keyId} active={tool === 'select'} onClick={() => setTool('select')} />
        <MenuButton
          label={`Shapes: ${SHAPE_LABEL[kind]}`}
          icon={<ShapeIcon shapeId={kind} size={17} />}
          active={tool === 'shape'}
          onMain={() => setTool('shape')}
          open={menu === 'shapes'}
          onOpen={(o) => setMenu(o ? 'shapes' : null)}
          hint={keyHint(keysOf('vector.shape')[0])}
          wide
        >
          <p className="vec-muted vec-small">Pick a shape, then drag on the drawing (Shift keeps it even) or click to place one.</p>
          <div className="vec-shape-grid">
            {SHAPES.map((k) => (
              <button key={k} className={`vec-shape-btn${kind === k ? ' active' : ''}`} onClick={() => pickShape(k)}>
                <ShapeIcon shapeId={k} />
                <span>{SHAPE_LABEL[k]}</span>
              </button>
            ))}
          </div>
        </MenuButton>
        {TOOLS.slice(1).map((t) => (
          <ToolBtn key={t.id} icon={t.icon} label={t.label} keyId={t.keyId} active={tool === t.id} onClick={() => setTool(t.id)} />
        ))}
        <span className="vec-sep" />
        <ToolBtn icon={<Undo2 size={17} />} label="Undo" combo={keysOf('app.undo')[0]} disabled={!doc.canUndo} onClick={doc.undo} />
        <ToolBtn icon={<Redo2 size={17} />} label="Redo" combo={keysOf('app.redo')[0]} disabled={!doc.canRedo} onClick={doc.redo} />
        <span className="vec-sep" />
        <MenuButton label="Combine shapes" icon={<Combine size={17} />} text="Combine" open={menu === 'combine'} onOpen={(o) => setMenu(o ? 'combine' : null)} wide>
          {paints.length < 2 && <p className="vec-muted vec-small">Select two or more shapes (Shift-click) to combine them.</p>}
          <div className="vec-combine">
            {COMBINE.map((c) => (
              <button key={c.mode} className="vec-combine-btn" disabled={paints.length < 2} title={`${c.hint} (${c.pro})`} onClick={() => (doCombine(c.mode), setMenu(null))}>
                <CombineIcon mode={c.mode} />
                <span>{c.label}</span>
                <em>{c.pro}</em>
              </button>
            ))}
          </div>
          <div className="vec-row vec-wrap">
            <button className="btn" disabled={!paints.some((n) => n.kind === 'vpath' && n.from?.length)} title="Get the shapes back that this was combined from" onClick={takeApart}>
              Take apart
            </button>
            <button className="btn" disabled={!paints.some((n) => n.strokeWidth && n.strokeColor)} title="Turn the outline (with its ends) into a shape of its own (Outline stroke)" onClick={outlineToShape}>
              Outline to shape
            </button>
          </div>
          <Slider label="Grow or shrink by" value={grow} min={1} max={40} onChange={setGrow} unit=" px" />
          <div className="vec-row vec-wrap">
            <button className="btn" disabled={!paints.length} title="Make it bigger all around, keeping its form (Offset path)" onClick={() => growShrink(grow)}>
              Grow
            </button>
            <button className="btn" disabled={!paints.length} title="Make it smaller all around, keeping its form (Offset path)" onClick={() => growShrink(-grow)}>
              Shrink
            </button>
          </div>
        </MenuButton>
        <span className="vec-sep" />
        <MenuButton label={snapOn ? 'Snapping is on' : 'Snapping is off'} icon={<Magnet size={17} />} active={snapOn} onMain={toggleSnap} open={menu === 'snap'} onOpen={(o) => setMenu(o ? 'snap' : null)} hint={keyHint(keysOf('vector.snap')[0])} wide>
          <label className="vec-menu-row vec-menu-main">
            <input type="checkbox" checked={snapOn} onChange={toggleSnap} /> Snap to
          </label>
          {SNAP_ROWS.map((r) => (
            <label key={r.id} className={`vec-menu-row${snapOn ? '' : ' is-off'}`} title={r.hint}>
              <input type="checkbox" checked={r.id === 'pixels' ? crisp : snapTo[r.id]} onChange={(e) => setSnapKind(r.id, e.target.checked)} /> {r.label}
              {r.id === 'angles' && (
                <select className="input vec-mini" aria-label="Angle steps" value={prefs.angleStep} onChange={(e) => update((x) => ({ ...x, angleStep: Number(e.target.value) }))} onClick={(e) => e.stopPropagation()}>
                  {[5, 10, 15, 22.5, 30, 45, 90].map((a) => (
                    <option key={a} value={a}>
                      every {a}°
                    </option>
                  ))}
                </select>
              )}
              {r.id === 'grid' && (
                <input className="input vec-mini" type="number" min={1} max={512} aria-label="Grid size" title="Grid size (px)" value={gs} onChange={(e) => update((x) => ({ ...x, gridSize: Math.max(1, Math.min(512, Number(e.target.value) || 1)) }))} onClick={(e) => e.stopPropagation()} />
              )}
            </label>
          ))}
          <p className="vec-muted vec-small">Hold Ctrl while dragging to place something freely. Shift always keeps angle steps.</p>
          <div className="vec-row vec-wrap">
            <label>
              <input type="checkbox" checked={guidesShown} onChange={(e) => setGuidesShown(e.target.checked)} /> Show guides
            </label>
            <button className="btn vec-small-btn" disabled={!guides.length} onClick={() => update((x) => ({ ...x, guides: [] }))}>
              Remove all guides
            </button>
          </div>
        </MenuButton>
        <MenuButton
          label={d.symmetry ? 'Symmetry is on: what you draw gets mirrored copies' : 'Symmetry: mirror what you draw'}
          icon={<FlipHorizontal2 size={17} />}
          active={!!d.symmetry}
          onMain={() => setSymmetry(d.symmetry ? undefined : symKind)}
          open={menu === 'sym'}
          onOpen={(o) => setMenu(o ? 'sym' : null)}
          hint={keyHint(keysOf('vector.symmetry')[0])}
          wide
        >
          <p className="vec-muted vec-small">Everything you draw now gets live mirrored copies around the middle of the drawing. Change a shape and its copies follow.</p>
          <div className="vec-menu-list" role="radiogroup" aria-label="Symmetry">
            <button role="radio" aria-checked={!d.symmetry} className={`vec-menu-item${d.symmetry ? '' : ' on'}`} onClick={() => setSymmetry(undefined)}>
              Off
            </button>
            {REPEAT_KINDS.filter((k) => k.id !== 'grid').map((k) => (
              <button key={k.id} role="radio" aria-checked={d.symmetry?.kind === k.id} className={`vec-menu-item${d.symmetry?.kind === k.id ? ' on' : ''}`} title={k.title} onClick={() => setSymmetry(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
          {d.symmetry?.kind === 'around' && (
            <>
              <Slider label="How many" value={d.symmetry.count ?? 6} min={2} max={24} onChange={(v) => tweak((x) => ({ ...x, symmetry: x.symmetry && { ...x.symmetry, count: v } }))} />
              <label className="vec-menu-row">
                <input type="checkbox" checked={!!d.symmetry.mirror} onChange={(e) => update((x) => ({ ...x, symmetry: x.symmetry && { ...x.symmetry, mirror: e.target.checked } }))} /> Mirror each slice too (kaleidoscope)
              </label>
            </>
          )}
          <p className="vec-muted vec-small">Things you already drew keep their copies. To add copies to them, use Mirror and repeat in the Place tab.</p>
        </MenuButton>
        <ToolBtn icon={<Grid3x3 size={17} />} label="Show the grid" keyId="vector.grid" active={gridShown} onClick={() => setGridShown(!gridShown)} />
        <ToolBtn icon={<RulerIcon size={17} />} label="Show the rulers (drag out of them for guides)" keyId="vector.rulers" active={rulers} onClick={() => setRulers(!rulers)} />
        <span className="vec-sep" />
        <button className="vec-zoom" title="Fit the drawing in the view (zoom with the mouse wheel)" onClick={fitArt}>
          {Math.round(s * 100)}%
        </button>
        <span className="vec-sep" />
        <ToolBtn icon={<LayersIcon size={17} />} label={layersShown && (layersFloat || (sideOpen && tab === 'layers')) ? 'Layers (shown)' : 'Show the layers'} active={layersShown && (layersFloat || (sideOpen && tab === 'layers'))} onClick={() => (layersFloat ? setLayersShown(!layersShown) : sideOpen && tab === 'layers' ? setTab('look') : showLayers())} />
        <MenuButton label="Bring back lost panels" icon={<LocateFixed size={17} />} onMain={() => setMenu(menu === 'back' ? null : 'back')} open={menu === 'back'} onOpen={(o) => setMenu(o ? 'back' : null)}>
          <button className="vec-menu-item" onClick={() => (setSideOpen(true), setMenu(null))}>
            <PanelRightOpen size={14} /> The side panel
          </button>
          <button className="vec-menu-item" onClick={() => (setLayersFloat(true), setLayersShown(true), setLayersSpot({ x: Math.max(8, window.innerWidth - 330), y: 120 }), setMenu(null))}>
            <PictureInPicture2 size={14} /> Layers, floating at the top right
          </button>
          <button className="vec-menu-item" onClick={() => (setLayersFloat(false), setLayersShown(true), setSideOpen(true), setTab('layers'), setMenu(null))}>
            <PanelRightClose size={14} /> Layers, in the side panel
          </button>
          <button className="vec-menu-item" onClick={() => (setPreviewOpen(true), setMenu(null))}>
            <ChevronUp size={14} /> The game-size preview
          </button>
        </MenuButton>
        <ToolBtn icon={sideOpen ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />} label={sideOpen ? 'Hide the side panel' : 'Show the side panel'} keyId="vector.panel" active={sideOpen} onClick={() => setSideOpen(!sideOpen)} />
        <span className="vec-spacer" />
        <input
          ref={fileRef}
          type="file"
          accept=".svg,image/svg+xml"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void importFile(f)
          }}
        />
        <ToolBtn icon={<Frame size={17} />} label="Drawing: size, background, import SVG, start over" onClick={() => setDialog('drawing')} />
        <button className="btn btn-primary vec-bar-btn" title="PNG sizes, SVG, Godot, send to other tools" onClick={() => setDialog('export')}>
          <Download size={14} /> Save as…
        </button>
      </div>

      <div className="vec-body">
        <div className="vec-main">
          <div className={`vec-stage${rulers ? ' with-rulers' : ''}`}>
            {rulers && (
              <>
                <span className="vec-ruler-corner" />
                <Ruler axis="x" offset={v.x} scale={s} length={boxRef.current?.clientWidth ?? 2000} onPull={(e) => startGuide(e, 'y', null)} />
                <Ruler axis="y" offset={v.y} scale={s} length={boxRef.current?.clientHeight ?? 2000} onPull={(e) => startGuide(e, 'x', null)} />
              </>
            )}
            <div className={`vec-canvas${tool === 'select' ? ' guides-live' : ''}`} ref={boxRef} style={artStyle}>
              <CanvasEditor<VectorNode>
                scene={canvasScene ?? d.scene}
                onChange={onCanvasChange}
                onUndo={doc.undo}
                onRedo={doc.redo}
                canUndo={doc.canUndo}
                canRedo={doc.canRedo}
                active={active}
                tools={tools}
                nodeTypes={VECTOR_NODE_TYPES}
                canvas={canvas}
                apiRef={apiRef}
                html={overlay}
                grid={false}
                fitOnOpen={false}
                showToolbar={false}
                resizeBox={resizeBox}
                rotationSnaps={rotationSnaps}
                layerScoped
                ariaLabel="Vector drawing"
              />
              {guideLayer}
              {snapLayer}
              {selectionBar}
              {symEdit && (
                <div className="vec-symedit" role="status" onPointerDown={stop}>
                  Editing the symbol “{symOf(symEdit.inst.symbolId)?.name ?? 'Symbol'}”: change, add or remove pieces, then
                  <button className="btn btn-primary vec-small-btn" onClick={finishSymbol}>
                    Done
                  </button>
                </div>
              )}
              {pointsBar}
              {msg && (
                <div className="vec-msg" role="status" onClick={() => setMsg(null)}>
                  {msg}
                </div>
              )}
              <button className="vec-shortcuts" title="All shortcuts of this tool, and the QuickSelect ring" onPointerDown={stop} onClick={openShortcuts}>
                <Keyboard size={14} /> Shortcuts
              </button>
            </div>
          </div>
          <div className={`vec-preview${previewOpen ? '' : ' is-folded'}`} aria-label={T.preview}>
            <button className="vec-preview-title" aria-expanded={previewOpen} title={previewOpen ? 'Fold the preview away' : 'Show the preview'} onClick={() => setPreviewOpen(!previewOpen)}>
              {T.preview} {previewOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            </button>
            {previewOpen &&
              (['dark', 'light', 'slot'] as const).map((bg) => (
                <div key={bg} className={`vec-preview-group vec-preview-${bg}`} title={bg === 'slot' ? 'In an inventory slot' : `On ${bg}`}>
                  {previews.map((src, i) => (src ? <img key={i} src={src} alt={`${PREVIEW_SIZES[i]} px`} title={`${PREVIEW_SIZES[i]} px`} style={{ width: (PREVIEW_SIZES[i] * d.artboard.width) / Math.max(d.artboard.width, d.artboard.height) }} /> : null))}
                </div>
              ))}
          </div>
        </div>
        {sideOpen && (
          <aside className="vec-side" onPointerDown={stop}>
            <div className="vec-tabs" role="tablist">
              {(['look', 'place', 'layers'] as const).map((k) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                  {T[k]}
                </button>
              ))}
            </div>
            <div className="vec-tab-body">{tab === 'look' ? lookTab : tab === 'place' ? placeTab : layersTab}</div>
          </aside>
        )}
      </div>

      {layersFloat && layersShown && (
        <FloatingPanel title={T.layers} at={layersSpot} onMove={setLayersSpot} onClose={() => setLayersShown(false)} width={300}>
          <div className="vec-layers vec-float-layers">{layersPanel}</div>
        </FloatingPanel>
      )}

      {dialog === 'drawing' && (
        <Modal onClose={() => setDialog(null)}>
          <div className="vec-dialog">
            <h3>{T.artboard}</h3>
            <div className="vec-row vec-wrap">
              <label>
                Width <input className="input vec-num" type="number" min={8} max={8192} value={d.artboard.width} onChange={(e) => setArt({ width: Math.max(8, Math.min(8192, Number(e.target.value) || 8)) })} /> px
              </label>
              <label>
                Height <input className="input vec-num" type="number" min={8} max={8192} value={d.artboard.height} onChange={(e) => setArt({ height: Math.max(8, Math.min(8192, Number(e.target.value) || 8)) })} /> px
              </label>
            </div>
            <div className="vec-row vec-wrap">
              <span>{T.background}</span>
              <ColourButton label={T.background} value={d.artboard.bgColor} allowNone onPick={(c) => setArt({ bgColor: c })} />
              <span className="vec-muted vec-small">None = see-through in the PNG</span>
            </div>
            <h4>More drawings in this file</h4>
            <p className="vec-muted vec-small">Same size, side by side on the canvas. Each one is saved as its own picture (an icon set, or a button's looks).</p>
            {(d.boards ?? []).map((b) => (
              <div key={b.id} className="vec-board-row">
                <input className="input" aria-label="Name of the drawing" value={b.name} onChange={(e) => renameBoard(b.id, e.target.value)} />
                <button className="vec-tool" title="Remove this drawing (what is drawn on it stays)" aria-label="Remove this drawing" onClick={() => removeBoard(b.id)}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            <div className="vec-row vec-wrap">
              <button className="btn" onClick={addBoard}>
                <Plus size={14} /> Add a drawing
              </button>
              <button className="btn" disabled={hasStates} title="Adds Hover, Pressed and Disabled drawings with changed copies of this one: lighter, pressed down, greyed out. Change them as you like." onClick={makeStates}>
                Button states
              </button>
            </div>
            <h4>Stretch edges</h4>
            <label className="vec-check">
              <input type="checkbox" checked={!!d.slice} onChange={(e) => setSlice(e.target.checked ? { left: Math.round(d.artboard.width / 4), top: Math.round(d.artboard.height / 4), right: Math.round(d.artboard.width / 4), bottom: Math.round(d.artboard.height / 4) } : null)} />
              <span title="9-slice: the corners keep their size and only the middle stretches, for panels, frames and buttons. The Godot export writes a style box.">Corners keep their size when it stretches (9-slice)</span>
            </label>
            {d.slice && (
              <>
                <div className="vec-row vec-wrap">
                  <NumBox label="Left" value={d.slice.left} onSet={(left) => setSlice({ left: Math.max(0, left) })} />
                  <NumBox label="Top" value={d.slice.top} onSet={(top) => setSlice({ top: Math.max(0, top) })} />
                  <NumBox label="Right" value={d.slice.right} onSet={(right) => setSlice({ right: Math.max(0, right) })} />
                  <NumBox label="Bottom" value={d.slice.bottom} onSet={(bottom) => setSlice({ bottom: Math.max(0, bottom) })} />
                </div>
                <StretchPreview picture={apiRef.current?.exportPng({ area: { x: 0, y: 0, ...d.artboard }, padding: 0, pixelRatio: 1, background: d.artboard.bgColor ?? 'transparent' })} slice={d.slice} w={d.artboard.width} h={d.artboard.height} />
              </>
            )}
            <div className="vec-row">
              <button className="btn" title="Bring in shapes from an SVG file as editable paths" onClick={() => (setDialog(null), fileRef.current?.click())}>
                <FileUp size={14} /> Import SVG
              </button>
            </div>
            <div className="vec-row">
              <button className="vec-link" onClick={() => void backToStart()}>
                Start over (back to “{T.start}”)
              </button>
              <button className="btn btn-primary" onClick={() => setDialog(null)}>
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {dialog === 'export' && (
        <Modal onClose={() => setDialog(null)}>
          <div className="vec-dialog">
            <h3>{T.exportTitle}</h3>
            <p className="vec-muted vec-small">PNG sizes (longest side, see-through background unless you set one under Drawing):</p>
            <div className="vec-sizes">
              {EXPORT_SIZES.map((sz) => (
                <label key={sz} className="vec-size">
                  <input type="checkbox" checked={sizes.includes(sz)} onChange={(e) => setSizes((x) => (e.target.checked ? [...x, sz].sort((a, b) => a - b) : x.filter((y) => y !== sz)))} /> {sz}
                </label>
              ))}
            </div>
            <div className="vec-row vec-wrap">
              <button className="btn btn-primary" disabled={!sizes.length} onClick={() => void savePng()}>
                {T.png}
                {sizes.length > 1 ? ` (${sizes.length} sizes, ZIP)` : ''}
              </button>
              <button className="btn" onClick={() => void saveSvg()}>
                {T.svg}
              </button>
              <button className="btn" title={T.godotHint} onClick={() => void saveGodot()}>
                {T.godot}
              </button>
              <SendMenu title={title} picture={picture} />
            </div>
            <div className="vec-row">
              <span />
              <button className="btn" onClick={() => setDialog(null)}>
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
