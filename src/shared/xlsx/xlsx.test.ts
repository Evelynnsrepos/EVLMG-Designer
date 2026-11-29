import { describe, expect, it } from 'vitest'
import { readWorkbook, writeWorkbook } from '.'

describe('xlsx', () => {
  it('saves sheets and reads them back', async () => {
    const bytes = await writeWorkbook([
      { name: 'Items', rows: [['Name', 'Damage'], ['Sword', '12'], ['Bow', 7.5]] },
      { name: 'items', rows: [['a:b?', true]] },
      { name: 'x'.repeat(40), rows: [] },
    ])
    const sheets = await readWorkbook(bytes.buffer as ArrayBuffer)
    expect(sheets.map((s) => s.name)).toEqual(['Items', 'items 2', 'x'.repeat(31)])
    expect(sheets[0].rows).toEqual([['Name', 'Damage'], ['Sword', '12'], ['Bow', '7.5']])
    expect(sheets[1].rows).toEqual([['a:b?', 'TRUE']])
    expect(sheets[2].rows).toEqual([])
  })
})
