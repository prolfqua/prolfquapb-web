import { expect, test as base, type Locator } from '@playwright/test'
import { launch } from '../server.ts'

type App = Awaited<ReturnType<typeof launch>>
type Press = (locator: Locator) => Promise<void>

export const test = base.extend<{ press: Press }, { app: App }>({
  app: [async ({}, use, worker) => {
    const server = await launch(worker.project.metadata.backend)
    try {
      await use(server)
    } finally {
      await server.stop()
    }
  }, { scope: 'worker', timeout: 150_000 }],
  press: async ({ page, hasTouch }, use) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (response) => {
      if (response.status() === 501) errors.push('UI requested an unsupported operation')
    })
    await use((locator) => hasTouch ? locator.tap() : locator.click())
    expect(errors).toEqual([])
  }
})
