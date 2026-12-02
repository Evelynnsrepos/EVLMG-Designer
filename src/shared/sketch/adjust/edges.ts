/**
 * Selection edges and alpha lock for Adjustments on the CPU (premultiplied float pixels).
 * `insideOnly` makes a blur take pixels only from inside the selection, so nothing
 * see-through or white is pulled in from outside its edges. `lockAlpha` keeps every
 * pixel's opacity (alpha lock): the result only changes colours, and see-through
 * neighbours never lend their (empty) colour. The GPU does the same with the NORM,
 * MUL and LOCK shaders in shaders.ts.
 */

import type { FilterId } from './filters'

type Px = Float32Array<ArrayBuffer>

/** Filters that average neighbouring pixels: with a selection they only read pixels inside it. */
export const INSIDE_ONLY: ReadonlySet<FilterId> = new Set<FilterId>(['gaussian', 'motion', 'perspective', 'sharpen'])

/** How selected each pixel is (0..1), from a selection mask's alpha. */
export function maskWeights(img: ImageData): Float32Array {
  const d = img.data
  const m = new Float32Array(d.length / 4)
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255
  return m
}

/**
 * Run a linear filter `f` (blur) on the selected part only: f(picture × mask) / f(mask).
 * Pixels the blurred mask does not reach keep their original value.
 */
export function insideOnly(p: Px, m: Float32Array, f: (q: Px) => Px): Px {
  const pm = new Float32Array(p.length)
  const mm = new Float32Array(p.length)
  for (let i = 0; i < p.length; i++) {
    const k = m[i >> 2]
    pm[i] = p[i] * k
    mm[i] = k
  }
  const r = f(pm)
  const n = f(mm)
  for (let i = 0; i < p.length; i += 4) {
    const d = n[i + 3]
    if (d > 1e-4) {
      const a = Math.min(1, r[i + 3] / d)
      for (let c = 0; c < 3; c++) r[i + c] = Math.min(a, r[i + c] / d)
      r[i + 3] = a
    } else for (let c = 0; c < 4; c++) r[i + c] = p[i + c]
  }
  return r
}

/** Alpha lock: each pixel keeps its opacity from `orig` and takes the colour of `r` (or keeps its own where `r` has none). */
export function lockAlpha(orig: Px, r: Px): Px {
  const out = new Float32Array(orig.length)
  for (let i = 0; i < orig.length; i += 4) {
    const a = orig[i + 3]
    const ra = r[i + 3]
    if (ra > 1e-4) for (let c = 0; c < 3; c++) out[i + c] = Math.min(1, r[i + c] / ra) * a
    else for (let c = 0; c < 3; c++) out[i + c] = orig[i + c]
    out[i + 3] = a
  }
  return out
}
