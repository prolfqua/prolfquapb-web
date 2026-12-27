import { TabulatorFull as Tabulator } from 'tabulator-tables'
import 'tabulator-tables/dist/css/tabulator.min.css'
import { volcano } from './charts.ts'
import type { Result } from './types.ts'

const rank = ['contrast', 'fasta_gene_names', 'protein_Id', 'peptide_Id', 'estimate', 'FDR', 'p.value', 'significant']
const caption: Record<string, string> = {
  protein_Id: 'Protein',
  peptide_Id: 'Peptide',
  fasta_gene_names: 'Gene',
  inferred_winning_proteins: 'Winning proteins',
  inferred_subsumed_proteins: 'Subsumed proteins',
  inferred_group_peptide_count: 'Peptides in group',
  inferred_group_protein_count: 'Proteins in group',
  estimate: 'Log₂ FC',
  'p.value': 'p-value',
  significant: 'Significant',
  contrast: 'Contrast'
}

export function table(el: HTMLElement, rows: object[], index?: string) {
  const fields = Object.keys(rows[0] ?? {})
  const keys = [...rank.filter((k) => fields.includes(k)), ...fields.filter((k) => !rank.includes(k))]
  return new Tabulator(el, {
    ...(index ? { index, selectableRows: 1 } : {}),
    data: rows,
    height: 440,
    layout: 'fitDataStretch',
    columns: keys.map((field) => ({
      field,
      title: caption[field] ?? field,
      headerFilter: 'input',
      maxWidth: 330,
      minWidth: 110,
      formatter: (cell) => {
        const value = cell.getValue()
        const span = document.createElement('span')
        span.textContent = typeof value === 'number' ? String(Number(value.toPrecision(5))) : String(value ?? '')
        return span
      }
    })),
    nestedFieldSeparator: false
  })
}

export async function resultsTable(el: HTMLElement, chart: HTMLElement, selection: HTMLElement, rows: Result[]) {
  const hint = 'Select a point or row to highlight the same feature in both views. Table filters also filter the plot.'
  selection.textContent = hint
  const plot = await volcano(chart, rows, (id) => {
    const row = grid.getRow(id)
    grid.deselectRow()
    row.select()
    void row.scrollTo('center', false)
  })
  const grid = table(el, rows, rows[0]?.peptide_Id != null ? 'peptide_Id' : 'protein_Id')
  grid.on('rowSelectionChanged', ([row]: Result[]) => {
    void plot.highlight(row)
    if (!row) {
      selection.textContent = hint
      return
    }
    const id = row.peptide_Id ?? row.protein_Id
    const value = (n: number | null) => Number.isFinite(n) ? String(Number(n!.toPrecision(5))) : 'unavailable'
    selection.textContent = id + ' · Log₂ FC ' + value(row.estimate) + ' · FDR ' + value(row.FDR) +
      (Number.isFinite(row.estimate) && Number.isFinite(row.FDR) ? '' : ' · No point to plot')
  })
  grid.on('tableBuilt', () => {
    grid.on('dataFiltered', (_, active) => {
      grid.deselectRow()
      void plot.filter(active.map((row) => row.getData() as Result))
    })
  })
  return grid
}
