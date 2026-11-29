import { localized } from '@/shared/i18n'

/** Import and export texts (English, German). */
export const IO_UI = localized(
  {
    import: 'Import',
    importTitle: 'Import a CSV or Excel file (.xlsx, .xls, .ods): each of its sheets becomes a new sheet',
    exportCSV: 'Export CSV',
    exportCSVTitle: 'Save this sheet as a CSV file',
    exportXlsx: 'Export .xlsx',
    exportXlsxTitle: 'Save all sheets as an Excel file (.xlsx), with the values the formulas show',
    saveXlsx: 'Export as Excel file',
    cantOpen: (name: string) => `${name} could not be opened as a spreadsheet file.`,
  },
  {
    import: 'Importieren',
    importTitle: 'Eine CSV- oder Excel-Datei (.xlsx, .xls, .ods) importieren: jede ihrer Tabellen wird eine neue Tabelle',
    exportCSV: 'Als CSV exportieren',
    exportCSVTitle: 'Diese Tabelle als CSV-Datei speichern',
    exportXlsx: 'Als .xlsx exportieren',
    exportXlsxTitle: 'Alle Tabellen als Excel-Datei (.xlsx) speichern, mit den Werten, die die Formeln zeigen',
    saveXlsx: 'Als Excel-Datei exportieren',
    cantOpen: (name: string) => `${name} ließ sich nicht als Tabellendatei öffnen.`,
  },
)
