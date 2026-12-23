/**
 * Ready-made practice models for Texture Paint (a cube and a ball), written as OBJ text with UVs,
 * so someone without a model file of their own can try the tool right away.
 */

export type SampleModel = 'cube' | 'ball'

export const SAMPLE_NAMES: Record<SampleModel, string> = { cube: 'Practice cube.obj', ball: 'Practice ball.obj' }

/** A cube whose six faces sit side by side on the texture (3 × 2 grid), each its own square. */
function cubeObj(): string {
  const v = [
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  ]
  // Each face: four corners counter-clockwise seen from outside.
  const faces = [
    [0, 1, 2, 3], // front
    [5, 4, 7, 6], // back
    [1, 5, 6, 2], // right
    [4, 0, 3, 7], // left
    [3, 2, 6, 7], // top
    [4, 5, 1, 0], // bottom
  ]
  const lines = v.map((p) => `v ${p.join(' ')}`)
  faces.forEach((_, i) => {
    const x = (i % 3) / 3
    const y = Math.floor(i / 3) / 2
    const pad = 0.01
    lines.push(`vt ${x + pad} ${y + pad}`, `vt ${x + 1 / 3 - pad} ${y + pad}`, `vt ${x + 1 / 3 - pad} ${y + 0.5 - pad}`, `vt ${x + pad} ${y + 0.5 - pad}`)
  })
  faces.forEach((f, i) => lines.push(`f ${f.map((c, k) => `${c + 1}/${i * 4 + k + 1}`).join(' ')}`))
  return lines.join('\n') + '\n'
}

/** A UV sphere: the texture wraps around it like a world map. */
function ballObj(rings = 24, segments = 48): string {
  const lines: string[] = []
  for (let r = 0; r <= rings; r++) {
    const lat = Math.PI * (r / rings)
    for (let s = 0; s <= segments; s++) {
      const lon = 2 * Math.PI * (s / segments)
      const p = `${(Math.sin(lat) * Math.cos(lon)).toFixed(5)} ${Math.cos(lat).toFixed(5)} ${(-Math.sin(lat) * Math.sin(lon)).toFixed(5)}`
      // On a unit ball the normal is the point itself: smooth shading instead of facets.
      lines.push(`v ${p}`, `vn ${p}`)
      lines.push(`vt ${(s / segments).toFixed(5)} ${(1 - r / rings).toFixed(5)}`)
    }
  }
  const at = (r: number, s: number) => r * (segments + 1) + s + 1
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < segments; s++) {
      const a = at(r, s)
      const b = at(r + 1, s)
      const c = at(r + 1, s + 1)
      const d = at(r, s + 1)
      lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c} ${d}/${d}/${d}`)
    }
  return lines.join('\n') + '\n'
}

export function sampleObj(kind: SampleModel): string {
  return kind === 'cube' ? cubeObj() : ballObj()
}
