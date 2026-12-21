// Level Layout's Auto-tile panel: the project's terrains, which tileset and mode each uses, and how to
// mark tiles. Shown on the right while the Auto-tile tool is picked.
import { Plus, Trash2 } from 'lucide-react'
import type { Tileset } from './model'
import { TERRAIN_MODES, type Terrain, type TerrainMode } from './terrain'

interface Props {
  terrains: Terrain[]
  current?: Terrain
  tilesets: Tileset[]
  onPick(id: string): void
  onAdd(): void
  onRemove(t: Terrain): void
  change(id: string, patch: Partial<Terrain>): void
}

export function TerrainPanel({ terrains, current: t, tilesets, onPick, onAdd, onRemove, change }: Props) {
  const marked = t ? Object.values(t.tiles).filter((b) => b & 256).length : 0
  return (
    <div className="lv-scatter">
      <strong>
        Auto-tile
        <button className="icon-btn" title={tilesets.length ? 'New terrain' : 'Add a tileset first'} aria-label="New terrain" disabled={!tilesets.length} onClick={onAdd}>
          <Plus size={14} />
        </button>
      </strong>
      {!tilesets.length && <p className="muted lv-layers-hint">Add a tileset in the panel below first: a terrain is made from its tiles.</p>}
      {terrains.length > 0 && (
        <div className="lv-scatter-set">
          <select className="input" aria-label="Terrain" value={t?.id} onChange={(e) => onPick(e.target.value)}>
            {terrains.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {t && (
            <button className="icon-btn" title="Delete this terrain (tiles already painted stay)" aria-label="Delete terrain" onClick={() => onRemove(t)}>
              <Trash2 size={13} />
            </button>
          )}
        </div>
      )}
      {t && (
        <div className="lv-scatter-controls">
          <input className="input" aria-label="Terrain name" value={t.name} onChange={(e) => change(t.id, { name: e.target.value })} />
          <label>
            Tileset
            <select className="input" value={t.set} onChange={(e) => change(t.id, { set: e.target.value })}>
              {tilesets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label title={TERRAIN_MODES.find((m) => m.id === t.mode)?.hint}>
            Joins on
            <select className="input" value={t.mode} onChange={(e) => change(t.id, { mode: e.target.value as TerrainMode })}>
              {TERRAIN_MODES.map((m) => (
                <option key={m.id} value={m.id} title={m.hint}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Colour of the marks
            <input type="color" value={t.color} onChange={(e) => change(t.id, { color: e.target.value })} />
          </label>
        </div>
      )}
      {t && (
        <p className="muted lv-layers-hint">
          {marked ? `${marked} tiles marked. ` : ''}
          Mark tiles in the tileset panel below: click the middle of a tile to make it part of this terrain, then click (or drag over) its
          {t.mode === 'sides' ? ' sides' : t.mode === 'corners' ? ' corners' : ' sides and corners'} where the terrain goes on. Then paint on the level: each cell
          picks the tile whose marks fit its neighbours. Tiles with the same marks take turns at random. Right-click takes the terrain away.
        </p>
      )}
    </div>
  )
}
