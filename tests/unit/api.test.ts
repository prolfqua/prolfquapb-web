import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readTable } from '../../src/api.ts'

test('reading contrasts names the operation on an empty error or success response', async (t) => {
  const id = 'a'.repeat(48)
  for (const status of [502, 200]) {
    const stub = t.mock.method(globalThis, 'fetch', async () => new Response('', { status }))
    await assert.rejects(readTable('http://example.invalid/' + id + '/dea/job/contrasts'), (err: Error) => {
      assert.ok(err.message.includes('Read contrasts') && err.message.includes(String(status)))
      assert.match(err.message, /empty response/)
      assert.ok(!err.message.includes(id))
      return true
    })
    stub.mock.restore()
  }
})
