import { newId, type Id } from '@/core/model'
import { addLayer, createScene, type BuiltinNode, type NodeBase, type Scene } from '@/shared/canvas'

/**
 * Card Designer (0.22): a card template (front and back, each a layered canvas), colour slots that
 * recolour every card at once, and a deck: one row per card whose values fill the template's `{Field}` text.
 * World units: MM per millimetre; the trim box starts at 0,0 and the bleed lies outside it.
 */

export const MM = 10

/** Text on a card; `{Name}` shows the card's value for the field "Name". */
export interface CardTextNode extends NodeBase {
  kind: 'card-text'
  foil?: boolean
  text: string
  /** The box is on every card but each card types its own text (`CardOverride.texts`; the template's text until then). */
  ownText?: boolean
  /** A box only on some cards: copies with the same key show `CardDoc.sharedTexts[key]` unless `ownText`. */
  textKey?: Id
  width: number
  height: number
  fontSize: number
  fontFamily: string
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  textColor?: string
  /** Colour slot that overrides textColor. */
  textSlotId?: Id
}

/** A picture box filled from the card's value for an image field (or the placeholder). */
export interface CardImageNode extends NodeBase {
  kind: 'card-image'
  foil?: boolean
  width: number
  height: number
  fieldId: Id
}

/** Built-in shapes may take their colours from slots too. */
export type SlotKeys = { fillSlotId?: Id; strokeSlotId?: Id }
/** `foil`: printed in foil (shown with a shine; exported as a black foil mask for print shops). */
export type CardNode = ((BuiltinNode & SlotKeys) | CardTextNode | CardImageNode) & {
  foil?: boolean
  /** A card's own item sits right above this template item ('' = at the bottom); keeps its place in the stack. */
  after?: Id
}

export interface ColorSlot {
  id: Id
  name: string
  color: string
}

/** Other colours for some slots (red faction, rare cards…). A card picks one. */
export interface Variant {
  id: Id
  name: string
  colors: { slotId: Id; color: string }[]
}

export interface Field {
  id: Id
  name: string
  /** 'number' only takes numbers (stats like Attack, Health, Cost); 'choice' picks one of `choices` from a list. */
  kind: 'text' | 'number' | 'image' | 'choice'
  /** The values a 'choice' field offers (e.g. Starter, Tank, Bruiser). */
  choices?: string[]
}

export interface Card {
  id: Id
  copies: number
  variantId?: Id
  /** By field id; image fields hold an asset path. */
  values: Record<Id, string>
}

export interface CardDoc {
  widthMm: number
  heightMm: number
  /** Always stored in mm; `bleedUnit` is only how it's typed and shown (pixels at 300 DPI). */
  bleedMm: number
  bleedUnit?: 'mm' | 'px'
  /** false: export the bleed exactly as designed; otherwise empty bleed is filled by stretching the card's edge. */
  bleedStretch?: boolean
  /** true: the card's outermost pixels are stretched over the whole bleed, covering whatever is designed there. */
  bleedEdge?: boolean
  /** true: exports scale the art (not the text) so what reached `bleedScaleFromMm` reaches the bleed; the design itself is never changed (`bleedScale`). */
  bleedScales?: boolean
  /** The bleed the design was made for, kept from when `bleedScales` was turned on. */
  bleedScaleFromMm?: number
  cornerMm: number
  /** The export window's choices, kept with the deck (never part of the design or of undo). */
  exportSettings?: Partial<ExportSettings>
  /**
   * The last export of each kind (newest first), so the next one, or another deck, can come out the same.
   * shortcut: its setting strings count in the project word count (at most ~10 kinds, ~15 words each); skip it there if anyone notices.
   */
  exportLog?: ExportRecord[]
  front: Scene<CardNode>
  back: Scene<CardNode>
  slots: ColorSlot[]
  variants: Variant[]
  fields: Field[]
  cards: Card[]
  /** Cards come live from a Spreadsheet sheet instead of `cards`: row 1 names the fields. */
  sheet?: { documentId: Id; sheetId: Id }
  /** Own icons for `:name:` in text, besides the built-in ones. */
  icons?: { id: Id; name: string; src: string }[]
  /** 0.23.3: false while a new deck waits for its card size; missing = an older deck, already started. */
  started?: boolean
  /** Layers that are not on every card: they only hold each card's own items. */
  perCardLayers?: Id[]
  /** What one card changes for itself, by card id (also works for cards from a Spreadsheet row). */
  overrides?: Record<Id, CardOverride>
  /** Moving and resizing snaps to the card's guide lines. */
  snap?: boolean
  /** Text shared by cards' own text boxes, by `textKey`. */
  sharedTexts?: Record<Id, string>
  /** 0.24.5: cards made before it got the {Field} boxes they had lost (see repairFieldLinks). */
  fieldLinks?: true
}

export interface CardOverride {
  /** Colour slots unlinked from the deck: slot id → this card's colour. */
  colors?: Record<Id, string>
  /** Items only on this card: layer id → items. */
  nodes?: Record<Id, CardNode[]>
  /** This card's own text for template text boxes with `ownText`: node id → text. */
  texts?: Record<Id, string>
  /** Layers turned off on this card. */
  hidden?: Id[]
}

export { CARD_SIZES } from '@/shared/print'

export const DEFAULT_FONT = 'Lexend Deca'

/** A ready-to-edit poker card: background, art, frame and text layers wired to colour slots and fields. */
/** `gameName` goes on the card back (the project's name). */
export function createCardDoc(gameName = 'My Game'): CardDoc {
  const w = 63 * MM
  const h = 88 * MM
  const b = 3 * MM
  const slot = (name: string, color: string): ColorSlot => ({ id: newId(), name, color })
  const slots = [slot('Background', '#f4ecd8'), slot('Frame', '#7a3b2e'), slot('Text', '#1c1d22'), slot('Accent', '#d9a441')]
  const [bg, frame, text, accent] = slots
  const field = (name: string, kind: Field['kind'] = 'text'): Field => ({ id: newId(), name, kind })
  const fields = [field('Name'), field('Cost', 'number'), field('Type'), field('Rules'), field('Art', 'image')]
  const art = fields[4]

  const front = createScene<CardNode>('Background')
  const L = (s: Scene<CardNode>, name: string) => {
    const r = addLayer(s, { name })
    return [r.scene, r.id] as const
  }
  let s = front
  const bgL = s.layers[0].id
  let artL, frameL, textL
  ;[s, artL] = L(s, 'Art')
  ;[s, frameL] = L(s, 'Frame')
  ;[s, textL] = L(s, 'Text')
  const t = (layerId: Id, x: number, y: number, width: number, height: number, str: string, fontSize: number, extra: Partial<CardTextNode> = {}): CardTextNode => ({
    id: newId(), kind: 'card-text', layerId, x, y, width, height, text: str, fontSize, fontFamily: DEFAULT_FONT, textSlotId: text.id, align: 'left', ...extra,
  })
  s.nodes = [
    { id: newId(), kind: 'rect', layerId: bgL, x: -b, y: -b, width: w + 2 * b, height: h + 2 * b, fillColor: bg.color, fillSlotId: bg.id, strokeWidth: 0, name: 'Background' },
    { id: newId(), kind: 'card-image', layerId: artL, x: 40, y: 110, width: w - 80, height: 360, fieldId: art.id, name: 'Art' },
    { id: newId(), kind: 'rect', layerId: frameL, x: 25, y: 25, width: w - 50, height: h - 50, strokeColor: frame.color, strokeSlotId: frame.id, strokeWidth: 12, cornerRadius: 20, name: 'Frame' },
    { id: newId(), kind: 'ellipse', layerId: frameL, x: w - 120, y: 35, width: 80, height: 80, fillColor: accent.color, fillSlotId: accent.id, strokeColor: frame.color, strokeSlotId: frame.id, strokeWidth: 6, name: 'Cost circle' },
    t(textL, 50, 50, w - 190, 50, '{Name}', 40, { fontFamily: 'Cinzel', bold: true }),
    t(textL, w - 120, 58, 80, 40, '{Cost}', 36, { align: 'center', bold: true }),
    t(textL, 50, 485, w - 100, 36, '{Type}', 26, { italic: true }),
    t(textL, 50, 535, w - 100, 270, '{Rules}', 28),
  ]

  let back = createScene<CardNode>('Background')
  const backBg = back.layers[0].id
  let backText
  ;[back, backText] = L(back, 'Text')
  back.nodes = [
    { id: newId(), kind: 'rect', layerId: backBg, x: -b, y: -b, width: w + 2 * b, height: h + 2 * b, fillColor: frame.color, fillSlotId: frame.id, strokeWidth: 0, name: 'Background' },
    { id: newId(), kind: 'rect', layerId: backBg, x: 45, y: 45, width: w - 90, height: h - 90, strokeColor: accent.color, strokeSlotId: accent.id, strokeWidth: 6, cornerRadius: 16, name: 'Border' },
    t(backText, 60, h / 2 - 40, w - 120, 80, gameName.trim() || 'My Game', 56, { align: 'center', fontFamily: 'Cinzel Decorative', bold: true, textSlotId: accent.id }),
  ]

  const cards: Card[] = [
    { id: newId(), copies: 1, values: { [fields[0].id]: 'Fire Bolt', [fields[1].id]: '2', [fields[2].id]: 'Spell', [fields[3].id]: 'Deal 3 damage to one enemy.' } },
  ]
  return { widthMm: 63, heightMm: 88, bleedMm: 3, cornerMm: 3, front: s, back, slots, variants: [], fields, cards, started: false, fieldLinks: true }
}

/** Slot colours for a card: the base colours, its variant's colours on top, then the card's own unlinked colours. */
export function slotColors(doc: Pick<CardDoc, 'slots' | 'variants' | 'overrides'>, variantId?: Id, cardId?: Id): Map<Id, string> {
  const map = new Map(doc.slots.map((s) => [s.id, s.color]))
  for (const c of doc.variants.find((v) => v.id === variantId)?.colors ?? []) if (map.has(c.slotId)) map.set(c.slotId, c.color)
  for (const [id, c] of Object.entries((cardId && doc.overrides?.[cardId]?.colors) || {})) if (map.has(id)) map.set(id, c)
  return map
}

/** Change one card's override (empty overrides are dropped). */
export function setOverride(doc: CardDoc, cardId: Id, fn: (o: CardOverride) => CardOverride): CardDoc {
  const o = fn(doc.overrides?.[cardId] ?? {})
  const empty = !Object.keys(o.colors ?? {}).length && !Object.keys(o.nodes ?? {}).length && !Object.keys(o.texts ?? {}).length && !(o.hidden ?? []).length
  const { [cardId]: _, ...rest } = doc.overrides ?? {}
  return { ...doc, overrides: empty ? rest : { ...rest, [cardId]: o } }
}

const withoutEmpty = <T,>(r: Record<Id, T[]>) => Object.fromEntries(Object.entries(r).filter(([, v]) => v.length))
const byLayer = (nodes: CardNode[]) => {
  const out: Record<Id, CardNode[]> = {}
  for (const n of nodes) (out[n.layerId] ??= []).push(n)
  return out
}

/**
 * One side as a card shows it: the template's items (on every card) plus the card's own items, its own text
 * in `ownText` boxes, and the layers it turned off hidden and locked. Without overrides this is the template
 * itself (same object).
 */
export function composeScene(doc: CardDoc, side: 'front' | 'back', cardId: Id | null | undefined): Scene<CardNode> {
  const tpl = doc[side]
  const ov = cardId ? doc.overrides?.[cardId] : undefined
  if (!ov) return tpl
  const off = new Set(ov.hidden ?? [])
  const texts = ov.texts ?? {}
  // Decks from 0.23.3 kept template items on per-card layers as a fallback; a card's own items replace them.
  const legacy = (n: CardNode) => doc.perCardLayers?.includes(n.layerId) && ov.nodes?.[n.layerId]
  return {
    ...tpl,
    layers: off.size ? tpl.layers.map((l) => (off.has(l.id) ? { ...l, hidden: true, locked: true } : l)) : tpl.layers,
    nodes: placeOwn(
      tpl.nodes.filter((n) => !legacy(n)).map((n) => (n.kind === 'card-text' && n.ownText && texts[n.id] !== undefined ? { ...n, text: texts[n.id] } : n)),
      tpl.layers.flatMap((l) => ov.nodes?.[l.id] ?? []).map((n) => {
        const t = sharedText(doc, n)
        return t === undefined ? n : { ...n, text: t }
      }),
    ),
  }
}

/** Put a card's own items back in their place among the template's (by `after`); the rest go on top. */
function placeOwn(shared: CardNode[], own: CardNode[]): CardNode[] {
  if (!own.length) return shared
  const out = [...own.filter((n) => n.after === ''), ...shared.flatMap((t) => [t, ...own.filter((n) => n.after === t.id)])]
  const placed = new Set(out.map((n) => n.id))
  return [...out, ...own.filter((n) => !placed.has(n.id))]
}

/** Remember where each own item sits: right above the nearest template item below it. */
function markPlaces(nodes: CardNode[], isOwn: (n: CardNode) => boolean): CardNode[] {
  let below = ''
  return nodes.map((n) => {
    if (!isOwn(n)) return ((below = n.id), n)
    return n.after === below ? n : { ...n, after: below }
  })
}

/** The shared text a card's own text box shows, if it shares one. */
const sharedText = (doc: CardDoc, n: CardNode) => (n.kind === 'card-text' && n.textKey && !n.ownText ? doc.sharedTexts?.[n.textKey] : undefined)

/** Whether a text box shows the same text on every card (a template box without `ownText`, or a card's box sharing its text). */
export const sameTextEverywhere = (_doc: CardDoc, _side: 'front' | 'back', n: CardNode) => n.kind === 'card-text' && !n.ownText

/** Switch a text box between the same text on every card and each card's own text. */
export function toggleSameText(doc: CardDoc, side: 'front' | 'back', cardId: Id | null, id: Id): CardDoc {
  const shown = composeScene(doc, side, cardId).nodes.find((n) => n.id === id)
  if (shown?.kind !== 'card-text') return doc
  const same = sameTextEverywhere(doc, side, shown)
  if (onEveryCard(doc, side, id)) {
    // Off: this card keeps its text, other cards keep its {Field} links (or go empty). On: this card's text goes to all cards.
    const nodes = doc[side].nodes.map((n) => (n.id === id ? { ...n, ownText: same || undefined, text: same ? fieldLinksOnly(shown.text) : shown.text } : n))
    const out: CardDoc = { ...doc, [side]: { ...doc[side], nodes } }
    if (same) return cardId ? setOverride(out, cardId, (o) => ({ ...o, texts: { ...o.texts, [id]: shown.text } })) : out
    return Object.keys(doc.overrides ?? {}).reduce(
      (d, c) => (d.overrides?.[c]?.texts?.[id] === undefined ? d : setOverride(d, c, (o) => ({ ...o, texts: Object.fromEntries(Object.entries(o.texts ?? {}).filter(([k]) => k !== id)) }))),
      out,
    )
  }
  if (!cardId) return doc
  const key = shown.textKey ?? id
  const next: CardNode = same ? { ...shown, ownText: true } : { ...shown, ownText: undefined, textKey: key }
  // On: this card's text becomes the text every copy shares (like a box on every card).
  const out: CardDoc = same ? doc : { ...doc, sharedTexts: { ...doc.sharedTexts, [key]: shown.text } }
  return setOverride(out, cardId, (o) => ({ ...o, nodes: { ...o.nodes, [shown.layerId]: (o.nodes?.[shown.layerId] ?? []).map((n) => (n.id === id ? next : n)) } }))
}

/** Whether an item shown on a card is on every card (a template item) rather than only on this card. */
export const onEveryCard = (doc: CardDoc, side: 'front' | 'back', id: Id) => doc[side].nodes.some((n) => n.id === id)

/**
 * Store an edit made on a composed side: the card's own items and everything on layers that are not on
 * every card go to the card, the text of `ownText` boxes to the card's texts, everything else to the template.
 */
export function splitScene(doc: CardDoc, side: 'front' | 'back', cardId: Id | null | undefined, next: Scene<CardNode>): CardDoc {
  if (!cardId) return { ...doc, [side]: next }
  const tpl = doc[side]
  const ov = doc.overrides?.[cardId] ?? {}
  const sideLayers = new Set(tpl.layers.map((l) => l.id))
  const per = new Set(doc.perCardLayers ?? [])
  const ownIds = new Set(tpl.layers.flatMap((l) => (ov.nodes?.[l.id] ?? []).map((n) => n.id)))
  const isOwn = (n: CardNode) => ownIds.has(n.id) || per.has(n.layerId)
  const off = new Set(ov.hidden ?? [])
  // Layers turned off for this card keep the template's own hidden/locked state.
  const layers = next.layers.map((l) => {
    const t = tpl.layers.find((x) => x.id === l.id)
    return off.has(l.id) && t ? { ...l, hidden: t.hidden, locked: t.locked } : l
  })
  const tplById = new Map(tpl.nodes.map((n) => [n.id, n]))
  const texts = { ...ov.texts }
  const shared = next.nodes
    .filter((n) => !isOwn(n))
    .map((n) => {
      const t = tplById.get(n.id)
      if (n.kind !== 'card-text' || t?.kind !== 'card-text' || !t.ownText || !n.ownText) return n
      if (n.text !== (texts[n.id] ?? t.text)) texts[n.id] = n.text
      return { ...n, text: t.text }
    })
  // Template items on per-card layers (0.23.3 decks) stay as they are; an edit gives this card its own copy.
  const legacy = tpl.nodes.filter((n) => per.has(n.layerId))
  const otherSide = Object.fromEntries(Object.entries(ov.nodes ?? {}).filter(([l]) => !sideLayers.has(l)))
  const sharedTexts = { ...doc.sharedTexts }
  const before = new Map(composeScene(doc, side, cardId).nodes.map((n) => [n.id, n]))
  for (const n of next.nodes) {
    const b = before.get(n.id)
    if (n.kind === 'card-text' && b?.kind === 'card-text' && isOwn(n) && sharedText(doc, b) !== undefined && n.text !== b.text) sharedTexts[b.textKey!] = n.text
  }
  const out: CardDoc = { ...doc, [side]: { ...next, layers, nodes: [...shared, ...legacy] }, ...(doc.sharedTexts || Object.keys(sharedTexts).length ? { sharedTexts } : {}) }
  return setOverride(out, cardId, (o) => ({ ...o, nodes: withoutEmpty({ ...otherSide, ...byLayer(markPlaces(next.nodes, isOwn).filter(isOwn)) }), texts }))
}

/**
 * Put items on every card (they leave the card's own items; a layer that is not on every card becomes one)
 * or only on this card (they leave the template, so other cards lose them).
 */
export function setOnEveryCard(doc: CardDoc, side: 'front' | 'back', cardId: Id, ids: Id[], every: boolean): CardDoc {
  const shown = composeScene(doc, side, cardId).nodes.filter((n) => ids.includes(n.id) && onEveryCard(doc, side, n.id) !== every)
  if (!shown.length) return doc
  const moved = new Set(shown.map((n) => n.id))
  const tpl = doc[side]
  if (!every) {
    const placed = new Map(markPlaces(composeScene(doc, side, cardId).nodes, (n) => moved.has(n.id) || !onEveryCard(doc, side, n.id)).map((n) => [n.id, n]))
    return setOverride({ ...doc, [side]: { ...tpl, nodes: tpl.nodes.filter((n) => !moved.has(n.id)) } }, cardId, (o) => {
      const nodes = { ...o.nodes }
      for (const n of shown) nodes[n.layerId] = [...(nodes[n.layerId] ?? []), placed.get(n.id) ?? n]
      return { ...o, nodes }
    })
  }
  // A copy made per card can share its id with other cards' copies: give the shared item a fresh one then.
  const taken = new Set(Object.entries(doc.overrides ?? {}).flatMap(([id, o]) => (id === cardId ? [] : Object.values(o.nodes ?? {}).flat().map((n) => n.id))))
  const layers = new Set(shown.map((n) => n.layerId))
  const placed = new Map(shown.map((n): [Id, CardNode] => [n.id, { ...n, id: taken.has(n.id) ? newId() : n.id, after: undefined }]))
  // A text box with its own text goes on every card empty; this card keeps its text.
  const texts = Object.fromEntries([...placed.values()].flatMap((n) => (n.kind === 'card-text' && n.ownText ? [[n.id, n.text]] : [])))
  const tplById = new Map(tpl.nodes.map((n) => [n.id, n]))
  // Keep the stack order the card shows.
  const nodes = composeScene(doc, side, cardId).nodes.flatMap((n) => {
    const m = placed.get(n.id)
    if (m) return [m.kind === 'card-text' && m.ownText ? { ...m, text: fieldLinksOnly(m.text) } : m]
    return tplById.has(n.id) ? [tplById.get(n.id)!] : []
  })
  const out: CardDoc = {
    ...doc,
    perCardLayers: (doc.perCardLayers ?? []).filter((l) => !layers.has(l)),
    [side]: { ...tpl, nodes: [...nodes, ...tpl.nodes.filter((n) => !nodes.includes(n))] },
  }
  return setOverride(out, cardId, (o) => ({
    ...o,
    texts: { ...o.texts, ...texts },
    nodes: withoutEmpty(Object.fromEntries(Object.entries(o.nodes ?? {}).map(([l, ns]) => [l, ns.filter((n) => !moved.has(n.id))]))),
  }))
}

/**
 * Put a layer on every card again, or take it off: then its template items become each card's own copy
 * (`cardIds`), ready to change per card. Also turns 0.23.3 per-card layers (template items as a fallback)
 * into that: cards that already had their own items keep them.
 */
export function setLayerOnEveryCard(doc: CardDoc, layerId: Id, every: boolean, cardIds: Id[]): CardDoc {
  const per = doc.perCardLayers ?? []
  if (every) return { ...doc, perCardLayers: per.filter((l) => l !== layerId) }
  const side = doc.front.layers.some((l) => l.id === layerId) ? 'front' : 'back'
  const tplItems = doc[side].nodes.filter((n) => n.layerId === layerId)
  const legacy = per.includes(layerId)
  // Text that was the same on every card stays shared between the copies (textKey = the template box's id).
  const sharedTexts = { ...doc.sharedTexts }
  for (const n of tplItems) if (n.kind === 'card-text' && !n.ownText) sharedTexts[n.id] = n.text
  let out: CardDoc = { ...doc, sharedTexts, perCardLayers: legacy ? per : [...per, layerId], [side]: { ...doc[side], nodes: doc[side].nodes.filter((n) => n.layerId !== layerId) } }
  for (const c of cardIds) {
    if (legacy && doc.overrides?.[c]?.nodes?.[layerId]) continue
    const shown = composeScene(doc, side, c).nodes.filter((n) => tplItems.some((t) => t.id === n.id))
    const copies = shown.map((n): CardNode => ({ ...n, id: newId(), ...(n.kind === 'card-text' ? { textKey: n.id } : {}) }))
    out = setOverride(out, c, (o) => ({ ...o, nodes: { ...o.nodes, [layerId]: [...(o.nodes?.[layerId] ?? []), ...copies] } }))
  }
  return out
}

/** What other cards show in a box with each card's own text: only its field links (`{Name}`), line by line; the rest goes. */
const fieldLinksOnly = (text: string) =>
  text
    .split('\n')
    .map((line) => (line.match(/\{[^{}]+\}/g) ?? []).join(' '))
    .filter(Boolean)
    .join('\n')

/** A new card's items on the layers that are not on every card: a copy of `fromId`'s, so its {Field} boxes come along. */
export function seedNewCard(doc: CardDoc, cardId: Id, fromId: Id | null | undefined, layers = doc.perCardLayers ?? []): CardDoc {
  const from = fromId ? doc.overrides?.[fromId] : undefined
  const per = new Set(layers)
  const nodes = Object.fromEntries(
    Object.entries(from?.nodes ?? {})
      .filter(([l]) => per.has(l))
      .map(([l, ns]) => [l, ns.map((n): CardNode => ({ ...n, id: newId(), ...(n.kind === 'card-text' && n.ownText ? { text: fieldLinksOnly(n.text) } : {}) }))]),
  )
  return Object.keys(nodes).length ? setOverride(doc, cardId, (o) => ({ ...o, nodes: { ...o.nodes, ...nodes } })) : doc
}

/** Cards with nothing on a layer that is not on every card get the items of the first card that has some (from `from`). */
export function seedMissing(doc: CardDoc, cardIds: Id[], from: Id[] = cardIds): CardDoc {
  let out = doc
  for (const l of doc.perCardLayers ?? []) {
    const src = from.find((c) => doc.overrides?.[c]?.nodes?.[l]?.length)
    if (!src) continue
    for (const c of cardIds) {
      const o = doc.overrides?.[c]
      if (!o?.nodes?.[l]?.length && !o?.hidden?.includes(l)) out = seedNewCard(out, c, src, [l])
    }
  }
  return out
}

/**
 * Once per deck from before 0.24.5: cards made after a layer went off every card got nothing on it (they get
 * the first set-up card's items now), and boxes with each card's own text went empty on other cards (they show
 * the {Field} text a card typed in them again).
 */
export function repairFieldLinks(doc: CardDoc, cardIds: Id[]): CardDoc {
  if (doc.fieldLinks) return doc
  let out: CardDoc = seedMissing({ ...doc, fieldLinks: true }, cardIds)
  for (const side of ['front', 'back'] as const) {
    const nodes = out[side].nodes.map((n) => {
      if (n.kind !== 'card-text' || !n.ownText || n.text) return n
      const typed = cardIds.map((c) => doc.overrides?.[c]?.texts?.[n.id] ?? '').find((t) => fieldLinksOnly(t))
      return typed ? { ...n, text: fieldLinksOnly(typed) } : n
    })
    out = { ...out, [side]: { ...out[side], nodes } }
  }
  return out
}

/** Per-card layers that still hold template items (decks from 0.23.3). */
export const legacyPerCardLayers = (doc: CardDoc) => (doc.perCardLayers ?? []).filter((l) => doc.front.nodes.some((n) => n.layerId === l) || doc.back.nodes.some((n) => n.layerId === l))

/** Scale (and shift) every item: both sides and every card's own items; x → x·sx + ox. */
function mapDesign(doc: CardDoc, sx: number, sy: number, ox = 0, oy = 0): Pick<CardDoc, 'front' | 'back' | 'overrides'> {
  const scale = (n: CardNode): CardNode => {
    const m = { ...n, x: n.x * sx + ox, y: n.y * sy + oy } as CardNode & { width?: number; height?: number; fontSize?: number; points?: number[] }
    if (m.width !== undefined) m.width *= sx
    if (m.height !== undefined) m.height *= sy
    if (m.fontSize !== undefined) m.fontSize *= Math.min(sx, sy)
    if (m.points) m.points = m.points.map((v, i) => v * (i % 2 ? sy : sx))
    return m
  }
  const side = (s: Scene<CardNode>) => ({ ...s, nodes: s.nodes.map(scale) })
  const overrides = Object.fromEntries(
    Object.entries(doc.overrides ?? {}).map(([id, o]) => [id, o.nodes ? { ...o, nodes: Object.fromEntries(Object.entries(o.nodes).map(([l, ns]) => [l, ns.map(scale)])) } : o]),
  )
  return { front: side(doc.front), back: side(doc.back), overrides }
}

/** Scale the whole design (both sides and every card's own items) to a new card size. */
export function resizeDesign(doc: CardDoc, widthMm: number, heightMm: number): CardDoc {
  const sx = widthMm / doc.widthMm
  const sy = heightMm / doc.heightMm
  if (sx === 1 && sy === 1) return doc
  return { ...doc, widthMm, heightMm, ...mapDesign(doc, sx, sy) }
}

/**
 * How exports scale the art for `CardDoc.bleedScales`: evenly (no stretching) around the middle of the card, so
 * the bleed box the design was made for covers the current one. null when nothing is scaled.
 */
export function bleedScale(doc: CardDoc): { x: number; y: number; scaleX: number; scaleY: number } | null {
  const from = doc.bleedScaleFromMm
  if (!doc.bleedScales || from === undefined || from === doc.bleedMm) return null
  const s = Math.max((doc.widthMm + 2 * doc.bleedMm) / (doc.widthMm + 2 * from), (doc.heightMm + 2 * doc.bleedMm) / (doc.heightMm + 2 * from))
  return { x: (doc.widthMm * MM * (1 - s)) / 2, y: (doc.heightMm * MM * (1 - s)) / 2, scaleX: s, scaleY: s }
}

/**
 * Change the bleed. Shapes that reached the old bleed line (like the background) grow to the new one, so the
 * art still fills it; pictures are left alone, export stretches the card's edge into any bleed left empty.
 */
export function setBleed(doc: CardDoc, bleedMm: number): CardDoc {
  const ob = doc.bleedMm * MM
  const nb = bleedMm * MM
  if (nb <= ob) return { ...doc, bleedMm }
  const W = doc.widthMm * MM
  const H = doc.heightMm * MM
  const near = 0.5
  const grow = (n: CardNode): CardNode => {
    if (n.kind !== 'rect' || !isBox(n)) return n
    let { x, y, width, height } = n
    if (x <= -ob + near) (width += x + nb), (x = -nb)
    if (y <= -ob + near) (height += y + nb), (y = -nb)
    if (x + width >= W + ob - near) width = W + nb - x
    if (y + height >= H + ob - near) height = H + nb - y
    return { ...n, x, y, width, height }
  }
  const side = (s: Scene<CardNode>) => ({ ...s, nodes: s.nodes.map(grow) })
  const overrides = Object.fromEntries(
    Object.entries(doc.overrides ?? {}).map(([id, o]) => [id, o.nodes ? { ...o, nodes: Object.fromEntries(Object.entries(o.nodes).map(([l, ns]) => [l, ns.map(grow)])) } : o]),
  )
  return { ...doc, bleedMm, front: side(doc.front), back: side(doc.back), overrides }
}

/** The safe margin inside the cut line (the blue line). */
export const SAFE_MM = 3

type Box = { x: number; y: number; width: number; height: number }
const isBox = (n: CardNode): n is CardNode & Box => typeof (n as Partial<Box>).width === 'number' && typeof (n as Partial<Box>).height === 'number' && !n.rotation

/** The full card with bleed, the card itself (cut line) or the safe area, in world units. */
export function cardArea(d: Pick<CardDoc, 'widthMm' | 'heightMm' | 'bleedMm'>, area: 'bleed' | 'card' | 'safe'): Box {
  const m = area === 'bleed' ? -d.bleedMm * MM : area === 'safe' ? SAFE_MM * MM : 0
  return { x: m, y: m, width: d.widthMm * MM - 2 * m, height: d.heightMm * MM - 2 * m }
}

/** Guide lines items snap to: bleed edge, cut line, safe line and the centre, per axis. */
function guides(d: CardDoc) {
  const b = cardArea(d, 'bleed')
  const c = cardArea(d, 'card')
  const s = cardArea(d, 'safe')
  const lines = (k: 'x' | 'y', size: 'width' | 'height') => [...[b, c, s].flatMap((r) => [r[k], r[k] + r[size]]), c[k] + c[size] / 2]
  return { x: lines('x', 'width'), y: lines('y', 'height') }
}

/** Nearest guide to any of `edges`, within `tol`: the shift to apply, or 0. */
function nearest(edges: number[], lines: number[], tol: number): number {
  let best = 0
  let dist = tol
  for (const e of edges) for (const l of lines) if (Math.abs(l - e) <= dist) ((dist = Math.abs(l - e)), (best = l - e))
  return best
}

/**
 * After a move or resize, snap the items that changed to the card's guide lines (within 1.5 mm): a moved
 * item by its edges or centre, a resized one by the edges that changed. Rotated items are left alone.
 */
export function snapToGuides(d: CardDoc, before: Scene<CardNode>, next: Scene<CardNode>, tol = 1.5 * MM): Scene<CardNode> {
  const g = guides(d)
  const old = new Map(before.nodes.map((n) => [n.id, n]))
  let changed = false
  const nodes = next.nodes.map((n) => {
    const o = old.get(n.id)
    if (!o || o === n || !isBox(n) || !isBox(o)) return n
    const moved = n.x !== o.x || n.y !== o.y
    const sized = n.width !== o.width || n.height !== o.height
    if (!moved && !sized) return n
    const m = { ...n }
    for (const [k, size, lines] of [['x', 'width', g.x], ['y', 'height', g.y]] as const) {
      const lo = n[k]
      const hi = n[k] + n[size]
      if (!sized) m[k] += nearest([lo, (lo + hi) / 2, hi], lines, tol)
      else {
        const dl = lo !== o[k] ? nearest([lo], lines, tol) : 0
        const dh = hi !== o[k] + o[size] ? nearest([hi], lines, tol) : 0
        m[k] = lo + dl
        m[size] = hi + dh - m[k]
      }
    }
    if (m.x === n.x && m.y === n.y && m.width === n.width && m.height === n.height) return n
    changed = true
    return m
  })
  return changed ? { ...next, nodes } : next
}

/** Stretch boxes to exactly fill an area of the card (e.g. a card back drawn elsewhere onto the bleed). */
export const fitTo = (d: CardDoc, n: CardNode, area: 'bleed' | 'card' | 'safe'): CardNode => (isBox(n) ? { ...n, ...cardArea(d, area) } : n)

/** Add a text field for every `{Name}` in a text box that no field has yet (so Fields follow the layers). */
export function withTokenFields(doc: CardDoc): CardDoc {
  const known = new Set(doc.fields.map((f) => f.name.trim().toLowerCase()))
  const add: Field[] = []
  for (const n of [...doc.front.nodes, ...doc.back.nodes, ...Object.values(doc.overrides ?? {}).flatMap((o) => Object.values(o.nodes ?? {}).flat())]) {
    if (n.kind !== 'card-text') continue
    for (const [, raw] of n.text.matchAll(/\{([^{}]+)\}/g)) {
      const name = raw.trim()
      if (!name || known.has(name.toLowerCase())) continue
      known.add(name.toLowerCase())
      add.push({ id: newId(), name, kind: 'text' })
    }
  }
  return add.length ? { ...doc, fields: [...doc.fields, ...add] } : doc
}

/** Replace `{Field}` with the card's values (field names ignore case). Unknown names stay as typed. */
export function fillText(text: string, fields: Field[], values: Record<Id, string> | null): string {
  if (!values) return text
  return text.replace(/\{([^{}]+)\}/g, (all, name: string) => {
    const f = fields.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())
    return f ? (values[f.id] ?? '') : all
  })
}

/** A node with its slot colours applied. */
export function applySlots<N extends CardNode>(n: N, colors: Map<Id, string>): N {
  const c = n as N & SlotKeys & CardTextNode
  const fill = c.fillSlotId && colors.get(c.fillSlotId)
  const stroke = c.strokeSlotId && colors.get(c.strokeSlotId)
  const text = c.textSlotId && colors.get(c.textSlotId)
  if (!fill && !stroke && !text) return n
  return { ...n, ...(fill ? { fillColor: fill } : {}), ...(stroke ? { strokeColor: stroke } : {}), ...(text ? { textColor: text } : {}) }
}

/** Renaming a field keeps the template's `{Old}` text working. */
export function renameFieldInScene(scene: Scene<CardNode>, oldName: string, newName: string): Scene<CardNode> {
  return { ...scene, nodes: renameInNodes(scene.nodes, oldName, newName) }
}

const tokenOf = (name: string) => new RegExp(`\\{\\s*${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}`, 'gi')
const renameInNodes = (nodes: CardNode[], oldName: string, newName: string) => {
  const re = tokenOf(oldName)
  return nodes.map((n) => (n.kind === 'card-text' ? { ...n, text: n.text.replace(re, `{${newName}}`) } : n))
}

/** Rename a field and its `{Name}` in every text box: the design, cards' own boxes and their own texts. */
export function renameFieldEverywhere(doc: CardDoc, fieldId: Id, name: string): CardDoc {
  const old = doc.fields.find((f) => f.id === fieldId)?.name
  if (!old) return doc
  const re = tokenOf(old)
  const swap = (t: string) => t.replace(re, `{${name}}`)
  const swapAll = (r?: Record<Id, string>) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, swap(v)]))
  return {
    ...doc,
    fields: doc.fields.map((f) => (f.id === fieldId ? { ...f, name } : f)),
    front: renameFieldInScene(doc.front, old, name),
    back: renameFieldInScene(doc.back, old, name),
    sharedTexts: swapAll(doc.sharedTexts),
    overrides:
      doc.overrides &&
      Object.fromEntries(
        Object.entries(doc.overrides).map(([id, o]) => [
          id,
          { ...o, texts: swapAll(o.texts), nodes: o.nodes && Object.fromEntries(Object.entries(o.nodes).map(([l, ns]) => [l, renameInNodes(ns, old, name)])) },
        ]),
      ),
  }
}

/** Minimal shape of a Spreadsheet document (read only here). */
export interface SheetLike {
  id: Id
  name: string
  cells: Record<string, { v: string }>
}

const colName = (col: number) => {
  let s = ''
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/**
 * Cards from a sheet: row 1 holds field names, every following row with any value is a card.
 * Columns named "Copies" (or "Count") and "Variant" set those; other names match fields (ignoring case).
 * Fields without a column take `defaults` (the first card of the deck's own list).
 * Formulas should already be results here (`evaluatedSheet`).
 */
export function cardsFromSheet(sheet: SheetLike, fields: Field[], variants: Variant[], defaults: Record<Id, string> = {}): Card[] {
  const cell = (c: number, r: number) => (sheet.cells[`${colName(c)}${r + 1}`]?.v ?? '').trim()
  let lastCol = -1
  let lastRow = 0
  for (const a of Object.keys(sheet.cells)) {
    const m = /^([A-Z]+)(\d+)$/.exec(a)
    if (!m || !sheet.cells[a].v?.trim()) continue
    let col = 0
    for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64)
    lastCol = Math.max(lastCol, col - 1)
    lastRow = Math.max(lastRow, Number(m[2]) - 1)
  }
  const heads = Array.from({ length: lastCol + 1 }, (_, c) => cell(c, 0).toLowerCase())
  const cards: Card[] = []
  for (let r = 1; r <= lastRow; r++) {
    const row = heads.map((_, c) => cell(c, r))
    if (!row.some(Boolean)) continue
    const values: Record<Id, string> = { ...defaults }
    let copies = 1
    let variantId: Id | undefined
    heads.forEach((h, c) => {
      if (h === 'copies' || h === 'count') copies = row[c] === '' ? 1 : Math.max(0, Math.floor(Number(row[c]) || 0))
      else if (h === 'variant') variantId = variants.find((v) => v.name.toLowerCase() === row[c].toLowerCase())?.id
      else {
        const f = fields.find((x) => x.name.trim().toLowerCase() === h)
        if (f) values[f.id] = row[c]
      }
    })
    cards.push({ id: `row-${r + 1}`, copies, variantId, values })
  }
  return cards
}

/** Every printed card in deck order (copies repeated). */
export const expandCopies = (cards: Card[]) => cards.flatMap((c) => Array.from({ length: Math.max(0, c.copies) }, () => c))

/**
 * Tabletop Simulator deck sheets: a grid of up to 10 x 7, at least 2 x 2 (what its Custom Deck import takes),
 * with the last cell always free: Tabletop Simulator shows that cell as the hidden side, so the back goes there.
 */
export function ttsSheets(count: number): { cols: number; rows: number; count: number }[] {
  const out = []
  for (let left = count; left > 0; left -= 69) {
    const n = Math.min(69, left)
    const cols = Math.max(2, Math.min(10, n))
    out.push({ cols, rows: Math.max(2, Math.ceil((n + 1) / cols)), count: n })
  }
  return out
}

/** A local file as the URL Tabletop Simulator stores for it: file:/// and forward slashes on every system. */
export const ttsFileUrl = (path: string) => `file:///${path.replace(/\\/g, '/').replace(/^\/+/, '')}`

export interface TtsSheet {
  face: string
  back: string
  cols: number
  rows: number
  cards: { name: string; description: string }[]
}

/**
 * A Tabletop Simulator saved object (the JSON in Saves/Saved Objects): one deck made of the sheets,
 * the way its own Custom Deck import saves one. A single card is saved as a card, not a deck.
 */
export function ttsSavedObject(name: string, sheets: TtsSheet[], uniqueBack: boolean, sideways: boolean) {
  const transform = { posX: 0, posY: 1, posZ: 0, rotX: 0, rotY: 180, rotZ: 180, scaleX: 1, scaleY: 1, scaleZ: 1 }
  const decks = sheets.map((s) => ({ FaceURL: s.face, BackURL: s.back, NumWidth: s.cols, NumHeight: s.rows, BackIsHidden: true, UniqueBack: uniqueBack, Type: 0 }))
  // Tabletop Simulator replaces GUIDs that clash when it spawns the object.
  let n = 0
  const guid = () => (0xe00000 + n++).toString(16)
  const cards = sheets.flatMap((s, i) =>
    s.cards.map((c, j) => ({
      GUID: guid(), Name: 'Card', Transform: transform, Nickname: c.name, Description: c.description,
      CardID: (i + 1) * 100 + j, CustomDeck: { [i + 1]: decks[i] }, SidewaysCard: sideways, HideWhenFaceDown: true,
      Locked: false, Grid: true, Snap: true, Autoraise: true, Sticky: true, Tooltip: true,
    })),
  )
  const object = cards.length === 1 ? cards[0] : {
    GUID: guid(), Name: 'Deck', Transform: transform, Nickname: name, Description: '', SidewaysCard: sideways, HideWhenFaceDown: true,
    Locked: false, Grid: true, Snap: true, Autoraise: true, Sticky: true, Tooltip: true,
    DeckIDs: cards.map((c) => c.CardID), CustomDeck: Object.fromEntries(decks.map((d, i) => [String(i + 1), d])), ContainedObjects: cards,
  }
  return {
    SaveName: '', Date: '', VersionNumber: '', GameMode: '', GameType: '', GameComplexity: '', Tags: [], Gravity: 0.5, PlayArea: 0.5,
    Table: '', Sky: '', Note: '', TabStates: {}, LuaScript: '', LuaScriptState: '', XmlUI: '', ObjectStates: [object],
  }
}

/** Where an export goes and how; see the export window. Bleed fills only touch the bleed added on export. */
export interface ExportSettings {
  target: 'home' | 'shop' | 'photo' | 'tts' | 'godot' | 'data'
  /** Which cards: all, the open card, or the picked ones. */
  cards: 'all' | 'this' | 'picked'
  picked: Id[]
  /** Bleed added around the card's own bleed on export (negative crops it); home and "other" print shop. */
  addBleedMm: number
  /** How the added bleed is filled. */
  fill: 'edge' | 'mirror' | 'scale' | 'colour'
  fillColour: string
  dpi: number
  lossless: boolean
  paper: string
  paperW: number
  paperH: number
  homeFormat: 'pdf' | 'png'
  backs: boolean
  /** Moves the backs on the page (mm), for printers that print the back side off. */
  backX: number
  backY: number
  shop: string
  /** Photo station print size (`PHOTO_SIZES` id). */
  photo: string
  /** How wide a card came out on a test photo (mm); 0 = as designed. Exports scale to make up for it. */
  photoMeasuredMm: number
  /** Backs on photos: none, side by side with the front to fold, or as extra photos to glue on. */
  photoBacks: 'none' | 'fold' | 'photos'
  shopFormat: 'pdf' | 'png'
  tts: 'ready' | 'zip'
  godotWidth: number
  godotSheet: boolean
  godotRound: boolean
  godotNoText: boolean
  godotFolder: string
  data: 'json' | 'csv'
  /** Another Card Designer deck (document id) whose exports this one should match. */
  matchDeck: string
}

/** What one export used (see `exportKey`): the settings plus the card it was made from. */
export interface ExportRecord {
  key: string
  at: string
  settings: ExportSettings
  widthMm: number
  heightMm: number
  cardBleedMm: number
  cards: number
}

/** The deck as JSON for game engines and other tools (format "evlmg-deck", version 1). */
export function deckJson(name: string, doc: CardDoc, cards: Card[], images?: Map<Id, string>, backs?: Map<Id, string>) {
  return {
    format: 'evlmg-deck',
    version: 1,
    name,
    card: { widthMm: doc.widthMm, heightMm: doc.heightMm, bleedMm: doc.bleedMm, cornerMm: doc.cornerMm },
    fields: doc.fields.map((f) => ({ id: f.id, name: f.name, type: f.kind })),
    colorSlots: doc.slots.map((s) => ({ id: s.id, name: s.name, color: s.color })),
    variants: doc.variants.map((v) => ({ id: v.id, name: v.name, colors: Object.fromEntries(v.colors.map((c) => [c.slotId, c.color])) })),
    cards: cards.map((c) => ({
      id: c.id,
      copies: c.copies,
      variant: c.variantId ?? null,
      values: Object.fromEntries(doc.fields.map((f) => [f.name, jsonValue(f, c.values[f.id] ?? '')])),
      ...(images?.has(c.id) ? { image: images.get(c.id) } : {}),
      ...(backs?.has(c.id) ? { back: backs.get(c.id) } : {}),
    })),
  }
}

/** Number fields export as numbers when they hold one; anything else stays text. */
function jsonValue(f: Field, v: string): string | number {
  return f.kind === 'number' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v
}

/** `:sword:` style icon names in a text. */
export const ICON_TOKEN = /:([a-z0-9_-]+):/gi

export interface LaidOutItem {
  kind: 'text' | 'icon'
  /** The word, or the icon name. */
  value: string
  x: number
  width: number
}

/**
 * Lay out text with inline icons (each icon is one font size wide), wrapping words at `width`.
 * Returns the lines with item positions and each line's width, for alignment.
 */
export function layoutRichText(text: string, isIcon: (name: string) => boolean, measure: (word: string) => number, width: number, fontSize: number) {
  const lines: { items: LaidOutItem[]; width: number }[] = [{ items: [], width: 0 }]
  const space = measure(' ')
  let pendingSpace = false
  for (const part of text.split(/(\n|:[a-z0-9_-]+:|[ \t]+)/i)) {
    if (!part) continue
    let line = lines[lines.length - 1]
    if (part === '\n') {
      lines.push({ items: [], width: 0 })
      pendingSpace = false
      continue
    }
    if (/^[ \t]+$/.test(part)) {
      pendingSpace = line.items.length > 0
      continue
    }
    const icon = /^:([a-z0-9_-]+):$/i.exec(part)
    const kind: LaidOutItem['kind'] = icon && isIcon(icon[1].toLowerCase()) ? 'icon' : 'text'
    const w = kind === 'icon' ? fontSize : measure(part)
    let x = line.width + (pendingSpace ? space : 0)
    if (line.items.length && x + w > width) {
      line = { items: [], width: 0 }
      lines.push(line)
      x = 0
    }
    line.items.push({ kind, value: kind === 'icon' ? icon![1].toLowerCase() : part, x, width: w })
    line.width = x + w
    pendingSpace = false
  }
  return lines
}
