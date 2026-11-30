import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryFs, setFs } from '../fs'
import { readDocument } from '../project'
import { flushAll, flushDocument, loadDocumentNow, peekDocument, updateDocumentLater, useProjectStore } from '.'

describe('updateDocumentLater', () => {
  beforeEach(() => setFs(new MemoryFs()))
  afterEach(async () => {
    await useProjectStore.getState().close()
  })

  const open = async () => {
    const store = useProjectStore.getState()
    await store.create({ name: 'Book', description: '', components: ['writer'] })
    const root = useProjectStore.getState().root!
    const doc = store.addDocument('writer', 'Chapter')
    await loadDocumentNow(root, 'writer', doc.id, () => ({ text: '' }))
    return { root, id: doc.id }
  }

  it('waits for a good moment, keeps only the latest change, and saves it when the document is flushed', async () => {
    const { root, id } = await open()
    updateDocumentLater<{ text: string }>('writer', id, () => ({ text: 'a' }))
    updateDocumentLater<{ text: string }>('writer', id, () => ({ text: 'ab' }))
    expect(peekDocument(root, 'writer', id)).toEqual({ text: '' })
    await flushDocument('writer', id)
    expect(peekDocument(root, 'writer', id)).toEqual({ text: 'ab' })
    expect(await readDocument(root, 'writer', id, () => null)).toEqual({ text: 'ab' })
  })

  it('is saved by flushAll too (leaving the window, closing the project)', async () => {
    const { root, id } = await open()
    updateDocumentLater<{ text: string }>('writer', id, () => ({ text: 'never lost' }))
    await flushAll(root)
    expect(await readDocument(root, 'writer', id, () => null)).toEqual({ text: 'never lost' })
  })
})
