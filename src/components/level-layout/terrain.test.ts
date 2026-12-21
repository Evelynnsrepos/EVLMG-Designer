// Tests for Level Layout auto-tiling: neighbour bits, picking the best tile, painting and erasing a terrain.
import { describe, expect, it } from 'vitest'
import { CENTRE, E, N, NE, S, SE, SW, W, NW, neighbourBits, paintTerrain, pickTile, type Terrain } from './terrain'

// A sides-only path: tiles for a lone cell, a horizontal piece and a vertical piece.
const path: Terrain = { id: 't', name: 'Path', set: 's', mode: 'sides', color: '#000', tiles: { '0:0': CENTRE, '1:0': CENTRE | E | W, '2:0': CENTRE | N | S, '3:0': CENTRE | E, '4:0': CENTRE | W } }

describe('auto-tiling', () => {
  it('needs both sides for a corner', () => {
    const cells = new Set(['0,0', '1,0'])
    const isIn = (x: number, y: number) => cells.has(`${x},${y}`)
    // diagonal NE only plus north: no NE corner without east
    expect(neighbourBits(isIn, 0, 1, 'match') & NE).toBe(0)
    const full = () => true
    expect(neighbourBits(full, 5, 5, 'match')).toBe(CENTRE | N | NE | E | SE | S | SW | W | NW)
    expect(neighbourBits(full, 5, 5, 'sides')).toBe(CENTRE | N | E | S | W)
  })
  it('picks the tile with the most matching bits', () => {
    expect(pickTile(path, CENTRE | E | W, 0, 0)).toBe('1:0')
    expect(pickTile(path, CENTRE | N | S, 0, 0)).toBe('2:0')
    expect(pickTile(path, CENTRE, 0, 0)).toBe('0:0')
  })
  it('paints a line with ends and a middle, and erasing fixes the neighbours', () => {
    const size = { width: 5, height: 3 }
    let l = paintTerrain({ art: {} }, [[1, 1], [2, 1], [3, 1]], 't', [path], size)
    expect(l.art['1,1']).toBe('s:3:0')
    expect(l.art['2,1']).toBe('s:1:0')
    expect(l.art['3,1']).toBe('s:4:0')
    l = paintTerrain(l, [[3, 1]], null, [path], size)
    expect(l.art['3,1']).toBeUndefined()
    expect(l.art['2,1']).toBe('s:4:0')
    expect(l.terrain?.['3,1']).toBeUndefined()
  })
})
