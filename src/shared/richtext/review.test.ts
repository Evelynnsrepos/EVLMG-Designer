import { Schema } from '@tiptap/pm/model'
import { describe, expect, it } from 'vitest'
import { anchorOf, type RemovedPart } from './review'

const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} } })
const para = (text: string) => schema.node('paragraph', null, text ? [schema.text(text)] : [])
const part = (offset: number, before: string): RemovedPart => ({ offset, before, content: [], author: '', at: 0 })

describe('removed words find their spot again', () => {
  it('after the words they followed, even when text was typed before them', () => {
    // "a quiet village" with "quiet " removed at 2, then "The " typed at the start.
    expect(anchorOf(para('The a village'), part(2, 'a '))).toBe(6)
  })
  it('picks the nearest match when the words repeat', () => {
    expect(anchorOf(para('the cat and the dog'), part(16, 'the '))).toBe(16)
    expect(anchorOf(para('the cat and the dog'), part(3, 'the '))).toBe(4)
  })
  it('falls back to the old spot, inside the paragraph', () => {
    expect(anchorOf(para('short'), part(40, 'gone words '))).toBe(5)
    expect(anchorOf(para('anything'), part(7, ''))).toBe(0)
  })
})
