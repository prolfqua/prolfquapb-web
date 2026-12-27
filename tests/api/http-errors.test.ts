import assert from 'node:assert/strict'
import { test } from 'node:test'
import { get } from '../../src/api.ts'
import { app } from './server.ts'

test('unmatched API requests report the received method without echoing workspace URLs', async () => {
  const base = app().url
  const path = base + '/api/workspaces'
  const id = 'a'.repeat(48)
  for (const endpoint of ['?example=QExactive_MaxQuant', '/' + id + '/plots/normalization', '/' + id + '/extra']) {
    const response = await fetch(path + endpoint)
    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type')!, /application\/json/)
    const { error } = await response.json()
    assert.match(error, /received GET/)
    assert.ok(!error.includes(id))
  }
  await assert.rejects(get('Read workspace', path + '/' + id), /Workspace not found/)
})
