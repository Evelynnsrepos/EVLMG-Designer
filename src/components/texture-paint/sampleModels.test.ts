// Checks the practice models are valid OBJ: every face points at vertices and UVs that exist.
import { describe, expect, it } from 'vitest'
import { sampleObj } from './sampleModels'

describe('practice models', () => {
  for (const kind of ['cube', 'ball'] as const)
    it(`${kind} faces use existing vertices and UVs`, () => {
      const lines = sampleObj(kind).trim().split('\n')
      const v = lines.filter((l) => l.startsWith('v ')).length
      const vt = lines.filter((l) => l.startsWith('vt ')).length
      const faces = lines.filter((l) => l.startsWith('f '))
      expect(faces.length).toBeGreaterThan(5)
      for (const f of faces)
        for (const c of f.slice(2).split(' ')) {
          const [a, b] = c.split('/').map(Number)
          expect(a >= 1 && a <= v && b >= 1 && b <= vt).toBe(true)
        }
    })
})
