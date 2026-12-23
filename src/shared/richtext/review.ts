import { Extension, Mark, type Editor } from '@tiptap/core'
import { Fragment, type Mark as PMMark, type MarkType, type Node as PMNode, type Schema } from '@tiptap/pm/model'
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state'
import { ReplaceStep } from '@tiptap/pm/transform'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { getLang } from '@/shared/i18n'

/**
 * Review (0.35): comments on text, and track changes. A comment is a mark that carries its own
 * text and replies, so it travels with the words when they are cut, pasted or shared. Track
 * changes marks typed text as added and remembers removed text next to the paragraph, until it is accepted.
 */

export interface RemarkReply {
  author: string
  text: string
  at: number
}
export interface RemarkAttrs {
  id: string
  author: string
  text: string
  at: number
  replies: RemarkReply[]
}

/** A comment on a stretch of text. */
export const Remark = Mark.create({
  name: 'remark',
  inclusive: false,
  // Comments may overlap.
  excludes: '',
  addAttributes: () => ({
    id: { default: '' },
    author: { default: '' },
    text: { default: '' },
    at: { default: 0 },
    replies: { default: [] },
  }),
  parseHTML: () => [{ tag: 'span[data-remark]', getAttrs: (el) => ({ id: el.getAttribute('data-remark') }) }],
  renderHTML: ({ HTMLAttributes: a }) => ['span', { 'data-remark': a.id, class: 'richtext-remark' }, 0],
})

const changeMark = (name: string) =>
  Mark.create({
    name,
    inclusive: false,
    excludes: 'insertion deletion',
    addAttributes: () => ({ author: { default: '' }, at: { default: 0 } }),
    parseHTML: () => [{ tag: `span[data-${name}]` }],
    renderHTML: ({ HTMLAttributes: a }) => ['span', { [`data-${name}`]: '', class: `richtext-${name}`, title: a.author ? `${a.author}` : '' }, 0],
  })
export const Insertion = changeMark('insertion')
export const Deletion = changeMark('deletion')

const SKIP = 'trackSkip'
const trackKey = new PluginKey<TrackState>('track-changes')
/** Changes are grouped per 10 seconds: one burst of typing stays one change, and the time slider has fine steps. */
const STAMP_MS = 10_000
const stamp = () => Math.floor(Date.now() / STAMP_MS) * STAMP_MS
/** Typed text gets its "added" mark after this pause, so the change never gets between Markdown shortcuts and the text. */
const MARK_AFTER_MS = 700

/**
 * Removed words are kept out of the text: the paragraph they were in remembers them, with where they were
 * (`offset` inside the paragraph and the words just before, which find the spot again after more typing).
 */
export interface RemovedPart {
  offset: number
  before: string
  content: unknown[]
  author: string
  at: number
}
const REMOVED = 'trackRemoved'
const CONTEXT = 16
const removedOf = (node: PMNode) => (node.attrs[REMOVED] as RemovedPart[] | null) ?? []
const removedText = (r: RemovedPart, schema: Schema) => {
  const f = Fragment.fromJSON(schema, r.content)
  return f.textBetween(0, f.size, ' ', ' ')
}
const textOf = (para: PMNode, to = para.content.size) => para.textBetween(0, to, undefined, '￼')

/** Where a removed part sits in its paragraph now: after the words it followed, nearest its last known offset. */
export const anchorOf = (para: PMNode, r: RemovedPart) => anchorInText(textOf(para), para.content.size, r)
/** The same for a paragraph as plain text (each picture or link one character), e.g. a saved document. */
export function anchorInText(text: string, size: number, r: Pick<RemovedPart, 'offset' | 'before'>) {
  if (!r.before) return 0
  let best = -1
  for (let i = text.indexOf(r.before); i >= 0; i = text.indexOf(r.before, i + 1)) {
    const end = i + r.before.length
    if (best < 0 || Math.abs(end - r.offset) < Math.abs(best - r.offset)) best = end
  }
  // textBetween counts each picture or link as one character, the same as its size in the paragraph.
  return best >= 0 ? best : Math.min(r.offset, size)
}
const place = (para: PMNode, offset: number) => ({ offset, before: textOf(para, offset).slice(-CONTEXT) })

/** Paragraphs and headings that remember removed words, with their position. */
function withRemoved(doc: PMNode) {
  const out: { pos: number; node: PMNode }[] = []
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (removedOf(node).length) out.push({ pos, node })
      return false
    }
  })
  return out
}

/**
 * Joining two paragraphs keeps only the first one's settings: removed words the second one remembered
 * move along into the joined paragraph, so nothing removed is ever lost.
 */
function rescue(trs: readonly Transaction[], oldState: EditorState, state: EditorState) {
  if (trs.some((t) => t.getMeta(trackKey) || t.getMeta('history$') || t.getMeta('y-sync$')) || !trs.some((t) => t.docChanged)) return null
  const tr = state.tr
  for (const { pos, node } of withRemoved(oldState.doc)) {
    let at = pos + 1
    for (const t of trs) at = t.mapping.map(at, -1)
    const $p = tr.doc.resolve(Math.min(at, tr.doc.content.size))
    if (!$p.parent.isTextblock) continue
    const have = removedOf($p.parent)
    const lost = removedOf(node).filter((r) => !have.some((h) => h.at === r.at && JSON.stringify(h.content) === JSON.stringify(r.content)))
    if (!lost.length) continue
    tr.setNodeAttribute($p.before(), REMOVED, [...have, ...lost.map((r) => ({ ...r, ...place($p.parent, Math.min($p.parentOffset + anchorOf(node, r), $p.parent.content.size)) }))])
  }
  return tr.docChanged ? tr.setMeta(SKIP, true).setMeta(trackKey, { own: true }) : null
}

interface Pending {
  from: number
  to: number
  author: string
  at: number
}
interface TrackState {
  /** Typed text that gets its mark after a short pause. */
  pending: Pending[]
  /** Time slider: show the text as it was at this moment, or null for now. */
  at: number | null
}

/** Should this transaction be recorded? Not undo/redo, not a teammate's typing, not our own accept/reject. */
function recordable(t: Transaction) {
  if (!t.docChanged || t.getMeta(SKIP) || t.getMeta('history$') || t.getMeta('y-sync$') || t.getMeta('addToHistory') === false || t.getMeta('preventUpdate')) return false
  // Loading or replacing the whole text (opening the document, Edit as Markdown) is not someone's change.
  return t.steps.every((s, i) => s instanceof ReplaceStep && !(s.from === 0 && s.to === t.docs[i].content.size))
}
/** Plain typing or pasting: only adds text. Input rules look at exactly these, so they must not be changed on the spot. */
const onlyAdds = (t: Transaction) => t.steps.every((s) => (s as ReplaceStep).from === (s as ReplaceStep).to)

function markPending(tr: Transaction, pending: Pending[], insertion: MarkType) {
  for (const p of pending) if (p.to > p.from) tr.addMark(p.from, p.to, insertion.create({ author: p.author, at: p.at }))
  return tr
}

/**
 * With `enabled()` on, typed text is marked as added and removed text leaves the text. Neither changes how the
 * text looks: a line in the margin and a circle with the removed words show them.
 */
export const TrackChanges = Extension.create<{ enabled: () => boolean; author: () => string }>({
  name: 'trackChanges',
  addOptions: () => ({ enabled: () => false, author: () => '' }),
  addGlobalAttributes: () => [
    {
      types: ['paragraph', 'heading'],
      attributes: {
        [REMOVED]: {
          default: null,
          keepOnSplit: false,
          parseHTML: () => null,
          renderHTML: (a) => (a[REMOVED]?.length ? { 'data-removed': String(a[REMOVED].length) } : {}),
        },
      },
    },
  ],
  onCreate() {
    // Documents from the 0.35 test builds kept removed words in the text, crossed out: move them out once.
    const { state } = this.editor
    const deletion = state.schema.marks.deletion
    const found: { from: number; to: number; node: PMNode }[] = []
    state.doc.descendants((node, pos) => {
      if (node.isInline && node.marks.some((m) => m.type === deletion)) found.push({ from: pos, to: pos + node.nodeSize, node })
    })
    if (!found.length) return
    const tr = state.tr.setMeta(SKIP, true).setMeta(trackKey, { own: true }).setMeta('addToHistory', false)
    for (const f of found.reverse()) {
      const at = tr.doc.resolve(f.from)
      const m = f.node.marks.find((x) => x.type === deletion)!
      const content = [f.node.mark(deletion.removeFromSet(f.node.marks)).toJSON()]
      tr.delete(f.from, f.to)
      const para = tr.doc.nodeAt(at.before())!
      const others = removedOf(para).map((r) => ({ ...r, ...place(para, r.offset > at.parentOffset ? r.offset - f.node.nodeSize : r.offset) }))
      tr.setNodeAttribute(at.before(), REMOVED, [...others, { ...place(para, at.parentOffset), content, author: m.attrs.author, at: m.attrs.at }])
    }
    this.editor.view.dispatch(tr)
  },
  addProseMirrorPlugins() {
    const { enabled, author } = this.options
    return [
      new Plugin<TrackState>({
        key: trackKey,
        state: {
          init: () => ({ pending: [], at: null }),
          apply: (tr, prev) => {
            const meta = tr.getMeta(trackKey) as { pending?: Pending[]; at?: number | null } | undefined
            let pending = prev.pending
            if (tr.docChanged) pending = pending.map((p) => ({ ...p, from: tr.mapping.map(p.from, 1), to: tr.mapping.map(p.to, -1) })).filter((p) => p.to > p.from)
            if (meta?.pending) pending = meta.pending
            return { pending, at: meta && 'at' in meta ? (meta.at ?? null) : prev.at }
          },
        },
        appendTransaction: (trs, oldState, state) => {
          const t = trs[0]
          const rescued = rescue(trs, oldState, state)
          if (rescued) return rescued
          if (trs.length !== 1 || t.getMeta(trackKey) || !enabled() || !recordable(t)) return null
          const { insertion } = state.schema.marks
          const attrs = { author: author(), at: stamp() }
          const pending = trackKey.getState(state)!.pending
          // Typed text: remembered, marked after a pause (see MARK_AFTER_MS).
          const added: Pending[] = []
          t.steps.forEach((raw, i) => {
            const step = raw as ReplaceStep
            if (!step.slice.size) return
            const after = t.mapping.slice(i + 1)
            added.push({ from: after.map(step.from, -1), to: after.map(step.from + step.slice.size, 1), ...attrs })
          })
          if (onlyAdds(t)) return added.length ? state.tr.setMeta(trackKey, { pending: [...pending, ...added] }).setMeta('addToHistory', false) : null
          // Removing text: the removed words go to their paragraph, typed text so far gets its mark now.
          const tr = state.tr
          markPending(tr, pending, insertion)
          const ownBefore = (p: number) => trackKey.getState(oldState)!.pending.some((x) => p >= x.from && p < x.to)
          t.steps.forEach((raw, i) => {
            const step = raw as ReplaceStep
            if (step.to <= step.from) return
            const before = t.docs[i]
            const $from = before.resolve(step.from)
            // Text you added yourself just goes; so do whole paragraphs.
            if (!$from.sameParent(before.resolve(step.to)) || !$from.parent.inlineContent) return
            const kept: PMNode[] = []
            before.nodesBetween(step.from, step.to, (node, pos) => {
              if (!node.isInline || node.marks.some((m) => m.type === insertion) || (i === 0 && ownBefore(Math.max(pos, step.from)))) return
              kept.push(node.isText ? node.cut(Math.max(0, step.from - pos), Math.min(node.nodeSize, step.to - pos)) : node)
            })
            if (!kept.length) return
            const $now = tr.doc.resolve(tr.mapping.map(t.mapping.slice(i).map(step.from, -1), -1))
            const para = $now.parent
            const offset = $now.parentOffset
            const content = kept.map((k) => k.toJSON())
            // Parts already remembered here move with the text that went (found in the paragraph as it was).
            const oldPara = $from.parent
            const [a, b] = [$from.parentOffset, $from.parentOffset + step.to - step.from]
            const list = removedOf(para).map((r) => {
              const was = anchorOf(oldPara, r)
              return { ...r, ...place(para, was >= b ? was - (b - a) : Math.min(was, a)) }
            })
            // Backspacing or deleting through a word keeps it one removed part.
            const near = list.findIndex((r) => r.offset === offset && r.author === attrs.author)
            const back = oldState.selection.empty && oldState.selection.head === step.to
            if (near >= 0) list[near] = { ...list[near], content: back ? [...content, ...list[near].content] : [...list[near].content, ...content], ...place(para, offset) }
            else list.push({ ...place(para, offset), content, ...attrs })
            tr.setNodeAttribute($now.before(), REMOVED, list)
          })
          for (const a of added) tr.addMark(tr.mapping.map(a.from, 1), tr.mapping.map(a.to, -1), insertion.create(attrs))
          return tr.setMeta(SKIP, true).setMeta(trackKey, { pending: [] })
        },
        view: (view) => {
          let timer: ReturnType<typeof setTimeout> | undefined
          const flush = () => {
            const s = trackKey.getState(view.state)
            if (view.isDestroyed || !s?.pending.length) return
            view.dispatch(markPending(view.state.tr, s.pending, view.state.schema.marks.insertion).setMeta(trackKey, { pending: [] }).setMeta(SKIP, true).setMeta('addToHistory', false))
          }
          return {
            update: (v, prev) => {
              if (trackKey.getState(v.state)!.pending === trackKey.getState(prev)!.pending) return
              clearTimeout(timer)
              timer = setTimeout(flush, MARK_AFTER_MS)
            },
            destroy: () => clearTimeout(timer),
          }
        },
        props: {
          handleDOMEvents: { blur: (view) => (setTimeout(() => !view.isDestroyed && trackKey.getState(view.state)!.pending.length && view.dispatch(markPending(view.state.tr, trackKey.getState(view.state)!.pending, view.state.schema.marks.insertion).setMeta(trackKey, { pending: [] }).setMeta(SKIP, true).setMeta('addToHistory', false))), false) },
          decorations: (state) => {
            const s = trackKey.getState(state)!
            const decos: Decoration[] = []
            // Typed text waiting for its mark already counts for the margin line.
            for (const p of s.pending) decos.push(Decoration.inline(p.from, p.to, { class: 'richtext-insertion' }))
            // The margin line next to every changed paragraph; hovering it says so.
            state.doc.descendants((node, pos) => {
              if (!node.isTextblock) return
              let changed = removedOf(node).length > 0
              if (!changed) node.forEach((c) => void (changed ||= c.marks.some((m) => m.type.name === 'insertion')))
              if (!changed) changed = s.pending.some((p) => p.from < pos + node.nodeSize && p.to > pos)
              if (changed) decos.push(Decoration.widget(pos + 1, changeBar, { side: -2, ignoreSelection: true, key: `bar:${getLang()}` }))
              return false
            })
            for (const { pos, node } of withRemoved(state.doc)) {
              const parts = removedOf(node).filter((r) => s.at === null || r.at <= s.at)
              if (s.at === null && parts.length) {
                const words = parts.map((r) => removedText(r, state.schema))
                decos.push(Decoration.widget(pos + 1, () => removedBubble(words), { side: -1, ignoreSelection: true, key: `removed:${JSON.stringify(words)}` }))
              }
              // Time slider: words removed after that moment are shown again where they were.
              if (s.at !== null)
                for (const r of removedOf(node).filter((x) => x.at > s.at!))
                  decos.push(Decoration.widget(pos + 1 + anchorOf(node, r), () => pastText(removedText(r, state.schema)), { side: 1, ignoreSelection: true, key: `past:${r.at}:${removedText(r, state.schema)}` }))
            }
            if (s.at !== null)
              state.doc.descendants((node, pos) => {
                const m = node.isInline && node.marks.find((x) => x.type.name === 'insertion')
                if (m && m.attrs.at > s.at!) decos.push(Decoration.inline(pos, pos + node.nodeSize, { class: 'richtext-future' }))
              })
            return decos.length ? DecorationSet.create(state.doc, decos) : DecorationSet.empty
          },
        },
      }),
    ]
  },
})

const removedLabel = () => (getLang() === 'de' ? 'Entfernt' : 'Removed')
function removedBubble(words: string[]) {
  const dot = document.createElement('span')
  dot.className = 'richtext-removed'
  dot.contentEditable = 'false'
  dot.tabIndex = 0
  dot.setAttribute('role', 'note')
  dot.setAttribute('aria-label', `${removedLabel()}: ${words.join(', ')}`)
  dot.textContent = String(words.length)
  const pop = document.createElement('span')
  pop.className = 'richtext-removed-pop'
  for (const w of words) {
    const line = document.createElement('span')
    line.textContent = `“${w.trim()}”`
    pop.append(line)
  }
  dot.append(pop)
  return dot
}
function changeBar() {
  const bar = document.createElement('span')
  bar.className = 'richtext-changebar'
  bar.contentEditable = 'false'
  bar.dataset.tip = getLang() === 'de' ? '✓ Änderungen werden verfolgt' : '✓ Changes tracked'
  return bar
}
function pastText(text: string) {
  const span = document.createElement('span')
  span.className = 'richtext-past'
  span.contentEditable = 'false'
  span.textContent = text
  return span
}

/** Every moment something changed (newest last), for the time slider. */
export function changeMoments(doc: PMNode): number[] {
  const set = new Set<number>()
  doc.descendants((node) => {
    if (node.isTextblock) removedOf(node).forEach((r) => set.add(r.at))
    const m = node.isInline && node.marks.find((x) => x.type.name === 'insertion')
    if (m) set.add(m.attrs.at)
  })
  return [...set].sort((a, b) => a - b)
}
/** Shows the text as it was at `at` (read only), or the text as it is now with null. */
export function showMoment(editor: Editor, at: number | null) {
  // Typed text still waiting for its mark gets it first, so it hides when going back in time.
  const pending = trackKey.getState(editor.state)?.pending ?? []
  editor.view.dispatch(markPending(editor.state.tr, pending, editor.schema.marks.insertion).setMeta(trackKey, { at, pending: [] }).setMeta(SKIP, true).setMeta('addToHistory', false))
}
export const shownMoment = (state: EditorState) => trackKey.getState(state)?.at ?? null

/** One added or removed stretch, for the review list. Removed ones sit at one spot (`from === to`). */
export interface Change {
  kind: 'insertion' | 'deletion'
  from: number
  to: number
  text: string
  author: string
}

export function listChanges(doc: PMNode): Change[] {
  const out: Change[] = []
  // Added text running on over several paragraphs (a first draft) is one change, not one per line.
  let joined = false
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      removedOf(node).forEach((r) => {
        const at = pos + 1 + anchorOf(node, r)
        out.push({ kind: 'deletion', from: at, to: at, text: removedText(r, doc.type.schema), author: r.author })
        joined = false
      })
      if (node.content.size === 0) return
    }
    if (!node.isInline) return
    const m = node.marks.find((x) => x.type.name === 'insertion')
    if (!m) return void (joined = false)
    const last = out[out.length - 1]
    const text = node.isText ? node.text! : ' '
    if (last && last.kind === 'insertion' && last.to !== pos && joined && last.author === m.attrs.author) {
      last.to = pos + node.nodeSize
      last.text += '\n' + text
    } else if (last && last.kind === 'insertion' && last.to === pos && last.author === m.attrs.author) {
      last.to = pos + node.nodeSize
      last.text += text
    } else out.push({ kind: 'insertion', from: pos, to: pos + node.nodeSize, text, author: m.attrs.author })
    joined = true
  })
  return out.sort((a, b) => a.from - b.from)
}

/** Accept (keep the new state) or reject (go back) one stretch, or everything when `range` is missing. */
export function resolveChanges(editor: Editor, accept: boolean, range?: { from: number; to: number; kind?: Change['kind'] }) {
  const { schema } = editor.state
  const { insertion } = schema.marks
  // Typed text still waiting for its mark is a change too.
  const pending = trackKey.getState(editor.state)?.pending ?? []
  const tr = markPending(editor.state.tr, pending, insertion).setMeta(SKIP, true).setMeta(trackKey, { own: true, pending: [] })
  const doc = tr.doc
  const from = range?.from ?? 0
  const to = range?.to ?? doc.content.size
  if (range?.kind !== 'deletion') {
    if (accept) tr.removeMark(from, to, insertion)
    else {
      const cut: { from: number; to: number }[] = []
      doc.nodesBetween(from, to, (node, pos) => {
        if (node.isInline && node.marks.some((m) => m.type === insertion)) cut.push({ from: Math.max(from, pos), to: Math.min(to, pos + node.nodeSize) })
      })
      for (const c of cut.reverse()) tr.delete(c.from, c.to)
    }
  }
  if (range?.kind !== 'insertion') {
    for (const { pos, node } of withRemoved(doc).reverse()) {
      const spot = (r: RemovedPart) => pos + 1 + anchorOf(node, r)
      const hit = (r: RemovedPart) => spot(r) >= from && spot(r) <= to
      const all = removedOf(node)
      const left = all.filter((r) => !hit(r)).map((r) => ({ r, at: spot(r) }))
      if (left.length === all.length) continue
      // Rejected: the words go back where they were, last first so earlier spots stay right.
      if (!accept) for (const r of all.filter(hit).sort((a, b) => spot(b) - spot(a))) tr.insert(tr.mapping.map(spot(r)), Fragment.fromJSON(schema, r.content))
      const paraPos = tr.mapping.map(pos)
      const para = tr.doc.nodeAt(paraPos)!
      tr.setNodeAttribute(paraPos, REMOVED, left.length ? left.map(({ r, at }) => ({ ...r, ...place(para, tr.mapping.map(at, -1) - paraPos - 1) })) : null)
    }
  }
  if (tr.docChanged) editor.view.dispatch(tr)
}

/** Every comment in the text, in reading order, with the words it is on. */
export function listRemarks(doc: PMNode) {
  const map = new Map<string, { attrs: RemarkAttrs; from: number; to: number; quote: string }>()
  doc.descendants((node, pos) => {
    if (!node.isInline) return
    for (const m of node.marks) {
      if (m.type.name !== 'remark') continue
      const r = map.get(m.attrs.id)
      const text = node.isText ? node.text! : ''
      if (r) {
        r.to = pos + node.nodeSize
        r.quote += text
      } else map.set(m.attrs.id, { attrs: m.attrs as RemarkAttrs, from: pos, to: pos + node.nodeSize, quote: text })
    }
  })
  return [...map.values()]
}

/** Changes one comment's attributes everywhere it is (comments can span several text pieces). */
export function updateRemark(editor: Editor, id: string, patch: Partial<RemarkAttrs> | null) {
  const type = editor.schema.marks.remark
  const tr = editor.state.tr.setMeta(SKIP, true)
  editor.state.doc.descendants((node, pos) => {
    const m = node.marks.find((x: PMMark) => x.type === type && x.attrs.id === id)
    if (!m) return
    tr.removeMark(pos, pos + node.nodeSize, m)
    if (patch) tr.addMark(pos, pos + node.nodeSize, type.create({ ...m.attrs, ...patch }))
  })
  editor.view.dispatch(tr)
}

/** Puts a new, empty comment on the selected words; returns its id. */
export function addRemark(editor: Editor, author: string): string | null {
  const { from, to, empty } = editor.state.selection
  if (empty) return null
  const id = Math.random().toString(36).slice(2, 10)
  editor.view.dispatch(editor.state.tr.setMeta(SKIP, true).addMark(from, to, editor.schema.marks.remark.create({ id, author, text: '', at: Date.now(), replies: [] })))
  return id
}

export function reviewExtensions(track: () => boolean, author: () => string) {
  return [Remark, Insertion, Deletion, TrackChanges.configure({ enabled: track, author })]
}
