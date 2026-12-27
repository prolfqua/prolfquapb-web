import { after, before } from 'node:test'
import { selectedBackend } from '../../scripts/backend.ts'
import { launch } from '../server.ts'

const backend = selectedBackend()
let server: Awaited<ReturnType<typeof launch>>
before(async () => {
  server = await launch(backend)
})
after(() => server?.stop())

export function app() {
  return server
}
