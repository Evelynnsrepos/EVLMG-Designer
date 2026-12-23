import { useCallback, useEffect, useMemo, useRef } from 'react'
import { create } from 'zustand'
import { getFs } from '../fs'
import type { ComponentType, Id } from '../model'
import { projectPaths, readDocument, writeDocument } from '../project'
import { flush, IDLE_SAVE_MS, scheduleSave } from './autosave'
import { collabNames, documentBinding } from './collabBinding'
import { History } from './history'
import { continuesTyping } from './typingGroup'
import { packHistory, SAVED_HISTORY, unpackHistory } from './savedHistory'
import { useProjectStore } from './projectStore'

/**
 * Component documents (`components/<type>/<id>.json`), loaded on demand and
 * cached in memory. Use `useDocument` from a component; it gives you the
 * data, an `update` that auto-saves, and per-document undo/redo.
 */
interface DocState {
  docs: Record<string, unknown>
}

const useDocs = create<DocState>()(() => ({ docs: {} }))
const histories = new Map<string, History<unknown>>()
const loading = new Map<string, Promise<void>>()

const keyOf = (root: string, type: ComponentType, id: Id) => `${root}|${type}/${id}`

function historyFor(key: string) {
  let h = histories.get(key)
  if (!h) histories.set(key, (h = new History()))
  return h
}

async function ensureLoaded<T>(root: string, type: ComponentType, id: Id, createDefault: () => T) {
  const key = keyOf(root, type, id)
  if (key in useDocs.getState().docs) return
  if (!loading.has(key)) {
    loading.set(
      key,
      loadDocument(root, type, id, createDefault).then(async (data) => {
        await loadSavedHistory(root, type, id, data)
        useDocs.setState((s) => ({ docs: { ...s.docs, [key]: data } }))
        loading.delete(key)
      }),
    )
  }
  await loading.get(key)
}

/** 0.31: undo steps kept from the last session, when they belong to the document as it is now. */
async function loadSavedHistory(root: string, type: ComponentType, id: Id, data: unknown) {
  if (!SAVED_HISTORY.has(type) || documentBinding(root, type)) return
  try {
    const path = await projectPaths.history(root, type, id)
    if (!(await getFs().exists(path))) return
    const saved = unpackHistory(await getFs().readText(path), data)
    if (saved) historyFor(keyOf(root, type, id)).load(saved.past, saved.future)
  } catch {
    // no history then
  }
}

/** Write the undo steps a few seconds after the last one, in the background. */
function saveHistorySoon(root: string, type: ComponentType, id: Id) {
  if (!SAVED_HISTORY.has(type)) return
  const key = keyOf(root, type, id)
  scheduleSave(
    `${key}|history`,
    async () => {
      const h = histories.get(key)
      const current = useDocs.getState().docs[key]
      if (!h || current === undefined) return
      const fs = getFs()
      const path = await projectPaths.history(root, type, id)
      const text = packHistory(current, h.pastStates, h.futureStates)
      if (!text) {
        if (await fs.exists(path)) await fs.remove(path)
        return
      }
      await fs.mkdir(await fs.join(await projectPaths.historyDir(root), type))
      await fs.writeTextAtomic(path, text)
    },
    3000,
  )
}

/** In a shared project the shared copy wins; a file that is not shared yet is added to it. */
async function loadDocument<T>(root: string, type: ComponentType, id: Id, createDefault: () => T): Promise<T> {
  const collab = documentBinding(root, type)
  const name = collabNames.document(type, id)
  const shared = collab?.read(name)
  if (shared !== undefined) return shared as T
  const data = await readDocument(root, type, id, createDefault)
  if (collab && (await getFs().exists(await projectPaths.document(root, type, id)))) collab.importDocument(name, data)
  return data
}

/** Big documents saved at good moments instead of a second after each change (see IDLE_SAVE_MS). */
// Draw and Texture Paint too: their stroke counter and time-lapse frames change after every stroke (the editor
// flushes them with the pixels).
const SAVE_AT_MOMENTS = new Set<string>(['pixel-art', 'sketch', 'texture-paint'])

function setDoc(root: string, type: ComponentType, id: Id, data: unknown) {
  const key = keyOf(root, type, id)
  useDocs.setState((s) => ({ docs: { ...s.docs, [key]: data } }))
  scheduleSave(key, () => writeDocument(root, type, id, useDocs.getState().docs[key]), SAVE_AT_MOMENTS.has(type) ? IDLE_SAVE_MS : undefined)
}

export interface UseDocumentResult<T> {
  /** undefined while loading. */
  data: T | undefined
  /** Apply a change. Pass `{ undoable: false }` for transient changes such as a drag in progress. */
  update(recipe: (current: T) => T, options?: { undoable?: boolean }): void
  undo(): void
  redo(): void
  canUndo: boolean
  canRedo: boolean
  /** Undo steps (oldest first) and redo steps (next one last); not available in shared projects. */
  history?: { past: readonly T[]; future: readonly T[] }
}

export function useDocument<T>(type: ComponentType, id: Id, createDefault: () => T): UseDocumentResult<T> {
  const root = useProjectStore((s) => s.root)
  const key = root ? keyOf(root, type, id) : ''
  const data = useDocs((s) => (key ? (s.docs[key] as T | undefined) : undefined))

  // createDefault only matters for the first load, so keep the latest one in a ref.
  const createDefaultRef = useRef(createDefault)
  useEffect(() => {
    createDefaultRef.current = createDefault
  })
  useEffect(() => {
    if (root) void ensureLoaded(root, type, id, createDefaultRef.current)
  }, [root, type, id])

  const update = useCallback(
    (recipe: (current: T) => T, options?: { undoable?: boolean }) => {
      if (root) updateDocument(root, type, id, recipe, options)
    },
    [root, type, id],
  )
  const undo = useCallback(() => {
    if (root) undoDocument(root, type, id)
  }, [root, type, id])
  const redo = useCallback(() => {
    if (root) redoDocument(root, type, id)
  }, [root, type, id])

  const collab = root ? documentBinding(root, type) : null
  if (collab) {
    const name = collabNames.document(type, id)
    return { data, update, undo, redo, canUndo: collab.canUndo(name), canRedo: collab.canRedo(name) }
  }
  const h = key ? historyFor(key) : null
  return { data, update, undo, redo, canUndo: !!h?.canUndo, canRedo: !!h?.canRedo, ...(h ? { history: { past: h.pastStates as readonly T[], future: h.futureStates as readonly T[] } } : {}) }
}

/** What `useDocument().update` does, usable outside React. No-op until the document is loaded. */
export function updateDocument<T>(
  root: string,
  type: ComponentType,
  id: Id,
  recipe: (current: T) => T,
  options?: { undoable?: boolean },
) {
  const key = keyOf(root, type, id)
  const current = useDocs.getState().docs[key] as T | undefined
  if (current === undefined) return
  const next = recipe(current)
  if (next === current) return
  const collab = documentBinding(root, type)
  if (collab) collab.write(collabNames.document(type, id), current, next, options)
  else if (options?.undoable !== false) {
    const h = historyFor(key)
    // Typing goes into one undo step per word, not one per letter.
    if (!(continuesTyping(key) && h.canUndo && !h.canRedo)) h.record(current)
    saveHistorySoon(root, type, id)
  }
  setDoc(root, type, id, next)
}

export function undoDocument(root: string, type: ComponentType, id: Id) {
  const collab = documentBinding(root, type)
  if (collab) return collab.undo(collabNames.document(type, id))
  const key = keyOf(root, type, id)
  const prev = historyFor(key).undo(useDocs.getState().docs[key])
  if (prev !== undefined) {
    setDoc(root, type, id, prev)
    saveHistorySoon(root, type, id)
  }
}

export function redoDocument(root: string, type: ComponentType, id: Id) {
  const collab = documentBinding(root, type)
  if (collab) return collab.redo(collabNames.document(type, id))
  const key = keyOf(root, type, id)
  const next = historyFor(key).redo(useDocs.getState().docs[key])
  if (next !== undefined) {
    setDoc(root, type, id, next)
    saveHistorySoon(root, type, id)
  }
}

/** Load a document outside React (tests, background work). */
export async function loadDocumentNow<T>(root: string, type: ComponentType, id: Id, createDefault: () => T): Promise<T> {
  await ensureLoaded(root, type, id, createDefault)
  return useDocs.getState().docs[keyOf(root, type, id)] as T
}

/** Current in-memory copy of a loaded document. */
export function peekDocument<T>(root: string, type: ComponentType, id: Id): T | undefined {
  return useDocs.getState().docs[keyOf(root, type, id)] as T | undefined
}

/** v0.24.3: give document `toId` a copy of `fromId`'s content (Duplicate in the sidebar). */
export async function copyDocument(type: ComponentType, fromId: Id, toId: Id) {
  const root = useProjectStore.getState().root
  if (!root) return
  const data = peekDocument(root, type, fromId) ?? (await loadDocument<unknown>(root, type, fromId, () => undefined))
  if (data === undefined) return // never saved: the copy starts empty like a new document
  const copy = structuredClone(data)
  documentBinding(root, type)?.importDocument(collabNames.document(type, toId), copy)
  setDoc(root, type, toId, copy)
}

/** Save a document now (ED-8: closing a component saves it), with a change still waiting in its editor. */
export async function flushDocument(type: ComponentType, id: Id) {
  const root = useProjectStore.getState().root
  if (!root) return
  await flush(`${keyOf(root, type, id)}|live`)
  await flush(keyOf(root, type, id))
}

/**
 * Like `updateDocument`, but the change is applied at a good moment (see IDLE_SAVE_MS), and saved right then.
 * For editors that keep the live text themselves (Writer), so typing does not redraw the tool or write files.
 * Each call replaces the waiting change, so `recipe` should read the editor's latest state. Anything that saves
 * the project (`flushAll`, `flushDocument`, closing, leaving the window) applies it first.
 */
export function updateDocumentLater<T>(type: ComponentType, id: Id, recipe: (current: T) => T, options?: { undoable?: boolean }) {
  const root = useProjectStore.getState().root
  if (!root) return
  const key = keyOf(root, type, id)
  scheduleSave(
    `${key}|live`,
    async () => {
      updateDocument(root, type, id, recipe, options)
      await flush(key)
    },
    IDLE_SAVE_MS,
  )
}

/**
 * A shared document changed on another device (or by undo). Updates the open
 * copy, if any, and saves the file either way so the folder stays readable.
 */
export function receiveSharedDocument(root: string, type: ComponentType, id: Id, data: unknown) {
  const key = keyOf(root, type, id)
  if (key in useDocs.getState().docs) setDoc(root, type, id, data)
  else scheduleSave(key, () => writeDocument(root, type, id, data))
}

/** A teammate deleted this document: drop it here too (its pending save becomes the delete). */
export function forgetSharedDocument(root: string, type: ComponentType, id: Id) {
  const key = keyOf(root, type, id)
  histories.delete(key)
  if (key in useDocs.getState().docs) {
    const docs = { ...useDocs.getState().docs }
    delete docs[key]
    useDocs.setState({ docs })
  }
  scheduleSave(key, async () => {
    const path = await projectPaths.document(root, type, id)
    if (await getFs().exists(path)) await getFs().remove(path)
  })
}

/** Drop cached documents when a project closes. */
export function clearDocumentCache() {
  useDocs.setState({ docs: {} })
  histories.clear()
}

/** Drop cached copies and undo history of every document of a type, e.g. after its files were deleted. */
export function forgetDocuments(type: ComponentType) {
  const root = useProjectStore.getState().root
  if (!root) return
  const prefix = `${root}|${type}/`
  useDocs.setState((s) => ({ docs: Object.fromEntries(Object.entries(s.docs).filter(([k]) => !k.startsWith(prefix))) }))
  for (const k of [...histories.keys()]) if (k.startsWith(prefix)) histories.delete(k)
}

/**
 * 0.28: every document of one tool (e.g. all Custom Lists), loaded and kept live: edits in the tool show up
 * here right away. Undefined data = still loading.
 */
export function useDocumentsOfType<T>(type: ComponentType, createDefault: () => T): { id: Id; title: string; data: T }[] {
  const root = useProjectStore((s) => s.root)
  const refs = useProjectStore((s) => s.meta?.documents)
  const docs = useDocs((s) => s.docs)
  const mine = useMemo(() => (refs ?? []).filter((d) => d.type === type), [refs, type])
  const create = useRef(createDefault)
  useEffect(() => {
    if (root) for (const d of mine) void ensureLoaded(root, type, d.id, create.current)
  }, [root, mine, type])
  return useMemo(() => (root ? mine.flatMap((d) => (keyOf(root, type, d.id) in docs ? [{ id: d.id, title: d.title, data: docs[keyOf(root, type, d.id)] as T }] : [])) : []), [root, mine, type, docs])
}
