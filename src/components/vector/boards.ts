/**
 * More drawings in one file (an icon set, or a button's states) and stretch edges (9-slice) for frames and panels.
 * Extra drawings sit to the right of the first one, all the same size; each exports as its own picture.
 */
import { newId } from '@/core/model'
import type { Scene } from '@/shared/canvas'
import { shade, type VectorDoc, type VectorNode } from './model'

export type ButtonState = 'hover' | 'pressed' | 'disabled'

export interface Board {
  id: string
  name: string
  x: number
  y: number
  /** Made by "Button states": how its copies were changed. */
  mode?: ButtonState
}

/** Edges that keep their size when the picture is stretched, in drawing pixels. */
export interface Slice {
  left: number
  top: number
  right: number
  bottom: number
}

export const STATE_NAMES: Record<ButtonState, string> = { hover: 'Hover', pressed: 'Pressed', disabled: 'Disabled' }
export const MAIN_BOARD = 'main'

/** Every drawing in the file, the first one included (named after the file). */
export function boardsOf(d: Pick<VectorDoc, 'boards'>, title: string): Board[] {
  return [{ id: MAIN_BOARD, name: title, x: 0, y: 0 }, ...(d.boards ?? [])]
}

/** Where the next drawing goes: right of the last one, with a gap. */
export function nextBoardSpot(d: Pick<VectorDoc, 'boards' | 'artboard'>) {
  const gap = Math.max(16, Math.round(d.artboard.width / 4))
  const last = Math.max(0, ...(d.boards ?? []).map((b) => b.x))
  return { x: last + d.artboard.width + gap, y: 0 }
}

/** Is the item's middle on this drawing? */
export const onBoard = (b: { x: number; y: number }, w: number, h: number, mid: { x: number; y: number }) => mid.x >= b.x && mid.x < b.x + w && mid.y >= b.y && mid.y < b.y + h

const colourKeys = ['fillColor', 'fill2Color', 'strokeColor', 'textColor'] as const
const grey = (hex: string) => {
  const v = parseInt(hex.replace('#', '').slice(0, 6).padEnd(6, '0'), 16)
  const l = Math.round(0.3 * ((v >> 16) & 255) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255))
  return `#${((1 << 24) | (l << 16) | (l << 8) | l).toString(16).slice(1)}`
}

/** One item changed for a button state: hover a bit lighter, pressed darker and a little lower, disabled grey and faded. */
export function stateLook<N extends VectorNode>(n: N, state: ButtonState, height: number): N {
  const out: Record<string, unknown> = { ...n }
  const recolour = (c: string) => (!c.startsWith('#') ? c : state === 'hover' ? shade(c, 0.15) : state === 'pressed' ? shade(c, -0.15) : grey(c))
  for (const k of colourKeys) if (typeof out[k] === 'string') out[k] = recolour(out[k] as string)
  if (state === 'pressed') out.y = n.y + Math.max(1, Math.round(height / 64))
  if (state === 'disabled') out.opacity = ((out.opacity as number | undefined) ?? 1) * 0.55
  return out as N
}

/** Copies of the first drawing's items onto a state drawing; groups, frames and repeats get new ids so the copies stand alone. */
export function copyForState(scene: Scene<VectorNode>, items: VectorNode[], to: Board, height: number): Scene<VectorNode> {
  const ids = new Map<string, string>()
  const fresh = (id: string | undefined) => (id ? (ids.get(id) ?? (ids.set(id, newId()), ids.get(id)!)) : undefined)
  const copies = items
    .filter((n) => !n.linked)
    .map((n) => ({ ...stateLook(n, to.mode!, height), id: fresh(n.id)!, x: n.x + to.x, y: n.y + to.y, groupId: fresh(n.groupId), clipId: fresh(n.clipId), repeat: n.repeat && { ...n.repeat, cx: n.repeat.cx + to.x, cy: n.repeat.cy + to.y } }) as VectorNode)
  return { ...scene, nodes: [...scene.nodes, ...copies] }
}

/** A Godot StyleBoxTexture: the picture from the sheet, with edges that keep their size when a panel or button stretches. */
export function godotStyleBox(sheetPath: string, x: number, y: number, w: number, h: number, m: Slice) {
  const r = (v: number) => Math.round(v * 100) / 100
  return `[gd_resource type="StyleBoxTexture" load_steps=2 format=3]\n\n[ext_resource type="Texture2D" path="${sheetPath}" id="1"]\n\n[resource]\ntexture = ExtResource("1")\nregion_rect = Rect2(${x}, ${y}, ${w}, ${h})\ntexture_margin_left = ${r(m.left)}\ntexture_margin_top = ${r(m.top)}\ntexture_margin_right = ${r(m.right)}\ntexture_margin_bottom = ${r(m.bottom)}\n`
}
