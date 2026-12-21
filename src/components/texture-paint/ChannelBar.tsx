// Texture Paint bars: the channel tabs (colour, roughness, metal, height) with the value slider for
// grey channels, and the bar for putting a material from Material Lab on the model.
import { Check, Layers, MousePointerClick, Package, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { CHANNELS, channelInfo, type ChannelKey } from './channels'

const UI = {
  channels: 'Texture channels',
  add: (name: string) => `Add a ${name.toLowerCase()} channel: its own layers, painted in greys`,
  remove: 'Remove this channel and everything painted on it',
  value: 'Value',
  valueHint: 'The grey to paint with: 0 % is black, 100 % is white',
  material: 'Material',
  across: 'Repeats',
  acrossHint: 'How many times the material repeats across the texture. More repeats = smaller pattern on the model',
  whole: 'On the whole model',
  wholeHint: 'A new layer in every channel the material has (one undo step in each channel)',
  part: 'Click parts',
  partHint: 'Click pieces of the model to put the material there; the Fill choice on the left says what counts as a piece',
  partNeedsCore: 'Clicking parts needs the installed app',
  done: 'Done',
  has: (names: string[]) => `Has ${names.join(', ').toLowerCase()}`,
}

/** The channel tabs over the texture editor. Missing channels show a + and are added on click. */
export function ChannelBar({ channel, present, onPick, onRemove, onValue }: {
  channel: ChannelKey
  present: ChannelKey[]
  onPick(key: ChannelKey): void
  onRemove(key: ChannelKey): void
  onValue(v: number): void
}) {
  const [value, setValue] = useState(0.5)
  return (
    <div className="tp-channels" role="tablist" aria-label={UI.channels}>
      <Layers size={14} aria-hidden />
      {CHANNELS.map((c) => {
        const has = present.includes(c.key)
        return (
          <button
            key={c.key}
            role="tab"
            aria-selected={channel === c.key}
            className={`tp-channel${channel === c.key ? ' is-on' : ''}${has ? '' : ' is-missing'}`}
            title={has ? c.hint : UI.add(c.label)}
            onClick={() => onPick(c.key)}
          >
            {has ? '' : '+ '}
            {c.label}
          </button>
        )
      })}
      {channel !== 'color' && (
        <>
          <label className="tp-value" title={UI.valueHint}>
            {UI.value}
            <input
              type="range" min={0} max={1} step={0.01} value={value}
              onChange={(e) => {
                setValue(+e.target.value)
                onValue(+e.target.value)
              }}
            />
            <span className="tp-swatch" style={{ background: `rgb(${value * 255},${value * 255},${value * 255})` }} />
            {Math.round(value * 100)} %
          </label>
          <button className="btn btn-ghost" title={UI.remove} aria-label={UI.remove} onClick={() => onRemove(channel)}>
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
  )
}

/** A material sent from Material Lab: its name and one picture per channel, in the project's assets. */
export interface IncomingMaterial {
  name: string
  maps: Partial<Record<ChannelKey, string>>
}

/** Put a material on the model: on all of it, or on the parts clicked while "Click parts" is on. */
export function MaterialBar({ material, across, onAcross, clicking, canClick, busy, onWhole, onClickParts, onDone }: {
  material: IncomingMaterial
  across: number
  onAcross(n: number): void
  clicking: boolean
  canClick: boolean
  busy: boolean
  onWhole(): void
  onClickParts(on: boolean): void
  onDone(): void
}) {
  const names = CHANNELS.filter((c) => material.maps[c.key]).map((c) => channelInfo(c.key).label)
  return (
    <div className="tp-wear tp-material" role="group" aria-label={`${UI.material}: ${material.name}`}>
      <Package size={14} aria-hidden />
      <strong title={UI.has(names)}>{material.name}</strong>
      <label title={UI.acrossHint}>
        {UI.across}
        <select value={across} onChange={(e) => onAcross(+e.target.value)}>
          {[1, 2, 4, 8, 16].map((n) => (
            <option key={n} value={n}>
              {n} × {n}
            </option>
          ))}
        </select>
      </label>
      <button className="btn btn-ghost" title={UI.wholeHint} disabled={busy} onClick={onWhole}>
        {UI.whole}
      </button>
      <button className={`btn btn-ghost${clicking ? ' is-on' : ''}`} aria-pressed={clicking} title={canClick ? UI.partHint : UI.partNeedsCore} disabled={!canClick || busy} onClick={() => onClickParts(!clicking)}>
        <MousePointerClick size={14} /> {UI.part}
      </button>
      <button className="btn btn-ghost" onClick={onDone}>
        <Check size={14} /> {UI.done}
      </button>
    </div>
  )
}
