import { Schema } from '@tiptap/pm/model'
import { describe, expect, it } from 'vitest'
import { anchorOf, listChanges, type RemovedPart } from './review'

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

describe('the review list', () => {
  const ms = new Schema({
    nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} },
    marks: { insertion: { attrs: { author: { default: '' }, at: { default: 0 } } } },
  })
  const added = (t: string, author = 'You') => ms.text(t, [ms.marks.insertion.create({ author })])
  const p = (...c: ReturnType<typeof ms.text>[]) => ms.node('paragraph', null, c)
  it('shows a first draft over several lines as one change', () => {
    const doc = ms.node('doc', null, [p(added('Line one')), p(), p(added('Line two'))])
    const list = listChanges(doc)
    expect(list).toHaveLength(1)
    expect(list[0].text).toBe('Line one\nLine two')
  })
  it('keeps changes apart when old text or another author is between them', () => {
    expect(listChanges(ms.node('doc', null, [p(added('new')), p(ms.text('old')), p(added('new again'))]))).toHaveLength(2)
    expect(listChanges(ms.node('doc', null, [p(added('mine')), p(added('yours', 'Bo'))]))).toHaveLength(2)
  })
})
