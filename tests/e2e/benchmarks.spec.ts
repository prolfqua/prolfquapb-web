import assert from 'node:assert/strict'
import { expect, type Locator } from '@playwright/test'
import { test } from './fixtures.ts'

async function inView(locator: Locator) {
  await locator.waitFor()
  const { top, bottom, height } = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom, height: window.innerHeight }
  })
  assert.ok(top >= 0 && bottom <= height, `${locator} at ${top}–${bottom} outside viewport 0–${height}`)
}

test('shows feedback and opens the sample view after a benchmark selection', async ({ app, page, press }) => {
  await page.route('**/api/examples', async (route) => {
    const response = await route.fetch()
    const entries = await response.json()
    entries.find((entry: { id: string }) => entry.id === 'IonStar_MaxQuant').studio = true
    await route.fulfill({ json: entries })
  })
  let finish!: () => void
  const transfer = new Promise<void>((resolve) => {
    finish = resolve
  })
  await page.route('**/api/examples/IonStar_MaxQuant', async (route) => {
    if (route.request().method() === 'GET') await transfer
    await route.fulfill({ json: { state: 'ready' } })
  })
  await page.route('**/api/examples/IonStar_MaxQuant', (route) => route.fulfill({ json: { state: 'inspecting' } }), {
    times: 1
  })
  await page.goto(app.url)
  const search = page.getByRole('searchbox', { name: 'Filter benchmarks' })
  await search.fill('single cell DIA-NN')
  await page.getByRole('button', { name: 'Single cell', exact: true }).waitFor()
  assert.equal(await page.locator('.example').count(), 1)
  await search.fill('')
  const example = page.getByRole('button', { name: 'IonStar', exact: true })
  await example.evaluate((button) => button.scrollIntoView({ block: 'center' }))
  // Hold the first request until the user can see the progress message, then simulate a lost connection.
  let rejectRequest!: () => void
  const offline = new Promise<void>((resolve) => {
    rejectRequest = resolve
  })
  await page.route(
    '**/workspaces?example=*',
    async (route) => {
      await offline
      await route.abort()
    },
    { times: 1 }
  )
  await press(example)
  try {
    const progress = page.getByRole('progressbar')
    await inView(progress)
    assert.equal(await progress.evaluate((p) => (p as HTMLProgressElement).position), 0.5)
  } finally {
    finish()
  }
  try {
    await inView(page.getByRole('status').filter({ hasText: 'Opening IonStar' }))
  } finally {
    rejectRequest()
  }
  await inView(page.getByRole('status').filter({ hasText: 'Cannot reach the prolfqua server' }))
  for (const label of ['IonStar', 'Q Exactive']) {
    await press(page.getByRole('button', { name: label, exact: true }))
    await inView(page.getByRole('heading', { name: label, exact: true }))
    await inView(page.getByRole('heading', { name: 'Sample annotation' }))
    assert.match(page.url(), /#[a-f0-9]{48}$/)
    assert.equal(await page.title(), label + ' · prolfqua')
    await page.locator('#chart .heatmaplayer image').first().waitFor()
    await page.goBack()
    await page.getByRole('heading', { name: 'Try benchmark data' }).waitFor()
  }
})

test('missingness updates with group edits and saved changes survive a reload', async ({ app, page, press }) => {
  await page.goto(app.url)
  await press(page.getByRole('button', { name: 'Q Exactive', exact: true }))
  await page.locator('#chart .heatmaplayer image').first().waitFor()
  await page.getByText(/2,357 without a positive intensity/).waitFor()
  await press(page.getByRole('button', { name: 'Missingness by group' }))
  const panels = page.locator('.group-plot')
  await panels.nth(5).locator('.scatterlayer .js-line').first().waitFor()
  assert.equal(await panels.count(), 6)
  assert.equal(await panels.first().locator('.barlayer .point').count(), 4)
  assert.match(await panels.nth(1).innerText(), /46,560/)
  await page.getByLabel('group 1', { exact: true }).fill('A')
  await panels.first().locator('.barlayer .point').nth(4).waitFor()
  assert.equal(await panels.nth(3).locator('.barlayer .point').count(), 3)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const original = await page.getByLabel('name 1', { exact: true }).inputValue()
  const name = page.getByLabel('name 1', { exact: true })
  await name.fill('Edited sample')
  await press(button('Save annotation'))
  await page.getByText('Sample annotation saved.').waitFor()
  await page.reload()
  await name.waitFor()
  assert.equal(await name.inputValue(), 'Edited sample')
  await press(button('Reset'))
  assert.equal(await name.inputValue(), original)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  page.once('dialog', dialog => dialog.accept())
  await press(button('Delete'))
  await page.getByRole('searchbox').waitFor()
})

test('CPTAC study 6 previews VSN and low-CV robust scaling', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await press(button('CPTAC study 6'))
  await press(button('Normalization'))
  const method = page.getByRole('combobox', { name: 'Normalization', exact: true })
  assert.equal(await method.inputValue(), 'vsn')
  await page.getByText('688 / 1,000', { exact: true }).waitFor()
  await page.getByText('18.8%', { exact: true }).waitFor()
  await press(button('Mean vs SD'))
  await page.locator('.scatterlayer .js-line').first().waitFor()
  await press(button('Heatmap'))
  await page.locator('.heatmaplayer image').first().waitFor()
  await method.selectOption('robscale_lowcv')
  await page.getByText('18.7%', { exact: true }).waitFor()
  assert.equal(await page.locator('.preview-error').count(), 0)
  page.once('dialog', dialog => dialog.accept())
  await press(button('Delete'))
  await page.getByRole('searchbox').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
})

test('CPTAC previews all six additional normalizations and saves the selected method', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await press(button('CPTAC study 6'))
  await press(button('Normalization'))
  const method = page.getByRole('combobox', { name: 'Normalization', exact: true })
  const selected = page.locator('.checks .highlight th')
  await expect(selected).toHaveText('VSN', { timeout: 90_000 })
  for (const key of ['tic', 'median', 'pqn', 'rlr', 'rlrma', 'loessf']) {
    await method.selectOption(key)
    const label = (await method.locator('option:checked').innerText()).trim()
    assert.ok(label)
    await expect(selected).toHaveText(label, { timeout: 90_000 })
    await expect(page.locator('.diagnostic-plot').last().locator('.scatterlayer .js-line')).toHaveCount(6)
  }
  await method.selectOption('pqn')
  await expect(selected).toContainText('PQN')
  await press(page.getByRole('navigation').getByRole('button', { name: 'Differential expression' }))
  await expect(page.locator('.chosen')).toContainText('PQN')
  await press(button('Run analysis'))
  await button('analysis_1 · done').waitFor()
  await page.reload()
  await press(button('Differential expression'))
  await press(page.getByRole('button', { name: /^Results/ }))
  await press(button('analysis_1 · done'))
  await expect(page.getByText('protein · pqn · lm_impute', { exact: true })).toBeVisible()
})

test('Q Exactive renders six VSN curves before and after switching plots', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await press(button('Q Exactive'))
  await press(button('Normalization'))
  await page.getByText(/43,816 peptides after filtering/).waitFor()
  const plots = page.locator('.diagnostic-plot')
  const checkDensities = async () => {
    await expect(plots).toHaveCount(2)
    for (const plot of await plots.all()) {
      const lines = plot.locator('.scatterlayer .js-line')
      await expect(lines).toHaveCount(6)
      for (const line of await lines.all()) await expect(line).toBeVisible()
    }
  }
  await checkDensities()
  await press(button('Heatmap'))
  await plots.locator('.heatmaplayer image').first().waitFor()
  await expect(plots.locator('.xy2 .scatterlayer .js-line')).toHaveCount(5)
  await expect(plots.locator('.x2y .scatterlayer .js-line')).toHaveCount(0)
  await expect(page.getByText(/500 peptides with the highest raw CV/)).toBeVisible()
  await expect(plots.locator('.layer-above .shapelayer path')).toHaveCount(6)
  await expect(plots.locator('.xtick text')).toHaveCount(6)
  await press(button('Densities'))
  await checkDensities()
})

test('normalization keeps run numbers and respects the available DEA methods', async ({ app, page, press }) => {
  await page.goto(app.url)
  const upload = page.getByRole('button', { name: 'Choose ZIP file' })
  await expect(upload).toBeEnabled({ enabled: app.caps.features.upload })
  await press(page.getByRole('button', { name: 'Q Exactive', exact: true }))
  await expect(page.locator('#import')).toHaveAttribute('accept', '.' + app.caps.annotationFormats.join(',.'))
  const tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true })
  await page.getByLabel('name 1', { exact: true }).fill('Renamed')
  await page.getByLabel('Include run 2', { exact: true }).uncheck()
  await press(tab('Normalization'))
  const methods = page.getByRole('combobox', { name: 'Normalization' })
  await expect(methods.locator('option')).toHaveCount(app.caps.normalizations.length)
  expect(await methods.locator('option').evaluateAll((options: HTMLOptionElement[]) =>
    options.map((o) => o.value))).toEqual(app.caps.normalizations)
  const legend = page.locator('.sample-legend')
  await legend.waitFor()
  assert.match(await legend.innerText(), /Renamed/)
  assert.doesNotMatch(await legend.innerText(), /Run 2 ·/)
  assert.match(await legend.innerText(), /Run 6 ·/)
  await page.locator('.diagnostic-plot .scatterlayer').nth(1).waitFor()
  assert.equal(await page.locator('.diagnostic-plot').count(), 2)
  await press(page.getByRole('button', { name: 'Mean vs SD', exact: true }))
  await page.getByText(/LOESS/).first().waitFor()
  for (const plot of await page.locator('.diagnostic-plot').all()) {
    await plot.getByText('Standard deviation', { exact: true }).waitFor()
    assert.equal(await plot.locator('.scatterlayer .js-line').count(), 1)
  }
  await press(page.getByRole('button', { name: 'Heatmap', exact: true }))
  await page.getByLabel('Sample-based imputation').check()
  await page.locator('.heatmaplayer image').first().waitFor()
  assert.match(await legend.innerText(), /filled/)
  await methods.selectOption('robscale')
  await page.locator('.stats .highlight').filter({ hasText: 'Robust scaling' }).waitFor()
  await press(tab('Differential expression'))
  assert.match(await page.locator('.chosen').innerText(), /Robust scaling/)
  await page.getByRole('button', { name: 'Run analysis', exact: true }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
})

test('empty and malformed benchmark replies identify the operation and HTTP status', async ({ app, page, press }) => {
  await page.goto(app.url)
  for (const [status, body, detail] of [
    [200, '', 'empty response'],
    [404, '', 'empty response'],
    [502, '<html>private data</html>', 'invalid JSON'],
    [200, '{"private data":', 'invalid JSON'],
    [422, '{"error":"Unknown example."}', 'Unknown example.']
  ] as const) {
    await page.route('**/workspaces?example=*', (r) => r.fulfill({ status, body }), { times: 1 })
    await press(page.getByRole('button', { name: 'IonStar', exact: true }))
    const error = page.locator('.status.error')
    await inView(error)
    const message = await error.innerText()
    assert.match(message, /Open benchmark/)
    assert.ok(message.includes('POST') && message.includes(String(status)), message)
    assert.ok(message.includes(detail), message)
    assert.doesNotMatch(message, /private data|\/workspaces|[a-f0-9]{48}/)
  }
})

test('a failed null split retries calibration and a lost poll resumes the same job', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await press(page.getByRole('button', { name: 'Q Exactive', exact: true }))
  await press(button('Normalization'))
  await page.locator('.diagnostic-plot .main-svg').first().waitFor()
  const path = '**/plots/normalization'
  const submissions: boolean[] = []
  const polls: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/plots/normalization')) submissions.push(JSON.parse(r.postData()!).calibration)
    else if (r.url().includes('/plots/normalization/')) polls.push(r.url())
  })
  await page.route(path, (r) => r.fulfill({ status: 502, body: '' }), { times: 1 })
  await press(button('Run null-split check'))
  const alert = page.getByRole('alert')
  await inView(alert)
  assert.match(await alert.innerText(), /null-split.*POST.*502/i)
  assert.deepEqual(submissions, [true])
  await page.route(path + '/*', (r) => r.fulfill({ status: 200, body: '' }), { times: 1 })
  await press(button('Retry null-split check'))
  await inView(alert.filter({ hasText: 'GET' }))
  assert.doesNotMatch(await alert.innerText(), /[0-9a-f]{48}/)
  assert.deepEqual(submissions, [true, true])
  assert.equal(polls.length, 1)
  await press(button('Resume null-split check'))
  await page.locator('[data-label="Splits"]').filter({ hasText: '9' }).waitFor()
  assert.deepEqual(submissions, [true, true])
  assert.equal(new Set(polls).size, 1)
  assert.ok(polls.length > 1)
})

test('models and input choices follow the live server catalogue', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const ws = page.waitForResponse((res) => res.url().includes('/workspaces?example='))
  await press(button('Q Exactive'))
  const { inputModes } = await (await ws).json()
  await press(button('Differential expression'))
  const input = page.getByRole('combobox', { name: 'Report and input' })
  const model = page.getByRole('combobox', { name: 'Method', exact: true })
  await expect(input.locator('option')).toHaveText(inputModes.map((mode: { label: string }) => mode.label))
  for (const mode of inputModes) {
    await input.selectOption(mode.id)
    await expect(model).toHaveValue(mode.defaultMethod)
    expect(await model.locator('option').evaluateAll((options: HTMLOptionElement[]) =>
      options.map((o) => o.value))).toEqual(mode.methods)
  }
  await input.selectOption('aggregate')
  await model.selectOption('lm')
  await press(page.getByText('Method settings', { exact: true }))
  const weights = page.getByRole('checkbox', { name: 'Set weights to null' })
  await weights.check()
  await input.selectOption('peptide')
  await expect(model).toHaveValue('lm')
  await expect(weights).toBeChecked()
  await input.selectOption('nested')
  await expect(model).toHaveValue('ropeca_nested')
  await model.selectOption('limpa_nested')
  if (app.caps.backend === 'r') {
    await press(page.getByText('Method settings', { exact: true }))
    await expect(page.getByLabel('prefix', { exact: true })).toHaveAttribute('type', 'text')
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
})

test('Q Exactive links the volcano to the table, compares two fits and reopens them', async ({ app, page, press }) => {
  await page.goto(app.url)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await press(button('Q Exactive'))
  await press(button('Differential expression'))
  await expect(page.getByRole('combobox', { name: 'Method', exact: true })).toHaveValue('lm_impute')
  await press(button('Run analysis'))
  await button('analysis_1 · done').waitFor()
  await expect(page.getByText('622 significant', { exact: true })).toBeVisible({ timeout: 30000 })
  await page.locator('#chart .main-svg').first().waitFor()
  await page.locator('#grid .tabulator-row').first().waitFor()
  await expect(page.getByRole('link', { name: 'Download APB' })).toBeVisible()
  const protein = '[tabulator-field="protein_Id"]'
  const rows = page.locator('#grid .tabulator-row')
  const first = rows.first().locator(protein)
  const name = await first.innerText()
  await press(rows.first().locator('.tabulator-cell').first())
  const selection = page.locator('#feature-selection')
  await expect(selection).toContainText(name)
  await expect(page.locator('#chart .scatterlayer .point')).toHaveCount(1)
  await press(page.locator('#grid .tabulator-col[tabulator-field="FDR"] .tabulator-col-title'))

  // Click a real plotted protein after sorting. The trace index is not its table position.
  const chart = page.locator('#chart')
  const target = await chart.evaluate((el) => {
    type Axis = { _offset: number; d2p: (v: number) => number }
    type Graph = { data: { name: string; x: number[]; y: number[]; text: string[] }[]
      _fullLayout: { xaxis: Axis; yaxis: Axis } }
    const graph = el as unknown as Graph
    const trace = graph.data.find((d) => d.name === 'Higher')!
    const i = trace.y.indexOf(Math.max(...trace.y))
    const { xaxis: x, yaxis: y } = graph._fullLayout
    return { id: trace.text[i], x: x._offset + x.d2p(trace.x[i]), y: y._offset + y.d2p(trace.y[i]) }
  })
  await chart.click({ position: { x: target.x, y: target.y } })
  await expect(selection).toContainText(target.id)
  await expect(page.locator('#grid .tabulator-selected').locator(protein)).toHaveText(target.id)
  const filter = page.locator('#grid .tabulator-col' + protein + ' input')
  await filter.fill(target.id)
  await filter.press('Enter')
  await expect(rows).toHaveCount(1)
  await expect.poll(() => chart.evaluate((el) =>
    (el as unknown as { data: { x: number[] }[] }).data.reduce((n, d) => n + d.x.length, 0))).toBe(1)

  await press(button('New analysis'))
  await page.getByRole('combobox', { name: 'Method', exact: true }).selectOption('limma')
  await press(button('Run analysis'))
  await button('analysis_2 · done').waitFor()
  await rows.first().waitFor()
  await press(page.locator('.subnav').getByRole('button', { name: 'Compare' }))
  await press(page.locator('button.primary'))
  await expect(page.locator('.comparison-plot .xtitle')).toHaveText(['analysis_1 · Log₂ FC', 'analysis_1 · FDR'])
  await expect(page.locator('.comparison-plot .ytitle')).toHaveText(['analysis_2 · Log₂ FC', 'analysis_2 · FDR'])
  await expect(page.locator('.comparison-plot .shapelayer path')).toHaveCount(2)
  await press(button('Conflict flags'))
  await rows.first().waitFor()
  await press(button('Aligned results'))
  await page.locator('.tabulator-col[tabulator-field="effect"]').waitFor()
  await press(button('Scatterplots'))
  await expect(page.locator('.comparison-plot .xtitle')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.route('**/api/workspaces/*', async (route) => {
    const response = await route.fetch()
    const ws = await response.json()
    ws.jobs.find((job: { name: string }) => job.name === 'analysis_1').settings.method.name = 'retired_model'
    await route.fulfill({ json: ws })
  }, { times: 1 })
  await page.reload()
  await press(button('Differential expression'))
  await press(page.getByRole('button', { name: /^Results/ }))
  await button('analysis_1 · done').waitFor()
  await press(button('analysis_1 · done'))
  await page.locator('#grid .tabulator-row').first().waitFor()
  await expect(page.getByText(/Cannot reuse this design/)).toBeVisible()
  await expect(button('Reuse design')).toHaveCount(0)
  page.once('dialog', dialog => dialog.accept())
  await press(button('Delete analysis'))
  await expect(button('analysis_1 · done')).toHaveCount(0)
})
