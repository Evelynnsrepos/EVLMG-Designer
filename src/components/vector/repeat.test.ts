import { describe, expect, it } from 'vitest'
import { createScene } from '@/shared/canvas'
import { decompose, repeatMatrices, syncRepeats } from './repeat'
import { applyMatrix, nodeMatrix } from './paths'

const node = (over = {}) => ({ id: 'a', kind: 'vshape', layerId: 'l', x: 10, y: 20, ...over })

describe('repeat', () => {
  it('mirrors left/right around the centre and keeps the shape whole', () => {
    const [m] = repeatMatrices({ kind: 'mirror-x', cx: 50, cy: 50 })
    expect(applyMatrix(m, [10, 20])).toEqual([90, 20])
    const d = decompose(m)
    expect(applyMatrix(nodeMatrix(d), [0, 0])).toEqual([100, 0])
    expect(d.scaleX * d.scaleY).toBe(-1)
  })

  it('makes count-1 turned copies, and twice as many with the kaleidoscope', () => {
    expect(repeatMatrices({ kind: 'around', cx: 0, cy: 0, count: 6 })).toHaveLength(5)
    const k = repeatMatrices({ kind: 'around', cx: 0, cy: 0, count: 6, mirror: true })
    expect(k).toHaveLength(11)
    // No two copies land on the same spot.
    const spots = k.map((m) => applyMatrix(m, [3, -10]).map((v) => v.toFixed(3)).join())
    expect(new Set(spots).size).toBe(11)
  })

  it('keeps copies in step with their shape and lets them go on Make separate', () => {
    let s = createScene() as ReturnType<typeof createScene> & { nodes: ReturnType<typeof node>[] }
    s = { ...s, nodes: [node({ repeat: { kind: 'grid', cx: 0, cy: 0, cols: 3, rows: 1, stepX: 30 } })] }
    s = syncRepeats(s)
    expect(s.nodes.map((n) => n.x)).toEqual([10, 40, 70])
    const ids = s.nodes.map((n) => n.id)
    expect(syncRepeats(s)).toBe(s)
    s = syncRepeats({ ...s, nodes: s.nodes.map((n) => (n.id === 'a' ? { ...n, y: 5 } : n)) })
    expect(s.nodes.map((n) => n.y)).toEqual([5, 5, 5])
    expect(s.nodes.map((n) => n.id)).toEqual(ids)
    s = syncRepeats({ ...s, nodes: s.nodes.map((n) => (n.id === 'a' ? { ...n, repeat: undefined } : n)) })
    expect(s.nodes).toHaveLength(3)
    expect(s.nodes.every((n) => !('linked' in n) || !n.linked)).toBe(true)
  })
})
