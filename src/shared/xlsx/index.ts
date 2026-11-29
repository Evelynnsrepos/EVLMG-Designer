/**
 * .xlsx/.xls/.ods files through SheetJS, loaded only when used (it is large).
 * shortcut: cell values only (formulas come in as their last results, styles are dropped); add formulas when someone needs them.
 */
export interface SheetRows {
  name: string
  rows: string[][]
}

export const SHEET_FILE = /\.(xlsx|xlsm|xls|ods)$/i

const text = (v: unknown): string => {
  if (v == null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

/** Every sheet of a workbook file as rows of text (numbers as plain numbers, dates as 2026-10-03). */
export async function readWorkbook(bytes: ArrayBuffer): Promise<SheetRows[]> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(bytes, { type: 'array', cellDates: true, dense: true })
  return wb.SheetNames.map((name) => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: true })
    return { name, rows: rows.map((r) => r.map(text)) }
  })
}

/** Save sheets as an .xlsx file. Number-looking text is written as numbers so it adds up in the spreadsheet program. */
export async function writeWorkbook(sheets: { name: string; rows: unknown[][] }[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const used = new Set<string>()
  for (const s of sheets) {
    // Excel: at most 31 characters, none of : \ / ? * [ ], unique ignoring case.
    const base = s.name.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Sheet'
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`
    used.add(name.toLowerCase())
    const rows = s.rows.map((r) => r.map((v) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v)))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name)
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
}
