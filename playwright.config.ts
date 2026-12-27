import { defineConfig } from '@playwright/test'
import { ports, type Backend } from './scripts/backend.ts'

const projects = (Object.keys(ports) as Backend[]).flatMap((backend) =>
  (['chromium', 'webkit'] as const).flatMap((browserName) =>
    [false, true].map((mobile) => ({
      name: [browserName, ...(mobile ? ['mobile'] : []), backend].join('-'),
      metadata: { backend },
      use: {
        browserName,
        isMobile: mobile,
        hasTouch: mobile,
        viewport: mobile ? { width: 375, height: 667 } : { width: 1280, height: 800 }
      }
    }))
  )
)

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  workers: 2,
  use: { actionTimeout: 90_000 },
  projects
})
