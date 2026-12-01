import { describe, expect, it } from 'vitest'
import { alignPoints, cutAt, joinEnds, reversePaths, roundAll, roundCorner } from './pathEdit'
import type { SubPath } from './paths'

const line = (...pts: [number, number][]): SubPath => ({ closed: false, anchors: pts.map((p) => ({ p })) })
const square: SubPath = { closed: true, anchors: [{ p: [0, 0] }, { p: [10, 0] }, { p: [10, 10] }, { p: [0, 10] }] }

describe('path edits', () => {
  it('cuts an open line in two and opens a closed one', () => {
    const two = cutAt([line([0, 0], [5, 0], [10, 0])], 0, 1)
    expect(two.map((s) => s.anchors.map((a) => a.p[0]))).toEqual([
      [0, 5],
      [5, 10],
    ])
    const open = cutAt([square], 0, 2)
    expect(open[0].closed).toBe(false)
    expect(open[0].anchors.map((a) => a.p)).toEqual([[10, 10], [0, 10], [0, 0], [10, 0], [10, 10]])
  })

  it('reverses and joins lines end to end', () => {
    expect(reversePaths([line([0, 0], [1, 0])])[0].anchors[0].p).toEqual([1, 0])
    const j = joinEnds([line([0, 0], [5, 0]), line([9, 0], [5.2, 0])], 0.5)!
    expect(j).toHaveLength(1)
    expect(j[0].anchors.map((a) => a.p[0])).toEqual([0, 5, 9])
    const closed = joinEnds([line([0, 0], [5, 0], [5, 5], [0, 0.2])], 0.5)!
    expect(closed[0].closed).toBe(true)
    expect(closed[0].anchors).toHaveLength(3)
  })

  it('rounds corners without going past half a side', () => {
    const r = roundCorner([square], 0, 1, 3)
    expect(r[0].anchors).toHaveLength(5)
    expect(r[0].anchors[1].p).toEqual([7, 0])
    expect(r[0].anchors[2].p).toEqual([10, 3])
    expect(roundAll([square], 100)[0].anchors).toHaveLength(8)
    expect(roundAll(roundAll([square], 3), 3)[0].anchors).toHaveLength(8) // already round: left alone
  })

  it('lines up points', () => {
    const a = alignPoints([line([0, 0], [5, 4], [10, 8])], [{ sp: 0, i: 0 }, { sp: 0, i: 2 }], 'top')
    expect(a[0].anchors.map((x) => x.p[1])).toEqual([0, 4, 0])
  })
})
