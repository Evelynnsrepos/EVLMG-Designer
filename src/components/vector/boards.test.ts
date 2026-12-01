import { describe, expect, it } from 'vitest'
import { boardsOf, copyForState, godotStyleBox, nextBoardSpot, stateLook } from './boards'
import { createVectorDoc, makeShape } from './model'

describe('more drawings in one file', () => {
  it('places new drawings to the right and lists the first one too', () => {
    const d = createVectorDoc()
    d.artboard = { width: 64, height: 64 }
    expect(nextBoardSpot(d)).toEqual({ x: 80, y: 0 })
    d.boards = [{ id: 'b', name: 'Two', x: 80, y: 0 }]
    expect(nextBoardSpot(d)).toEqual({ x: 160, y: 0 })
    expect(boardsOf(d, 'Sword').map((b) => b.name)).toEqual(['Sword', 'Two'])
  })

  it('makes button states with new ids', () => {
    const d = createVectorDoc()
    const l = d.scene.layers[0].id
    const s = { ...makeShape(l, 'rect', 4, 4, 20, 20, { fillColor: '#808080' }), groupId: 'g' }
    expect(stateLook(s, 'pressed', 64).y).toBe(5)
    expect(stateLook(s, 'disabled', 64).fillColor).toBe('#808080')
    expect(stateLook(s, 'hover', 64).fillColor).not.toBe('#808080')
    const sc = copyForState({ ...d.scene, nodes: [s] }, [s], { id: 'h', name: 'Hover', x: 100, y: 0, mode: 'hover' }, 64)
    expect(sc.nodes).toHaveLength(2)
    expect(sc.nodes[1].id).not.toBe(s.id)
    expect(sc.nodes[1].groupId).not.toBe('g')
    expect(sc.nodes[1].x).toBe(104)
  })

  it('writes a Godot style box with stretch edges', () => {
    const t = godotStyleBox('res://icons/icons.png', 0, 64, 64, 64, { left: 8, top: 8, right: 8, bottom: 12.5 })
    expect(t).toContain('type="StyleBoxTexture"')
    expect(t).toContain('region_rect = Rect2(0, 64, 64, 64)')
    expect(t).toContain('texture_margin_bottom = 12.5')
  })
})
