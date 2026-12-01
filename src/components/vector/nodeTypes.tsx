import { Group, Path, Rect, Shape, Text } from 'react-konva'
import { BUILTIN_NODE_TYPES, type NodeType, type RenderContext } from '@/shared/canvas'
import { gradientGeometry, gradStops, nodeD, shadowOf, textFont, type PaintNode, type PathNode, type ShapeNode, type SymbolNode, type VectorNode, type VSymbol, type VTextNode } from './model'
import { mapPaths } from './paths'
import { strokeParts, strokeStyle } from './stroke'

const path2d = new Map<string, Path2D>()
/** Path2D objects for the inside/outside outline, kept for the last few hundred shapes (drawing runs every frame). */
function p2d(d: string) {
  let p = path2d.get(d)
  if (!p) {
    if (path2d.size > 400) path2d.clear()
    p = new Path2D(d)
    path2d.set(d, p)
  }
  return p
}

/**
 * Shapes and point paths: fill, outline and line ends as Konva shapes, from the same data as the SVG file.
 * One plain Path when nothing special is on, so most icons cost the same as before.
 */
function renderPaint(n: PaintNode) {
  const fill = n.fillColor ?? 'transparent'
  const filled = fill !== 'transparent'
  const gradient = !!n.fill2Color && filled
  const g = gradientGeometry(n, n.width, n.height)
  const stops = gradient ? gradStops(n).flat() : undefined
  const sh = shadowOf(n)
  const st = strokeStyle(n)
  const sw = n.strokeColor ? st.width : 0
  const d = nodeD(n)
  const evenOdd = n.kind === 'vpath' && n.evenOdd
  const parts = sw ? strokeParts(n, () => d) : null
  const closedShape = n.kind === 'vshape' || n.paths.every((p) => p.closed)
  const aligned = !!sw && st.align !== 'middle' && closedShape
  const simple = !aligned && (!parts || (parts.lineD === d && !parts.taperD && !parts.ends.length))
  const fillProps = {
    fillRule: evenOdd ? 'evenodd' : 'nonzero',
    fill: gradient ? undefined : fill,
    fillPriority: gradient ? (n.gradRadial ? 'radial-gradient' : 'linear-gradient') : 'color',
    fillLinearGradientStartPoint: g.start,
    fillLinearGradientEndPoint: g.end,
    fillLinearGradientColorStops: gradient && !n.gradRadial ? stops : undefined,
    fillRadialGradientStartPoint: g.centre,
    fillRadialGradientEndPoint: g.centre,
    fillRadialGradientStartRadius: 0,
    fillRadialGradientEndRadius: g.radius,
    fillRadialGradientColorStops: gradient && n.gradRadial ? stops : undefined,
  } as const
  const lineProps = { stroke: n.strokeColor, strokeWidth: sw, dash: st.pattern, lineJoin: st.canvasJoin, lineCap: st.canvasCap } as const
  const shadow = { shadowEnabled: !!n.shadow, shadowColor: sh.color, shadowOpacity: sh.opacity, shadowOffsetX: sh.dx, shadowOffsetY: sh.dy, shadowBlur: sh.blur }
  // Outline-only shapes and open lines can still be grabbed in the middle.
  const hitBox = filled
    ? undefined
    : (ctx: import('konva/lib/Context').Context, shape: import('konva/lib/Shape').Shape) => {
        ctx.beginPath()
        ctx.rect(0, 0, n.width, n.height)
        ctx.closePath()
        ctx.fillStrokeShape(shape)
      }
  if (simple) return <Path data={d} {...fillProps} {...(sw ? lineProps : {})} opacity={n.opacity ?? 1} {...shadow} hitFunc={hitBox} />
  return (
    <Group opacity={n.opacity ?? 1}>
      <Path data={d} {...fillProps} fill={filled ? fillProps.fill : 'transparent'} {...(filled ? shadow : {})} hitFunc={hitBox} />
      {aligned && (
        <Shape
          listening={false}
          {...(!filled ? shadow : {})}
          sceneFunc={(kctx) => {
            const c = (kctx as unknown as { _context: CanvasRenderingContext2D })._context
            const p = p2d(d)
            c.save()
            if (st.align === 'inside') c.clip(p, evenOdd ? 'evenodd' : 'nonzero')
            else {
              const outer = new Path2D()
              outer.rect(-1e5, -1e5, 2e5, 2e5)
              outer.addPath(p)
              c.clip(outer, 'evenodd')
            }
            c.lineWidth = sw * 2
            c.lineJoin = st.canvasJoin
            c.lineCap = st.canvasCap
            c.setLineDash(st.pattern ?? [])
            c.strokeStyle = n.strokeColor!
            c.stroke(p)
            c.restore()
          }}
        />
      )}
      {!aligned && parts?.lineD && <Path data={parts.lineD} {...lineProps} listening={false} {...(!filled ? shadow : {})} />}
      {parts?.taperD && <Path data={parts.taperD} fill={n.strokeColor} listening={false} />}
      {parts?.ends.map((e, i) => (
        <Path key={i} data={e.d} listening={false} {...(e.filled ? { fill: n.strokeColor } : { stroke: n.strokeColor, strokeWidth: e.line ?? sw, lineJoin: 'round' as const, lineCap: 'round' as const })} />
      ))}
    </Group>
  )
}

const shapeType: NodeType<ShapeNode> = {
  label: 'Shape',
  render: renderPaint,
  bounds: (n) => ({ x: 0, y: 0, width: n.width, height: n.height }),
  resize: (n, sx, sy) => ({ ...n, width: Math.max(2, n.width * sx), height: Math.max(2, n.height * sy) }),
}

const pathType: NodeType<PathNode> = {
  label: 'Path',
  render: renderPaint,
  bounds: (n) => ({ x: 0, y: 0, width: n.width, height: n.height }),
  // Resizing moves the points, so outlines keep their width.
  resize: (n, sx, sy) => ({ ...n, paths: mapPaths(n.paths, ([x, y]) => [x * sx, y * sy]), width: Math.max(1, n.width * sx), height: Math.max(1, n.height * sy) }),
}

const builtinText = BUILTIN_NODE_TYPES.text as NodeType<VTextNode>

/** The shared text item with the Vector tool's font, bold, italic and alignment. */
const textType: NodeType<VTextNode> = {
  ...builtinText,
  render: (n, ctx) => (
    <Text
      text={n.text}
      width={n.autoWidth ? undefined : n.width}
      fontSize={n.fontSize}
      fontFamily={textFont(n)}
      fontStyle={[n.italic && 'italic', n.bold && 'bold'].filter(Boolean).join(' ') || 'normal'}
      align={n.align ?? 'left'}
      lineHeight={1.25}
      fill={n.textColor ?? ctx.theme.text}
      wrap={n.autoWidth ? 'none' : 'word'}
    />
  ),
  textEdit: builtinText.textEdit && { ...builtinText.textEdit, font: (n) => ({ family: textFont(n), bold: n.bold, italic: n.italic, align: n.align }) },
}

let symbolLib = new Map<string, VSymbol>()
/** The project's symbols, for drawing placed symbols (the View passes in new symbol items when the list changes). */
export function setSymbolLibrary(list: VSymbol[]) {
  symbolLib = new Map(list.map((x) => [x.id, x]))
}

function renderPart(n: VectorNode, ctx: RenderContext, depth: number): React.ReactNode {
  if (n.hidden) return null
  const body = n.kind === 'vsymbol' ? (depth < 3 ? renderSymbol(n, ctx, depth + 1) : null) : n.kind === 'text' ? textType.render(n, ctx) : renderPaint(n)
  return (
    <Group key={n.id} x={n.x} y={n.y} rotation={n.rotation ?? 0} scaleX={n.scaleX ?? 1} scaleY={n.scaleY ?? 1} listening={false}>
      {body}
    </Group>
  )
}

function renderSymbol(n: SymbolNode, ctx: RenderContext, depth = 0) {
  const sym = symbolLib.get(n.symbolId)
  if (!sym) return <Rect width={n.width} height={n.height} stroke="#e03170" strokeWidth={1} dash={[4, 3]} fill="transparent" />
  return (
    <Group>
      {/* Grab the whole box, also between the pieces. */}
      <Rect width={n.width} height={n.height} fill="transparent" />
      <Group scaleX={n.width / (sym.width || 1)} scaleY={n.height / (sym.height || 1)} listening={false}>
        {sym.nodes.map((p) => renderPart(p, ctx, depth))}
      </Group>
    </Group>
  )
}

const symbolType: NodeType<SymbolNode> = {
  label: 'Symbol',
  render: (n, ctx) => renderSymbol(n, ctx),
  bounds: (n) => ({ x: 0, y: 0, width: n.width, height: n.height }),
  resize: (n, sx, sy) => ({ ...n, width: Math.max(2, n.width * sx), height: Math.max(2, n.height * sy) }),
}

export const VECTOR_NODE_TYPES = { ...BUILTIN_NODE_TYPES, vshape: shapeType, vpath: pathType, text: textType, vsymbol: symbolType }
