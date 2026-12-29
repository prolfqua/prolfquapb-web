import { expect, test, type Page } from '@playwright/test'
import type { Capabilities, InputMode } from '../../src/types.ts'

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

const previewMode = {
  id: 'preview', label: 'Preview', level: 'protein', values: 'peptide', methods: [] as string[], defaultMethod: ''
}

async function openPicker(page: Page, capabilities: Capabilities, inputModes: InputMode[] = [previewMode]) {
  const example = {
    id: 'example', label: 'Test benchmark', levels: { peptide: 3 }, runs: 2,
    software: 'Test', source: 'https://example.org', studio: false
  }
  const ws = { ...example, id: 'a'.repeat(48), jobs: [], inputModes }
  const samples = ['A', 'B'].map((group) => ({
    file: group, name: group, group, subject: '', CONTROL: group === 'A' ? 'C' : 'T'
  }))
  const qc = {
    level: 'peptide', features: 3, complete: 3, unmeasured: 0,
    counts: samples.map(() => ({ peptide: 3 })), missing: [0, 0],
    heatmap: { rows: [], runs: [1, 2], labels: [], tree: null }
  }
  const curves = [1, 2].map((peak) => ({ x: [1, 2, 3], y: [0, peak, 0] }))
  const preview = { features: 3, before: curves, after: curves, views: { pca: null }, check: null }
  await page.route('**/api/capabilities', (route) => route.fulfill({ json: capabilities }))
  await page.route('**/api/examples', (route) => route.fulfill({ json: [example] }))
  await page.route('**/api/workspaces?example=example', (route) => route.fulfill({ json: ws }))
  await page.route('**/annotation{,/original}', (route) => route.fulfill({ json: samples }))
  await page.route('**/plots/qc', (route) => route.fulfill({ json: qc }))
  await page.route('**/plots/normalization', (route) => route.fulfill({ json: { state: 'done', preview } }))
  await page.goto('/prolfqua')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button(example.label)).toBeVisible()
  return { button, example, samples }
}

test('a server can add and order normalization methods without a client release', async ({ page }) => {
  const options = {
    ...caps,
    normalizations: ['custom_A', 'custom_B'],
    normalizationLabels: { custom_A: 'Lab correction' }
  }
  const { button, example } = await openPicker(page, options)
  const submissions: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/plots/normalization')) submissions.push(request.postDataJSON().normalization)
  })
  await button(example.label).click()
  await button('Normalization').click()
  const select = page.getByRole('combobox', { name: 'Normalization', exact: true })
  await expect(select.locator('option')).toHaveText(['Lab correction', 'custom_B'])
  await expect(select).toHaveValue('custom_A')
  await expect(page.getByText('After · Lab correction')).toBeVisible()
  await select.selectOption('custom_B')
  await expect(page.getByText('After · custom_B')).toBeVisible()
  expect(submissions).toEqual(options.normalizations)
})

test('an open tab can still draw both density plots after the server replaces its assets', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const { button, example, samples } = await openPicker(page, caps)
  // A redeployment removes the previous build's hashed JavaScript and CSS files.
  await page.route('**/assets/*', (route) => route.fulfill({ status: 404 }))
  await button(example.label).click()
  await button('Normalization').click()
  await expect(button('Densities')).toBeVisible()
  for (const panel of [0, 1]) {
    const lines = page.locator('.diagnostic-plot').nth(panel).locator('.scatterlayer .js-line')
    await expect(lines).toHaveCount(samples.length)
    await expect(lines.first()).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('comparison plots use a distinct pair of analyses and one contrast at a time', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const features = { ...caps.features, dea: true }
  const method = { name: 'lm_impute', needs: 'aggregated', schema: { properties: {} } }
  const settings = { level: 'protein', values: 'peptide', normalization: 'log2', method }
  const jobs = ['one', 'two', 'three'].map((name) => ({ name, settings, state: 'done' }))
  const id = 'b'.repeat(48)
  const inputModes = [{ ...previewMode, methods: [method.name], defaultMethod: method.name }]
  const ws = { label: 'Comparison', id, jobs, levels: { peptide: 3 }, runs: 2, inputModes }
  const samples = ['A', 'B'].map((group) => ({ file: group, name: group, group, subject: '', CONTROL: '' }))
  const qc = {
    level: 'peptide', features: 3, complete: 3, unmeasured: 0,
    counts: samples.map(() => ({ peptide: 3 })), missing: [0, 0],
    heatmap: { rows: [], runs: [1, 2], labels: [], tree: null }
  }
  const aligned = ['first', 'second'].flatMap((contrast) => jobs.map(({ name }, i) => ({
    contrast, method: name, protein_Id: 'P1', effect: i - 1, FDR: contrast === 'first' ? i / 10 : null
  })))
  await page.route('**/api/capabilities', (route) => route.fulfill({ json: { ...caps, features } }))
  await page.route('**/api/methods', (route) => route.fulfill({ json: [method] }))
  await page.route('**/api/workspaces/' + id, (route) => route.fulfill({ json: ws }))
  await page.route('**/annotation{,/original}', (route) => route.fulfill({ json: samples }))
  await page.route('**/plots/qc', (route) => route.fulfill({ json: qc }))
  await page.route('**/comparison?dea=one,two,three', (route) =>
    route.fulfill({ json: { aligned, conflicts: [], coverage: [] } }))
  await page.goto('/prolfqua#' + id)
  await page.getByRole('button', { name: 'Differential expression' }).click()
  await page.locator('.subnav').getByRole('button', { name: 'Compare' }).click()
  await page.getByLabel('three · protein').check()
  await page.locator('button.primary').click()
  const charts = page.locator('.comparison-plot')
  await expect(charts.locator('.xtitle')).toHaveText(['one · Log₂ FC', 'one · FDR'])
  await page.getByLabel('X analysis').selectOption('two')
  await expect(charts.locator('.ytitle')).toHaveText(['one · Log₂ FC', 'one · FDR'])
  await page.getByLabel('Y analysis').selectOption('three')
  await expect(charts.locator('.ytitle')).toHaveText(['three · Log₂ FC', 'three · FDR'])
  await page.getByRole('combobox', { name: 'Contrast', exact: true }).selectOption('second')
  await expect(charts.last()).toHaveText(/No features have FDR/)
  await expect(charts.first().locator('.xtitle')).toHaveText('two · Log₂ FC')
  await page.getByRole('combobox', { name: 'Contrast', exact: true }).selectOption('first')
  await expect(charts.last().locator('.xtitle')).toHaveText('two · FDR')
  expect(errors).toEqual([])
})

test('the Julia page keeps API requests and workspace links under its portal path', async ({ page }) => {
  const base = '/prolfqua/julia'
  const id = 'c'.repeat(48)
  const example = {
    id: 'example', label: 'Julia example', levels: { peptide: 3 }, runs: 2,
    software: 'Test', source: 'https://example.org', studio: false
  }
  const ws = { ...example, id, jobs: [], inputModes: [previewMode] }
  const samples = ['A', 'B'].map((group) => ({ file: group, name: group, group, subject: '', CONTROL: '' }))
  const qc = {
    level: 'peptide', features: 3, complete: 3, unmeasured: 0,
    counts: samples.map(() => ({ peptide: 3 })), missing: [0, 0],
    heatmap: { rows: [], runs: [1, 2], labels: [], tree: null }
  }
  const requests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.includes('/api/')) requests.push(path)
  })
  await page.route('**/api/capabilities', (route) => route.fulfill({ json: { ...caps, backend: 'julia' } }))
  await page.route('**/api/examples', (route) => route.fulfill({ json: [example] }))
  await page.route('**/api/workspaces?example=example', (route) => route.fulfill({ json: ws }))
  await page.route('**/api/workspaces/' + id, (route) => route.fulfill({ json: ws }))
  await page.route('**/annotation{,/original}', (route) => route.fulfill({ json: samples }))
  await page.route('**/plots/qc', (route) => route.fulfill({ json: qc }))
  await page.goto(base)
  await page.getByRole('button', { name: example.label, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sample annotation' })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(base)
  expect(new URL(page.url()).hash).toBe('#' + id)
  await page.reload()
  await expect(page.getByRole('link', { name: 'New workspace' })).toHaveAttribute('href', base)
  expect(requests).toContain(base + '/api/workspaces/' + id)
  expect(requests.every((path) => path.startsWith(base + '/api/'))).toBe(true)
})

test('the Julia client loads every asset from its own server', async ({ page }) => {
  const base = '/prolfqua/julia'
  const otherAssets: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.includes('/assets/') && !path.startsWith(base + '/assets/')) otherAssets.push(path)
  })
  // Reproduce the Julia server's portal index and the portal's prefix rewrite.
  await page.route(base, async (route) => {
    const html = await (await page.request.get('/prolfqua')).text()
    await route.fulfill({ contentType: 'text/html', body: html.replaceAll('/prolfqua/assets/', base + '/assets/') })
  })
  await page.route(base + '/assets/*', async (route) => {
    const asset = await page.request.get(route.request().url().replace(base + '/assets/', '/prolfqua/assets/'))
    await route.fulfill({ response: asset })
  })
  await page.route('**/api/capabilities', (route) => route.fulfill({ json: { ...caps, backend: 'julia' } }))
  await page.goto(base)
  await expect(page.getByRole('searchbox')).toBeVisible()
  const logos = page.locator('apb-attribution img')
  await expect(logos).toHaveCount(4)
  await expect.poll(() => logos.evaluateAll((els) =>
    els.every((el) => el instanceof HTMLImageElement && el.naturalWidth > 0))).toBe(true)
  expect(otherAssets).toEqual([])
})

test('a server can supply new model IDs, defaults, inputs and typed parameters', async ({ page }) => {
  const features = { ...caps.features, dea: true }
  const options = [
    {
      id: 'site', label: 'Site estimate', level: 'site', values: 'ion', methods: ['alpha', 'beta'], defaultMethod: 'beta'
    },
    {
      id: 'parent', label: 'Parent estimate', level: 'parent', values: 'ion', methods: ['alpha'], defaultMethod: 'alpha'
    }
  ]
  const properties = {
    name: { type: 'string' },
    prefix: { type: 'string', default: 'group' },
    threshold: { type: 'number' },
    count: { type: 'integer', default: 5 },
    trim: { type: 'boolean', default: false },
    basis: { type: 'string', enum: ['log', 'linear'], default: 'log' },
    key: { type: ['string', 'null'], minLength: 1 },
    skip: { type: ['number', 'null'] },
    control: { type: 'object' }
  }
  const methods = [
    { name: 'beta', label: 'Baseline', description: 'Reference fit', schema: { properties: {} } },
    { name: 'alpha', label: 'Site fit', description: 'Fit child features together.', schema: { properties } }
  ]
  await page.route('**/api/methods', (route) => route.fulfill({ json: methods }))
  await page.route('**/dea/analysis_1', (route) => route.fulfill({ status: 422, json: { error: 'Test only' } }))
  const { button, example } = await openPicker(page, { ...caps, features }, options)
  await button(example.label).click()
  await button('Differential expression').click()
  const input = page.getByLabel('Report and input')
  const model = page.getByRole('combobox', { name: 'Method', exact: true })
  await expect(input.locator('option')).toHaveText(options.map((option) => option.label))
  await expect(model.locator('option')).toHaveText(['Site fit · alpha', 'Baseline · beta'])
  await expect(model).toHaveValue('beta')
  await model.selectOption('alpha')
  await expect(page.getByText('Fit child features together.')).toBeVisible()
  await page.getByText('Method settings', { exact: true }).click()
  const field = (key: string) => page.getByLabel(key, { exact: true })
  await expect(field('control')).toHaveCount(0)
  await field('prefix').fill('site_A')
  await field('threshold').pressSequentially('-0.01')
  await expect(field('threshold')).toHaveValue('-0.01')
  await field('count').fill('3.5')
  await expect(button('Run analysis')).toBeDisabled()
  await field('count').fill('4')
  await page.getByRole('combobox', { name: 'trim' }).selectOption('true')
  await page.getByRole('combobox', { name: 'basis' }).selectOption('linear')
  await field('Set key to null').check()
  await expect(field('key')).toBeDisabled()
  await input.selectOption('parent')
  await expect(model.locator('option')).toHaveCount(1)
  await expect(field('prefix')).toHaveValue('site_A')
  const submission = page.waitForRequest('**/dea/analysis_1')
  await button('Run analysis').click()
  expect((await submission).postDataJSON().settings).toEqual({
    level: 'parent', values: 'ion', normalization: 'log2',
    method: { name: 'alpha', prefix: 'site_A', threshold: -0.01, count: 4, trim: true, basis: 'linear', key: null }
  })
})
