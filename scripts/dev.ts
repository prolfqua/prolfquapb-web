import { createServer } from 'vite'
import { ports, selectedBackend } from './backend.ts'

const backend = selectedBackend()
const target = 'http://127.0.0.1:' + ports[backend]
const server = await createServer({
  server: { host: '127.0.0.1', proxy: { '/prolfqua/api': { target, changeOrigin: false } } }
})
await server.listen()
console.log('Proxying API requests to', backend, target)
server.printUrls()
