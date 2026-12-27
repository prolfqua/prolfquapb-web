import { parseArgs } from 'node:util'

export const ports = { r: 8771, julia: 8772 }
export type Backend = keyof typeof ports

export function selectedBackend(): Backend {
  const { values } = parseArgs({ options: { backend: { type: 'string' } } })
  if (values.backend !== 'r' && values.backend !== 'julia') throw Error('Specify --backend r or --backend julia')
  return values.backend
}
