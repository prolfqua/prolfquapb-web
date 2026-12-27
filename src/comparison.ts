import type { AlignedResult } from './types.ts'

export const groups = {
  neither: { label: 'Neither', color: '#8299ae' },
  untested: { label: 'FDR unavailable', color: '#b2a28a' },
  both: { label: 'Both', color: '#078677' },
  x: { label: 'X only', color: '#156ba8' },
  y: { label: 'Y only', color: '#d75c35' }
}

export interface PairedPoint {
  id: string
  x: number
  y: number
  group: keyof typeof groups
}

function significance(a: number | null, b: number | null): PairedPoint['group'] {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return 'untested'
  if (a < 0.1) return b < 0.1 ? 'both' : 'x'
  return b < 0.1 ? 'y' : 'neither'
}

export function pairedResults(rows: AlignedResult[], contrast: string, x: string, y: string) {
  const features = new Map<string, { a?: AlignedResult; b?: AlignedResult }>()
  for (const row of rows) {
    if (row.contrast !== contrast || (row.method !== x && row.method !== y)) continue
    const id = row.peptide_Id ?? row.protein_Id!
    const pair = features.get(id) ?? {}
    if (row.method === x) pair.a = row
    else pair.b = row
    features.set(id, pair)
  }
  const fc: PairedPoint[] = []
  const fdr: PairedPoint[] = []
  for (const [id, { a, b }] of features) {
    if (!a || !b) continue
    const group = significance(a.FDR, b.FDR)
    if (Number.isFinite(a.effect) && Number.isFinite(b.effect)) fc.push({ id, x: a.effect!, y: b.effect!, group })
    if (group !== 'untested') fdr.push({ id, x: a.FDR!, y: b.FDR!, group })
  }
  return { fc, fdr, total: features.size }
}
