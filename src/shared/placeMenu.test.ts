import { describe, expect, it } from 'vitest'
import { placeMenu } from './ui'

describe('placeMenu', () => {
  it('opens under the button, right-aligned', () => {
    expect(placeMenu({ top: 100, bottom: 130, right: 500 }, 200, 300, 1200, 800)).toMatchObject({ top: 134, left: 300, maxHeight: 658 })
  })
  it('opens upward near the bottom of the window', () => {
    const s = placeMenu({ top: 600, bottom: 630, right: 500 }, 200, 400, 1200, 800)
    expect(s).toMatchObject({ bottom: 204, maxHeight: 588 })
    expect(s.top).toBeUndefined()
  })
  it('stays inside the window on the left', () => {
    expect(placeMenu({ top: 100, bottom: 130, right: 50 }, 200, 100, 1200, 800).left).toBe(8)
  })
})
