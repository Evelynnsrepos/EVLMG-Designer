import { describe, expect, it } from 'vitest'
import { backgroundOf, createSketchDoc, withBackground } from './model'

describe('canvas background colour', () => {
  it('switches off to see-through and back on with the same colour', () => {
    const on = { backgroundColor: '#ffeedd' as string | null }
    const off = withBackground(on, false)
    expect(off).toEqual({ backgroundColor: null, paperColor: '#ffeedd', frosted: undefined })
    expect(withBackground(off, true)).toEqual({ backgroundColor: '#ffeedd', paperColor: undefined, frosted: undefined })
  })
  it('changes the colour while switched off', () => {
    expect(withBackground({ backgroundColor: null }, false, '#123456')).toEqual({ backgroundColor: null, paperColor: '#123456', frosted: undefined })
  })
  it('opens old drawings: Blurred is see-through, its tint is the colour', () => {
    const blurred = { backgroundColor: null, frosted: '#abcdef' }
    expect(backgroundOf(blurred)).toBe('#abcdef')
    expect(withBackground(blurred, true)).toEqual({ backgroundColor: '#abcdef', paperColor: undefined, frosted: undefined })
    expect(backgroundOf({ backgroundColor: null })).toBe('#ffffff')
    expect(backgroundOf(createSketchDoc())).toBe('#ffffff')
  })
})
