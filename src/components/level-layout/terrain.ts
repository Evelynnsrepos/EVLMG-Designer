// Level Layout auto-tiling: terrains (like Godot's terrain sets), the neighbour bits each tile is marked
// with, and painting a terrain so every cell picks the tile whose bits match its neighbours.
import { newId, type Id } from '@/core/model'
import { artKey, cellKey } from './model'
import { hash01 } from './scatter'

/**
 * Which neighbours count: sides and corners (the 47-tile "blob" sets), sides only (16 tiles) or
 * corners only (16 tiles). Same names as Godot's terrain modes, in plain words.
 */
export type TerrainMode = 'match' | 'sides' | 'corners'

export const TERRAIN_MODES: { id: TerrainMode; label: string; hint: string }[] = [
  { id: 'match', label: 'Sides and corners', hint: 'Up to 47 tiles: every side and corner of a tile says whether the terrain goes on there' },
  { id: 'sides', label: 'Sides only', hint: '16 tiles: paths, fences, pipes and walls that join on their sides' },
  { id: 'corners', label: 'Corners only', hint: '16 tiles: ground that blends at the corners, like grass into sand' },
]

/** A terrain: tiles of one tileset marked with where the terrain continues (`tiles`: "column:row" → bits). */
export interface Terrain {
  id: Id
  name: string
  set: Id
  mode: TerrainMode
  color: string
  tiles: Record<string, number>
}

// Neighbour bits, clockwise from the top; CENTRE marks a tile as part of the terrain at all.
export const N = 1, NE = 2, E = 4, SE = 8, S = 16, SW = 32, W = 64, NW = 128, CENTRE = 256

/** The 3 × 3 parts of a tile in the tileset panel, row by row, as bits. */
export const GRID_BITS = [
  [NW, N, NE],
  [W, CENTRE, E],
  [SW, S, SE],
]

const SIDES = N | E | S | W
const CORNERS = NE | SE | SW | NW
/** The bits a mode looks at (always with the centre). */
export const modeBits = (mode: TerrainMode) => CENTRE | (mode === 'sides' ? SIDES : mode === 'corners' ? CORNERS : SIDES | CORNERS)

const COLORS = ['#2f9e44', '#1971c2', '#e8590c', '#7048e8', '#c2255c', '#0c8599']
export const newTerrain = (name: string, set: Id, count: number): Terrain => ({ id: newId(), name, set, mode: 'match', color: COLORS[count % COLORS.length], tiles: {} })

/**
 * The bits a cell needs from its neighbours. A corner only counts when both sides next to it are in the
 * terrain too, so a lone diagonal neighbour doesn't ask for a corner piece (how blob tilesets are drawn).
 */
export function neighbourBits(isIn: (x: number, y: number) => boolean, x: number, y: number, mode: TerrainMode): number {
  const n = isIn(x, y - 1), e = isIn(x + 1, y), s = isIn(x, y + 1), w = isIn(x - 1, y)
  let bits = CENTRE
  if (mode !== 'corners') bits |= (n ? N : 0) | (e ? E : 0) | (s ? S : 0) | (w ? W : 0)
  if (mode !== 'sides') {
    if (n && e && isIn(x + 1, y - 1)) bits |= NE
    if (s && e && isIn(x + 1, y + 1)) bits |= SE
    if (s && w && isIn(x - 1, y + 1)) bits |= SW
    if (n && w && isIn(x - 1, y - 1)) bits |= NW
  }
  return bits
}

const popcount = (v: number) => {
  let c = 0
  for (; v; v &= v - 1) c++
  return c
}

/**
 * The tile ("column:row") whose bits match best: the most bits the same. Several equally good tiles
 * take turns at random by cell (fixed per cell), so a terrain can have variations like Godot's.
 */
export function pickTile(t: Terrain, want: number, x: number, y: number): string | null {
  const used = modeBits(t.mode)
  let best: string[] = []
  let score = -1
  for (const [tile, bits] of Object.entries(t.tiles)) {
    if (!(bits & CENTRE)) continue
    const s = popcount(~(bits ^ want) & used)
    if (s > score) {
      score = s
      best = [tile]
    } else if (s === score) best.push(tile)
  }
  if (!best.length) return null
  return best[Math.floor(hash01(0x7e11a1, x, y) * best.length)]
}

/** The part of a layer auto-tiling works on: its picture tiles and which cell belongs to which terrain. */
export interface TerrainLayer {
  art: Record<string, string>
  terrain?: Record<string, Id>
}

/**
 * Paint (`terrainId`) or erase (`null`) the terrain on these cells, then pick the tile again for them and
 * their neighbours. Cells of other terrains are left as they are.
 */
export function paintTerrain(layer: TerrainLayer, cells: [number, number][], terrainId: Id | null, terrains: Terrain[], size: { width: number; height: number }): TerrainLayer {
  const member = { ...layer.terrain }
  const art = { ...layer.art }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < size.width && y < size.height
  const todo = new Set<string>()
  for (const [x, y] of cells) {
    if (!inside(x, y)) continue
    const k = cellKey(x, y)
    if (terrainId) member[k] = terrainId
    else if (member[k]) {
      delete member[k]
      delete art[k]
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) todo.add(cellKey(x + dx, y + dy))
  }
  const byId = new Map(terrains.map((t) => [t.id, t]))
  for (const k of todo) {
    const t = byId.get(member[k])
    if (!t) continue
    const [x, y] = k.split(',').map(Number)
    const tile = pickTile(t, neighbourBits((a, b) => member[cellKey(a, b)] === t.id, x, y, t.mode), x, y)
    if (!tile) continue
    const [col, row] = tile.split(':').map(Number)
    art[k] = artKey(t.set, col, row)
  }
  return { art, terrain: member }
}
