/**
 * Groups typing into undo steps of one word: quick changes made while typing in
 * the same text field join the step before, until a word ends (space, Enter,
 * punctuation) or the typing pauses.
 */
import { isTextField } from './undoKeys'

const PAUSE_MS = 1000
const WORD_END = /^[\s.,!?;:)\]}"']$/

let last: { key: string; el: Element; at: number } | null = null
/** The key pressed most recently ends a word. */
let keyEndsWord = false
/** The change recorded last ended a word, so the next one starts a new step. */
let lastEndedWord = false

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => void (keyEndsWord = e.key === 'Enter' || WORD_END.test(e.key)), true)
}

/** True when this change to `key` goes into the same undo step as the one before. Call once per change. */
export function continuesTyping(key: string, now = Date.now(), el: Element | null = typeof document === 'undefined' ? null : document.activeElement): boolean {
  const typing = !!el && isTextField(el)
  const same = typing && !!last && last.key === key && last.el === el && now - last.at < PAUSE_MS && !lastEndedWord
  last = typing ? { key, el: el!, at: now } : null
  lastEndedWord = keyEndsWord
  keyEndsWord = false
  return same
}

/**
 * The browser's own undo in a plain text box goes letter by letter, and it does not know
 * about the app's steps. When the box is the one whose typing made the last document change,
 * Ctrl+Z there uses the app's undo (word by word). Rich text editors keep their own undo.
 */
export function typedLastIn(el: EventTarget | null): boolean {
  const tag = (el as Element | null)?.tagName
  return (tag === 'INPUT' || tag === 'TEXTAREA') && !!last && last.el === el
}

/** Test helper: as if a key was just pressed. */
export function _pressed(key: string) {
  keyEndsWord = key === 'Enter' || WORD_END.test(key)
}
