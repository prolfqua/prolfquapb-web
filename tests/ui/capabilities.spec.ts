import { expect, test } from '@playwright/test'
import type { Capabilities } from '../../src/types.ts'

const caps: Capabilities = {
  apiVersion: 1,
  backend: 'fixture',
  version: '0.1.0',
  annotationFormats: ['tsv'],
  normalizations: ['log2'],
  features: { upload: false, annotation: true, normalization: true, dea: false, export: false }
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/examples', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/methods', (route) => route.fulfill({ json: [] }))
})

test('upload follows capabilities regardless of the server name', async ({ page }) => {
  for (const upload of [false, true]) {
    const json = { ...caps, features: { ...caps.features, upload } }
    await page.route('**/api/capabilities', (route) => route.fulfill({ json }), { times: 1 })
    await page.goto('/prolfqua')
    const choose = page.getByRole('button', { name: 'Choose ZIP file' })
    await expect(choose).toBeEnabled({ enabled: upload })
    await expect(page.locator('input[accept=".zip"]')).toHaveCount(upload ? 1 : 0)
    await expect(page.getByText(/ZIP upload is unavailable/)).toHaveCount(upload ? 0 : 1)
    await expect(page.getByRole('searchbox')).toBeVisible()
  }
})

test('an incompatible server cannot open a workspace', async ({ page }) => {
  await page.route('**/api/capabilities', (route) => route.fulfill({ json: { ...caps, apiVersion: 2 } }))
  await page.goto('/prolfqua')
  await expect(page.getByRole('status')).toContainText('requires prolfquapb API version 1')
  await expect(page.getByRole('searchbox')).toHaveCount(0)
})
