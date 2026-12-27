import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import type { Backend } from '../scripts/backend.ts'
import type { Capabilities } from '../src/types.ts'

const paths = {
  r: new URL('../../prolfquapb/web/', import.meta.url),
  julia: new URL('../../prolfqua-jl/', import.meta.url)
}

export const exampleRoot = new URL('examples/', paths.r)

export async function launch(backend: Backend) {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const address = socket.address()
  assert.ok(address && typeof address !== 'string')
  socket.close()
  await once(socket, 'close')
  const url = 'http://127.0.0.1:' + address.port + '/prolfqua'
  const dir = await mkdtemp(join(tmpdir(), 'prolfquapb-test-'))
  const [command, ...args] = backend === 'r'
    ? ['Rscript', '--vanilla', 'server.R', dir]
    : ['julia', '--threads=2', '--project=web', 'web/server.jl', dir]
  const server = spawn(command, args, {
    cwd: paths[backend],
    env: {
      ...process.env,
      PORT: String(address.port),
      PROLFQUAPB_HOST: '127.0.0.1',
      PROLFQUAPB_UI: fileURLToPath(new URL('../dist/', import.meta.url))
    },
    stdio: 'inherit'
  })
  const stop = async () => {
    if (server.kill()) await once(server, 'exit')
    await rm(dir, { recursive: true, force: true })
  }
  try {
    await once(server, 'spawn')
    const deadline = Date.now() + 120_000
    while (server.exitCode === null && server.signalCode === null && Date.now() < deadline) {
      const response = await fetch(url + '/api/capabilities', { signal: AbortSignal.timeout(60_000) })
        .catch(() => null)
      if (response) {
        assert.equal(response.status, 200)
        const caps: Capabilities = await response.json()
        assert.equal(caps.backend, backend)
        return { url, caps, stop }
      }
      await wait(150)
    }
    throw Error(backend + ' failed to start')
  } catch (error) {
    await stop()
    throw error
  }
}
