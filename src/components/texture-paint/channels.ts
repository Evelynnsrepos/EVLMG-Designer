// Texture Paint channels: colour, roughness, metal and height, each its own layer stack, plus
// rendering a channel without an open editor, material layers waiting for their channel, and the
// height-to-normal conversion used by the exports.
import { importAssetFromBlob, resolveAssetPath } from '@/core/assets'
import { getFs } from '@/core/fs'
import { createSketchDoc, SketchEngine, type SketchDoc } from '@/shared/sketch'

export type ChannelKey = 'color' | 'roughness' | 'metal' | 'height'

/** The channels in plain words; `fill` is the starting grey of a new channel (what the model looks like before any paint). */
export const CHANNELS: { key: ChannelKey; label: string; hint: string; fill: string }[] = [
  { key: 'color', label: 'Colour', hint: 'The colours of the model', fill: '#ffffff' },
  { key: 'roughness', label: 'Roughness', hint: 'Black = shiny and wet, white = dull and dry', fill: '#d9d9d9' },
  { key: 'metal', label: 'Metal', hint: 'White where it is metal, black where it is not', fill: '#000000' },
  { key: 'height', label: 'Height', hint: 'Bright = raised, dark = sunk in. Mid grey is flat', fill: '#808080' },
]

export const channelInfo = (key: ChannelKey) => CHANNELS.find((c) => c.key === key)!

/** A material layer waiting for its channel's editor to open, so it goes in as an undo step of that channel. */
export interface PendingLayer {
  name: string
  /** The picture, stretched over the whole texture. */
  image: string
  /** Bright = shown; missing = everywhere. */
  mask?: string | null
}

/** Stored next to the colour layers (which stay the document's own, so older files open unchanged). */
export interface ChannelFields {
  /** Roughness, metal and height stacks; missing = not added yet. */
  channels?: Partial<Record<Exclude<ChannelKey, 'color'>, SketchDoc>>
  /** Material layers not yet in their channel's layer list (see PendingLayer). */
  pending?: Partial<Record<ChannelKey, PendingLayer[]>>
}

/** A new channel of the texture's size, filled with the channel's neutral grey. */
export const createChannel = (key: ChannelKey, width: number, height: number): SketchDoc => ({ ...createSketchDoc(width, height), backgroundColor: channelInfo(key).fill })

/** The grey for a 0..1 value, as the colour to paint a channel with. */
export const grey = (v: number) => {
  const h = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')
  return `#${h}${h}${h}`
}

async function loadBitmap(root: string, path: string): Promise<ImageBitmap | null> {
  try {
    const bytes = await getFs().readBinary(await resolveAssetPath(root, path))
    return await createImageBitmap(new Blob([bytes as BlobPart]))
  } catch {
    return null
  }
}

/** Draw a picture over `out`, shown only where its mask is bright. */
export function drawMasked(out: CanvasRenderingContext2D, picture: CanvasImageSource, mask: CanvasImageSource | null) {
  const { width, height } = out.canvas
  if (!mask) return out.drawImage(picture, 0, 0, width, height)
  const c = Object.assign(document.createElement('canvas'), { width, height })
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(mask, 0, 0, width, height)
  const m = g.getImageData(0, 0, width, height)
  g.clearRect(0, 0, width, height)
  g.drawImage(picture, 0, 0, width, height)
  const p = g.getImageData(0, 0, width, height)
  for (let i = 0; i < p.data.length; i += 4) p.data[i + 3] = (p.data[i + 3] * m.data[i]) / 255
  g.putImageData(p, 0, 0)
  out.drawImage(c, 0, 0)
}

/**
 * A channel's picture without an open editor: its saved layers flattened by a short-lived engine, with
 * the waiting material layers on top. Used for the 3D view and the exports of channels not being painted.
 */
export async function renderChannel(root: string, doc: SketchDoc, pending: PendingLayer[] = []): Promise<HTMLCanvasElement> {
  const engine = new SketchEngine(doc.width, doc.height)
  try {
    await Promise.all(
      doc.layers.filter((l) => l.kind !== 'group' && l.image).map(async (l) => engine.setLayerImage(l.id, await loadBitmap(root, l.image!))),
    )
    const out = Object.assign(document.createElement('canvas'), { width: doc.width, height: doc.height })
    const g = out.getContext('2d')!
    g.drawImage(engine.render({ ...doc, layers: doc.layers.filter((l) => !l.private) }, true), 0, 0)
    for (const p of pending) {
      const pic = await loadBitmap(root, p.image)
      if (pic) drawMasked(g, pic, p.mask ? await loadBitmap(root, p.mask) : null)
    }
    return out
  } finally {
    engine.destroy()
  }
}

/** Load a waiting layer's picture and mask, for putting it into an open editor. */
export async function loadPending(root: string, p: PendingLayer) {
  return { picture: await loadBitmap(root, p.image), mask: p.mask ? await loadBitmap(root, p.mask) : null }
}

/** Save a canvas into the project's assets; returns its path. */
export async function saveCanvas(root: string, c: HTMLCanvasElement, name: string): Promise<string | null> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'))
  return blob ? ((await importAssetFromBlob(root, blob, 'image', name))?.path ?? null) : null
}

/** A tileable picture repeated `across` times over a texture of the given size (materials are made to tile). */
export function tiled(src: CanvasImageSource & { width: number; height: number }, size: { width: number; height: number }, across: number): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), size)
  const g = c.getContext('2d')!
  const w = size.width / across
  const h = size.height / across
  for (let y = 0; y < across; y++) for (let x = 0; x < across; x++) g.drawImage(src, x * w, y * h, w, h)
  return c
}

/**
 * A tangent-space normal map from a height picture (bright = raised), for engines that take normal maps
 * (GLB has no height). `strength` scales the slopes; edges wrap, since textures tile.
 */
export function heightToNormal(heightPx: Uint8ClampedArray, width: number, height: number, strength = 2): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const at = (x: number, y: number) => heightPx[(((y + height) % height) * width + ((x + width) % width)) * 4] / 255
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * width + x) * 4
      out[i] = Math.round((-dx / len) * 127.5 + 127.5)
      // glTF normal maps are Y up (OpenGL style), and the picture's y runs down.
      out[i + 1] = Math.round((dy / len) * 127.5 + 127.5)
      out[i + 2] = Math.round((1 / len) * 127.5 + 127.5)
      out[i + 3] = 255
    }
  return out
}

/** heightToNormal on canvases. */
export function normalCanvas(heightCanvas: HTMLCanvasElement, strength = 2): HTMLCanvasElement {
  const { width, height } = heightCanvas
  const px = heightCanvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height).data
  const c = Object.assign(document.createElement('canvas'), { width, height })
  c.getContext('2d')!.putImageData(new ImageData(heightToNormal(px, width, height, strength) as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return c
}

/** A plain 2D copy of a picture (the live ones may be shared with an editor or drawn by the GPU). */
export function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: src.width, height: src.height })
  c.getContext('2d')!.drawImage(src, 0, 0)
  return c
}
