import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const url = 'http://127.0.0.1:4173/prolfqua/'
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/standalone',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } }
  ],
  use: { baseURL: url },
  webServer: {
    command: 'vite preview --host 127.0.0.1 --port 4173 --strictPort',
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url
  }
})
