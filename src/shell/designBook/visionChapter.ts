/**
 * Design Book's first chapter: what the game is. Turns Vision & Pillars,
 * Gameplay Loop and Scope Planner data into book entries.
 */
import type { Id } from '@/core/model'
import { escapeHtml } from '@/shared/richtext'
import { COLUMNS, type Feature } from '@/components/scope/model'
import { NODE_KINDS, type LoopDoc } from '@/components/gameplay-loop/model'
import type { BookEntry } from './book'

/** Vision & Pillars data, only the parts the book shows. */
export interface VisionLite {
  pitch?: string
  vision?: string
  fantasy?: string
  genre?: string
  platforms?: string
  audience?: string
  usps?: string[]
  pillars?: { id: Id; title: string; why: string; yes: string; no: string; color: string }[]
  references?: { id: Id; name: string; takeaway: string }[]
  antiGoals?: string
}

const e = escapeHtml
const para = (text: string | undefined) =>
  (text ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${e(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>` : '')
const part = (title: string, html: string) => (html ? `<h4>${e(title)}</h4>${html}` : '')

/** True when the vision page has anything written on it. */
export function hasVision(v: VisionLite | null | undefined): boolean {
  if (!v) return false
  const text = [v.pitch, v.vision, v.fantasy, v.genre, v.platforms, v.audience, v.antiGoals, ...(v.usps ?? [])]
  return text.some((t) => t?.trim()) || (v.pillars ?? []).some((p) => p.title.trim()) || (v.references ?? []).some((r) => r.name.trim())
}

export function visionEntry(v: VisionLite): BookEntry {
  const info = [
    { label: 'Genre', value: v.genre ?? '' },
    { label: 'Platforms', value: v.platforms ?? '' },
    { label: 'Audience', value: v.audience ?? '' },
  ].filter((r) => r.value.trim())
  const pillars = (v.pillars ?? [])
    .filter((p) => p.title.trim())
    .map(
      (p) =>
        `<h4 style="border-left:4px solid ${e(p.color)};padding-left:8px">${e(p.title)}</h4>${para(p.why)}` +
        (p.yes.trim() ? `<p><strong>Fits:</strong> ${e(lines(p.yes).join(', '))}</p>` : '') +
        (p.no.trim() ? `<p><strong>Rules out:</strong> ${e(lines(p.no).join(', '))}</p>` : ''),
    )
    .join('')
  const refs = (v.references ?? []).filter((r) => r.name.trim()).map((r) => (r.takeaway.trim() ? `${r.name}: ${r.takeaway}` : r.name))
  return {
    title: 'Vision & Pillars',
    info,
    html:
      part('Elevator pitch', para(v.pitch)) +
      part('Vision', para(v.vision)) +
      part('Player fantasy', para(v.fantasy)) +
      part('What makes it special', list((v.usps ?? []).map((u) => u.trim()).filter(Boolean))) +
      part('Design pillars', pillars) +
      part('References', list(refs)) +
      part('What this game is not', para(v.antiGoals)),
  }
}

export function loopEntry(title: string, doc: LoopDoc): BookEntry | null {
  if (!doc.nodes?.length) return null
  const kind = (id: string) => NODE_KINDS.find((k) => k.id === id)
  const minutes = doc.nodes.reduce((n, s) => n + (s.minutes || 0), 0)
  const steps = doc.nodes
    .map((n) => {
      const k = kind(n.kind)
      const branches = (doc.branches ?? []).filter((b) => b.nodeId === n.id).map((b) => b.title)
      return (
        `<li><strong style="color:${e(k?.color ?? 'inherit')}">${e(n.title || 'Untitled')}</strong>${k ? ` <em>(${e(k.label)})</em>` : ''}` +
        (n.does.trim() ? `<br>Does: ${e(n.does)}` : '') +
        (n.gives.trim() ? `<br>Gives: ${e(n.gives)}` : '') +
        (branches.length ? `<br>Branches: ${e(branches.join(', '))}` : '') +
        `</li>`
      )
    })
    .join('')
  return { title, kind: `Gameplay loop, ${doc.nodes.length} steps, about ${minutes} min`, html: `<ol>${steps}</ol>` }
}

export function scopeEntry(items: Feature[], pillarName: (id: Id | null) => string): BookEntry | null {
  if (!items.length) return null
  const html = COLUMNS.map((c) => {
    const these = items.filter((f) => f.priority === c.id)
    if (!these.length) return ''
    const rows = these.map((f) => {
      const extra = [f.status, f.effort ? `${f.effort} days` : '', pillarName(f.pillarId)].filter(Boolean).join(', ')
      return `<li><strong>${e(f.title || 'Untitled')}</strong>${extra ? ` <em>(${e(extra)})</em>` : ''}${f.description.trim() ? `<br>${e(f.description)}` : ''}</li>`
    })
    return `<h4 style="color:${c.color}">${e(c.title)}</h4><ul>${rows.join('')}</ul>`
  }).join('')
  const days = items.filter((f) => f.priority !== 'cut' && f.priority !== 'wont').reduce((n, f) => n + (f.effort || 0), 0)
  return { title: 'Scope', kind: `${items.length} features, ${days} days of work planned`, html }
}
