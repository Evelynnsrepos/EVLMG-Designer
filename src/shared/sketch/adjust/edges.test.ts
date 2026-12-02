/** Gaussian blur with a selection or alpha lock: no white or see-through pulled in from outside. */
import { beforeAll, describe, expect, it } from 'vitest'
import { runCpu } from './cpu'
import { defaultValues } from './filters'

beforeAll(() => {
  // Node has no ImageData; runCpu only needs width, height and data.
  globalThis.ImageData ??= class {
    data: Uint8ClampedArray
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
      this.data = new Uint8ClampedArray(width * height * 4)
    }
  } as unknown as typeof ImageData
})

const W = 12
/** A 12×1 strip: red on the left half, see-through on the right. */
function strip() {
  const data = new Uint8ClampedArray(W * 4)
  for (let x = 0; x < 6; x++) data.set([255, 0, 0, 255], x * 4)
  return { width: W, height: 1, data, colorSpace: 'srgb' } as ImageData
}
const blur = () => ({ ...defaultValues('gaussian', W, 1), v: { radius: 6 } })

describe('gaussian blur edges', () => {
  it('with a selection, reads only selected pixels (the red half stays solid)', () => {
    const mask = new Float32Array(W).map((_, x) => (x < 6 ? 1 : 0))
    const out = runCpu('gaussian', blur(), strip(), { mask }).data
    for (let x = 0; x < 6; x++) expect(out[x * 4 + 3]).toBe(255)
  })
  it('without a selection, the edge softens as before', () => {
    expect(runCpu('gaussian', blur(), strip()).data[5 * 4 + 3]).toBeLessThan(255)
  })
  it('alpha lock keeps every opacity and the colour stays pure red', () => {
    const out = runCpu('gaussian', blur(), strip(), { alphaLock: true }).data
    for (let x = 0; x < W; x++) expect(out[x * 4 + 3]).toBe(x < 6 ? 255 : 0)
    expect([...out.slice(20, 24)]).toEqual([255, 0, 0, 255])
  })
})
