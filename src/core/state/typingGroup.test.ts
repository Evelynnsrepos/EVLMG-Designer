/** Checks that typing is grouped into one undo step per word. */
import { describe, expect, it } from 'vitest'
import { _pressed, continuesTyping, typedLastIn } from './typingGroup'

const field = { tagName: 'INPUT', type: 'text' } as unknown as Element
const other = { tagName: 'TEXTAREA' } as unknown as Element
const button = { tagName: 'BUTTON' } as unknown as Element

/** Type `text` into `el` one key at a time; returns which changes started a new step. */
function type(text: string, el = field, start = 0) {
  return [...text].map((ch, i) => {
    _pressed(ch)
    return !continuesTyping('doc', start + i * 50, el)
  })
}

describe('typing undo groups', () => {
  it('starts a new step after each word', () => {
    continuesTyping('reset', 0, button)
    const starts = type('Light is hope.', field, 10_000)
    // L, i (of "is"), h (of "hope") start steps.
    expect(starts.map((s, i) => (s ? i : -1)).filter((i) => i >= 0)).toEqual([0, 6, 9])
  })
  it('splits at a pause, a new field, or outside text fields', () => {
    continuesTyping('reset', 0, button)
    _pressed('a')
    expect(continuesTyping('doc', 20_000, field)).toBe(false)
    _pressed('b')
    expect(continuesTyping('doc', 22_000, field)).toBe(false)
    _pressed('c')
    expect(continuesTyping('doc', 22_100, other)).toBe(false)
    expect(continuesTyping('doc', 22_150, button)).toBe(false)
    expect(continuesTyping('doc', 22_200, button)).toBe(false)
  })
  it('lets Ctrl+Z in the box typed in last use the app undo', () => {
    type('ab', field, 30_000)
    expect(typedLastIn(field)).toBe(true)
    expect(typedLastIn(other)).toBe(false)
  })
})
