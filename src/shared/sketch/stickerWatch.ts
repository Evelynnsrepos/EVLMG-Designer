// Which drawings another open tool shows live (e.g. a Storyboard panel), so Draw refreshes their picture quickly.
import { useEffect } from 'react'

const watched = new Map<string, number>()

/** Marks the drawing `id` as shown elsewhere while the calling component is mounted. */
export function useWatchSticker(id: string | null | undefined) {
  useEffect(() => {
    if (!id) return
    watched.set(id, (watched.get(id) ?? 0) + 1)
    return () => {
      const n = (watched.get(id) ?? 1) - 1
      if (n > 0) watched.set(id, n)
      else watched.delete(id)
    }
  }, [id])
}

/** True while some open tool shows the drawing `id`. */
export const stickerWatched = (id: string | null | undefined) => !!id && watched.has(id)
