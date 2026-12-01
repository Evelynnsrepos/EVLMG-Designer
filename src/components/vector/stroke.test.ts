import { describe, expect, it } from 'vitest'
import { makeShape, toSvg } from './model'
import { createScene } from '@/shared/canvas'
import type { PathNode, VectorNode } from './model'
import { endsOf, openEnds, strokeParts, strokeStyle, taperD, trimmedPaths } from './stroke'

const line = (look: Partial<PathNode> = {}): PathNode => ({ id: 'l', kind: 'vpath', layerId: 'layer-1', x: 0, y: 0, width: 100, height: 1, paths: [{ anchors: [{ p: [0, 0] }, { p: [100, 0] }], closed: false }], strokeColor: '#000000', strokeWidth: 4, fillColor: 'transparent', ...look })

describe('line ends', () => {
  it('finds which way each end of a line points', () => {
    const e = openEnds(line().paths)[0]
    expect(e.start.dir).toEqual([-1, 0])
    expect(e.end.dir).toEqual([1, 0])
  })
  it('draws an end at each side and pulls the line back under an arrow', () => {
    const n = line({ startEnd: 'dot', endEnd: 'arrow' })
    expect(endsOf(n.paths, n)).toHaveLength(2)
    const t = trimmedPaths(n.paths, n)
    expect(t[0].anchors[0].p).toEqual([0, 0])
    expect(t[0].anchors[1].p[0]).toBeLessThan(100)
  })
  it('gives closed shapes no ends', () => {
    const n = line({ endEnd: 'arrow', paths: [{ anchors: [{ p: [0, 0] }, { p: [10, 0] }, { p: [10, 10] }], closed: true }] })
    expect(endsOf(n.paths, n)).toHaveLength(0)
  })
  it('reads the old sharp and dashed switches', () => {
    expect(strokeStyle({ strokeSharp: true, strokeDash: true, strokeWidth: 2 })).toMatchObject({ cap: 'flat', join: 'sharp', dash: 'dash' })
    expect(strokeStyle({ strokeWidth: 2 })).toMatchObject({ cap: 'round', join: 'round', dash: 'solid', align: 'middle' })
  })
})

describe('thinner towards', () => {
  it('makes a closed outline shape that is thin at the start', () => {
    const d = taperD(line().paths, 10, 'start')
    expect(d.startsWith('M')).toBe(true)
    expect(d.trim().endsWith('Z')).toBe(true)
    const ys = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2)
    expect(Math.max(...ys)).toBeCloseTo(5)
  })
  it('swaps the outline for the filled shape', () => {
    const p = strokeParts(line({ taper: 'both' }), () => '')
    expect(p.taperD).toBeTruthy()
    expect(p.lineD).toBe('')
  })
})

describe('SVG file', () => {
  it('writes line ends, inside outlines and dash patterns', () => {
    const scene = createScene<VectorNode>()
    const shape = makeShape(scene.layers[0].id, 'rect', 0, 0, 20, 20, { strokeColor: '#ff0000', strokeWidth: 2, strokeAlign: 'inside', dash: 'dot' })
    const ln = { ...line({ endEnd: 'arrow' }), layerId: scene.layers[0].id }
    const svg = toSvg({ artboard: { width: 100, height: 100 }, scene: { ...scene, nodes: [shape, ln] } })
    expect(svg).toContain('clip-path="url(#')
    expect(svg).toContain('stroke-dasharray')
    // The line plus its arrowhead.
    expect(svg.match(/fill="#000000"/g)).toHaveLength(1)
  })
})

describe('gradients', () => {
  it('puts middle colours in order and follows a dragged line', async () => {
    const { gradStops, gradientGeometry } = await import('./model')
    const look = { fillColor: '#ff0000', fill2Color: 'transparent', gradMid: [{ id: 'b', at: 0.8, color: '#0000ff' }, { id: 'a', at: 0.2, color: '#00ff00' }] }
    expect(gradStops(look)).toEqual([[0, '#ff0000'], [0.2, '#00ff00'], [0.8, '#0000ff'], [1, 'transparent']])
    const g = gradientGeometry({ ...look, gradLine: [0, 0.5, 1, 0.5] }, 100, 40)
    expect(g.start).toEqual({ x: 0, y: 20 })
    expect(g.end).toEqual({ x: 100, y: 20 })
    expect(g.radius).toBe(100)
  })
})
