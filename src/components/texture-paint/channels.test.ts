// Tests for Texture Paint's channel helpers: the height-to-normal conversion and the channel greys.
import { describe, expect, it } from 'vitest'
import { grey, heightToNormal } from './channels'

describe('texture channels', () => {
  it('turns a flat height into a straight-up normal', () => {
    const px = new Uint8ClampedArray(4 * 4 * 4).fill(128)
    const n = heightToNormal(px, 4, 4)
    expect([n[0], n[1], n[2], n[3]]).toEqual([128, 128, 255, 255])
  })
  it('tilts the normal away from the higher side', () => {
    // brighter to the right: the surface faces left, so red drops below the middle
    const w = 4
    const px = new Uint8ClampedArray(w * w * 4)
    for (let i = 0; i < w * w; i++) px[i * 4] = (i % w) * 40
    const n = heightToNormal(px, w, w)
    const i = (1 * w + 1) * 4
    expect(n[i]).toBeLessThan(128)
    expect(n[i + 1]).toBe(128)
  })
  it('makes greys from values', () => {
    expect(grey(0)).toBe('#000000')
    expect(grey(1)).toBe('#ffffff')
    expect(grey(0.5)).toBe('#808080')
  })
})
