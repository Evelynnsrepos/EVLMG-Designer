// The project's cards for other tools: names for the Asset Pool, a picture of a few cards for the Pitch Deck.
import { loadDocumentNow } from '@/core/state'
import type { DocumentRef, Id } from '@/core/model'
import { createCardDoc, type Card, type CardDoc } from './model'
import { cardLabel } from './ui'

export interface ProjectCard {
  deckId: Id
  deck: string
  card: Card
  name: string
}

/** Every card of every Card Designer deck, deck by deck. */
export async function loadProjectCards(root: string, documents: readonly DocumentRef[]): Promise<{ decks: { ref: DocumentRef; doc: CardDoc }[]; cards: ProjectCard[] }> {
  const decks: { ref: DocumentRef; doc: CardDoc }[] = []
  for (const ref of documents.filter((x) => x.type === 'card-designer')) {
    const doc = await loadDocumentNow<CardDoc>(root, 'card-designer', ref.id, createCardDoc).catch(() => null)
    if (doc) decks.push({ ref, doc })
  }
  return { decks, cards: decks.flatMap(({ ref, doc }) => doc.cards.map((card) => ({ deckId: ref.id, deck: ref.title, card, name: cardLabel(doc, card) }))) }
}

/** Up to `max` card fronts side by side as one PNG (null when the deck has no cards). */
export async function cardsPicture(root: string, doc: CardDoc, max = 3): Promise<Blob | null> {
  const cards = doc.cards.slice(0, max)
  if (!cards.length) return null
  const { cardPainter } = await import('./exporting')
  const { paint } = await cardPainter(doc, cards, root)
  const pics = cards.map((c) => paint(c, 'front', 150))
  const gap = 30
  const out = document.createElement('canvas')
  out.width = pics.reduce((w, p) => w + p.width, 0) + gap * (pics.length - 1)
  out.height = Math.max(...pics.map((p) => p.height))
  const g = out.getContext('2d')!
  let x = 0
  for (const p of pics) {
    g.drawImage(p, x, 0)
    x += p.width + gap
  }
  return new Promise((res) => out.toBlob(res, 'image/png'))
}
