import assert from 'node:assert/strict'
import test from 'node:test'
import { pairedResults } from '../../src/comparison.ts'

test('matches the same feature within a contrast, ignoring row order and other analyses', () => {
  const records = [
    { protein_Id: 'p', contrast: 'B', method: 'y', effect: 0, FDR: 0.1 },
    { protein_Id: 'p', contrast: 'A', method: 'x', effect: 7, FDR: 0.4 },
    { protein_Id: 'q', contrast: 'B', method: 'x', effect: -1, FDR: null },
    { protein_Id: 'p', contrast: 'B', method: 'z', effect: 2, FDR: 0.8 },
    { protein_Id: 'p', contrast: 'B', method: 'x', effect: -3, FDR: 0 },
    { protein_Id: 'q', contrast: 'B', method: 'y', effect: 1, FDR: 0.01 },
    { protein_Id: 'r', contrast: 'B', method: 'y', effect: 3, FDR: 1 },
    { protein_Id: 'r', contrast: 'B', method: 'x', effect: null, FDR: null }
  ]
  const pairs = pairedResults(records, 'B', 'x', 'y')
  assert.equal(pairs.total, 3)
  assert.deepEqual(pairs.fc, [
    { id: 'p', x: -3, y: 0, group: 'x' },
    { id: 'q', x: -1, y: 1, group: 'untested' }
  ])
  assert.deepEqual(pairs.fdr, [{ id: 'p', x: 0, y: 0.1, group: 'x' }])
  assert.deepEqual(pairedResults(records, 'B', 'z', 'x').fc, [{ id: 'p', x: 2, y: -3, group: 'y' }])
})

test('matches peptides, including zero FDR, and skips nonfinite values independently', () => {
  const rows = [
    { peptide_Id: 'ABC', contrast: 'C', method: 'a', effect: NaN, FDR: 0.001 },
    { peptide_Id: 'ABC', contrast: 'C', method: 'b', effect: 2, FDR: 0 }
  ]
  const pairs = pairedResults(rows, 'C', 'a', 'b')
  assert.deepEqual(pairs.fc, [])
  assert.deepEqual(pairs.fdr, [{ id: 'ABC', x: 0.001, y: 0, group: 'both' }])
})
