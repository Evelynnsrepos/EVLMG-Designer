import { describe, expect, it } from 'vitest'
import { buildTargets, snapAngle, snapMove, snapPoint, snapResize, type SnapPrefs } from './snap'

const prefs = (p: Partial<SnapPrefs> = {}): SnapPrefs => ({ on: true, objects: true, drawing: true, points: true, outlines: false, guides: true, angles: true, gaps: true, grid: false, pixels: false, angleStep: 15, gridSize: 10, ...p })
const art = { width: 100, height: 100 }
const targets = (p?: Partial<SnapPrefs>, others: { box: { x: number; y: number; width: number; height: number } }[] = [], guides: { axis: 'x' | 'y'; at: number }[] = []) => buildTargets({ prefs: prefs(p), artboard: art, others, guides, tol: 2 })

describe('snapping while moving', () => {
  it('sticks the middle to the drawing’s middle and says so', () => {
    const r = snapMove(targets(), { x: 10, y: 10, width: 20, height: 20 }, 29, 0.3, 2)
    expect(r.dx).toBe(30)
    expect(r.guides).toContainEqual({ x: 50 })
    expect(r.label).toContain('Middle of the drawing')
  })
  it('falls back to whole pixels when nothing is close', () => {
    const r = snapMove(targets({ pixels: true, drawing: false }), { x: 10.2, y: 0, width: 7, height: 7 }, 13.1, 0, 0.5)
    expect(r.dx + 10.2).toBe(23)
  })
  it('uses the grid when it is on', () => {
    const r = snapMove(targets({ grid: true, drawing: false }), { x: 3, y: 3, width: 7, height: 7 }, 9, 0, 0.5)
    expect(r.dx + 3).toBe(10)
  })
  it('sticks to guides and other things’ edges', () => {
    const g = snapMove(targets({ drawing: false }, [], [{ axis: 'x', at: 37 }]), { x: 0, y: 0, width: 10, height: 10 }, 36, 0, 2)
    expect(g.dx).toBe(37)
    expect(g.label).toBe('Guide')
    const o = snapMove(targets({ drawing: false }, [{ box: { x: 60, y: 0, width: 10, height: 10 } }]), { x: 0, y: 0, width: 10, height: 10 }, 49, 0, 2)
    expect(o.dx).toBe(50)
  })
  it('centres between two neighbours with equal gaps', () => {
    const others = [{ box: { x: 0, y: 0, width: 10, height: 10 } }, { box: { x: 80, y: 0, width: 10, height: 10 } }]
    const r = snapMove(targets({ drawing: false, objects: false, points: false }, others), { x: 30, y: 0, width: 20, height: 10 }, 4, 0, 2)
    expect(r.dx + 30).toBe(35)
    expect(r.label).toBe('Same gap')
    expect(r.guides.filter((g) => g.gap)).toHaveLength(2)
  })
  it('does nothing when snapping is off', () => {
    expect(snapMove(targets({ on: false }), { x: 10, y: 10, width: 20, height: 20 }, 29, 0.3, 2)).toMatchObject({ dx: 29, dy: 0.3 })
  })
})

describe('snapping points', () => {
  it('sticks to another thing’s corner first', () => {
    const r = snapPoint(targets({}, [{ box: { x: 20, y: 30, width: 10, height: 10 } }]), [21, 29], 2)
    expect(r.p).toEqual([20, 30])
    expect(r.label).toBe('Point')
  })
  it('keeps lines at angle steps', () => {
    const r = snapPoint(targets({ drawing: false, points: false }), [50, 52], 2, { from: [0, 0] })
    expect(r.p[0]).toBeCloseTo(r.p[1])
    expect(r.label).toBe('315°')
    // Far from a step: free, unless Shift forces it.
    expect(snapAngle([0, 0], [100, 20], 45, false).label).toBeUndefined()
    expect(snapAngle([0, 0], [100, 20], 45, true).p[1]).toBeCloseTo(0)
  })
})

describe('snapping while resizing', () => {
  it('moves only the dragged edge', () => {
    const r = snapResize(targets({ drawing: false }, [], [{ axis: 'x', at: 50 }]), { x: 0, y: 0, width: 40, height: 40 }, { x: 0, y: 0, width: 49, height: 40 }, 2)
    expect(r.box).toEqual({ x: 0, y: 0, width: 50, height: 40 })
  })
})
