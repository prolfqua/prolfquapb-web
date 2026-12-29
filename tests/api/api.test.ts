import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { app } from './server.ts'
import { exampleRoot } from '../server.ts'
import type { Method, Job, Workspace, Sample, QC, MissingGroup } from '../../src/types.ts'

test('server reports the shared API version and its supported operations', () => {
  const { caps } = app()
  assert.equal(caps.apiVersion, 1)
  assert.match(caps.version, /^\d+\.\d+\.\d+/)
  assert.equal(caps.normalizations[0], 'vsn')
  assert.equal(new Set(caps.normalizations).size, caps.normalizations.length)
  for (const name of caps.normalizations) assert.ok(caps.normalizationLabels?.[name]?.trim())
  assert.deepEqual(caps.annotationFormats, ['tsv', 'csv', 'xlsx'])
  assert.deepEqual(caps.features, {
    annotation: true, normalization: true, upload: true, dea: true, export: true
  })
})

test('both Zenodo inputs run through the mounted HTTP API on private copies', async () => {
  const pageUrl = app().url
  const url = pageUrl + '/api'
  const api = async (path: string, method = 'GET', data?: unknown, status = 200) => {
    const res = await fetch(url + path, { method, body: data ? JSON.stringify(data) : undefined })
    if (res.status !== status) assert.fail(method + ' API request returned ' + res.status + ' ' + (await res.text()))
    return res
  }
  const page = await fetch(pageUrl)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /src="\/prolfqua\/assets\//)
  const methods = await (await api('/methods')).json()
  const byName = new Map<string, Method>(methods.map((m: Method) => [m.name, m]))
  assert.ok(byName.size > 0)
  assert.equal(byName.size, methods.length)
  for (const method of methods) {
    assert.ok(method.label.trim() && method.package.trim())
    assert.equal(typeof method.description, 'string')
    assert.equal(typeof method.needs_log, 'boolean')
    assert.equal(method.schema.properties.name.const, method.name)
  }
  const external = await fetch(url + '/workspaces?example=QExactive_MaxQuant', {
    method: 'POST',
    headers: { Origin: 'https://example.org' }
  })
  assert.equal(external.status, 403)
  const examples = await (await api('/examples')).json()
  assert.equal(examples.length, 12)
  await api('/examples/absent', 'POST', undefined, 422)
  for (const example of examples) {
    const exampleURL = '/examples/' + example.id
    assert.deepEqual(await (await api(exampleURL, 'POST')).json(), { state: 'ready' })
    assert.deepEqual(await (await api(exampleURL)).json(), { state: 'ready' })
    if (!['QExactive_MaxQuant', 'IonStar_MaxQuant'].includes(example.id)) continue
    const source = new URL(example.id + '/result.parquet/manifest.json', exampleRoot)
    const before = await readFile(source)
    const ws: Workspace = await (await api('/workspaces?example=' + example.id, 'POST', undefined, 201)).json()
    assert.deepEqual(ws.jobs, [])
    const path = '/workspaces/' + ws.id
    assert.deepEqual((await (await api(path)).json()).inputModes, ws.inputModes)
    assert.ok(ws.inputModes.length > 0)
    assert.equal(new Set(ws.inputModes.map((m) => m.id)).size, ws.inputModes.length)
    for (const mode of ws.inputModes) {
      assert.ok(mode.label.trim() && mode.methods.includes(mode.defaultMethod))
      assert.ok(mode.methods.every((id) => byName.has(id)))
      const needs = byName.get(mode.defaultMethod)!.needs
      assert.deepEqual(mode.methods, methods.filter((m: Method) => m.needs === needs).map((m: Method) => m.name))
    }
    const a: Sample[] = await (await api(path + '/annotation')).json()
    assert.equal(a.length, example.runs)
    const qc: QC = await (await api(path + '/plots/qc')).json()
    assert.equal(qc.missing.length, example.runs)
    assert.equal(qc.counts.length, example.runs)
    assert.ok(qc.counts[0].peptide > qc.counts[0].protein)
    const { rows, runs, labels } = qc.heatmap
    assert.equal(rows.length, 10000)
    assert.equal(labels.length, rows.length)
    assert.ok(rows.every((row) => row.length === example.runs && row.includes('1')))
    assert.equal(new Set(runs).size, example.runs)
    assert.equal(qc.complete, example.groups === 2 ? 23648 : 15834)
    assert.equal(qc.unmeasured, example.groups === 2 ? 2357 : 1628)
    assert.equal(qc.features, example.levels.peptide)
    assert.equal(qc.pca?.coords.length, example.runs)
    const ref = a.find((row) => row.CONTROL === 'C')!.group
    const groups = [...new Set(a.map((r) => r.group))]
    assert.equal(groups.length, example.groups)
    const indices = a.map((row) => groups.indexOf(row.group) + 1)
    const endpoint = path + '/plots/missingness'
    await api(endpoint, 'POST', indices.slice(1), 422)
    const summary: MissingGroup[] = await (await api(endpoint, 'POST', indices)).json()
    assert.equal(summary.length, groups.length)
    for (const group of summary) {
      assert.equal(
        group.counts.reduce((a, b) => a + b),
        qc.features
      )
      assert.equal(group.density.length, group.counts.length - 1)
      assert.equal(group.density[0]?.x.length, 160)
    }
    if (example.groups === 2) {
      assert.deepEqual(summary[groups.indexOf('A')].counts, [28753, 7767, 5306, 4734])
      const csv = await fetch(url + path + '/annotation/csv', { method: 'POST', body: 'file,group\ns1,A\n' })
      assert.deepEqual(await csv.json(), [{ file: 's1', group: 'A' }])
    }
    const request = {
      samples: a,
      contrasts: groups
        .filter((g) => g !== ref)
        .map((g) => ({ name: g + '_vs_' + ref, expression: 'G_' + g + ' - G_' + ref })),
      settings: { level: 'protein', values: 'peptide', normalization: 'vsn', method: { name: 'lm_impute' } }
    }
    await api(path + '/dea/invalid', 'PUT', { ...request, contrasts: [{ name: 'bad', expression: 'fn()' }] }, 422)
    const settings = { ...request.settings, method: { name: 'lm_impute', unknown: true } }
    await api(path + '/dea/invalid', 'PUT', { ...request, settings }, 422)
    const child = ws.inputModes.find((mode) => byName.get(mode.defaultMethod)!.needs === 'nested')!
    const peptide = ws.inputModes.find((mode) => mode.level === 'peptide')!
    for (const method of [{ name: 'unavailable' }, { name: child.defaultMethod }, { name: 'lm', weights: 1 }]) {
      const invalid = { ...request.settings, method, level: peptide.level, values: peptide.values }
      await api(path + '/dea/invalid', 'PUT', { ...request, settings: invalid }, 422)
    }
    const fit = async (name: string) => {
      await api(path + '/dea/' + name, 'PUT', request, 202)
      await api(path, 'DELETE', undefined, 409)
      const timeout = Date.now() + 180_000
      let job: Job
      do {
        if (Date.now() > timeout) assert.fail('Analysis timed out')
        await wait(500)
        const state: Workspace = await (await api(path)).json()
        job = state.jobs.find((j) => j.name === name)!
      } while (['running', 'queued'].includes(job.state))
      assert.equal(job.state, 'done', job.error)
      assert.ok(job.rows! > 0)
      console.log(example.label, name, job.rows, 'rows')
      const bytes = await (await api(path + '/dea/' + name + '/contrasts')).arrayBuffer()
      assert.equal(Buffer.from(bytes).subarray(0, 4).toString(), 'PAR1')
    }
    await fit('first')
    assert.deepEqual(await readFile(source), before)
    if (example.groups === 2) {
      await api(path + '/annotation', 'PUT', a.slice(1))
      assert.equal((await (await api(path + '/annotation/original')).json()).length, 6)
      request.samples = a.slice(1)
      request.settings.method.name = 'limma'
      await fit('second')
      const comparison = await (await api(path + '/comparison?dea=first,second')).json()
      assert.ok(comparison.coverage.length && comparison.conflicts.length && comparison.aligned.length)
      const book = await api(path + '/comparison/xlsx?dea=first,second')
      assert.match(book.headers.get('Content-Disposition')!, /comparison.xlsx/)
      assert.equal(
        Buffer.from(await book.arrayBuffer())
          .subarray(0, 2)
          .toString(),
        'PK'
      )
      for (const field of ['annotation.tsv', 'settings.yaml', 'record.json', 'xlsx', 'h5ad']) {
        assert.ok((await (await api(path + '/dea/first/' + field)).arrayBuffer()).byteLength > 0)
      }
      const { id } = await (await api(path + '/download?prepare=1')).json()
      const prepared = await api(path + '/downloads/' + id)
      assert.match(prepared.headers.get('content-disposition')!, /result.parquet.zip/)
      const archive = await prepared.arrayBuffer()
      const uploaded = await fetch(url + '/workspaces', { method: 'POST', body: archive })
      if (uploaded.status !== 201) assert.fail(await uploaded.text())
      const restored: Workspace = await uploaded.json()
      await api('/workspaces/' + restored.id + '/downloads/' + id, 'GET', undefined, 404)
      assert.deepEqual(restored.jobs.map((j) => j.rows).sort(), [5823, 6361])
      const kept = await (await api('/workspaces/' + restored.id + '/dea/second/request')).json()
      assert.equal(kept.samples.length, 5)
      assert.equal(kept.contrasts[0].expression, 'G_B - G_A')
      await api(path + '/dea/first', 'DELETE')
      await api(path + '/dea/first/contrasts', 'GET', undefined, 404)
      const remaining = await (await api(path)).json()
      assert.deepEqual(
        remaining.jobs.map((j: Job) => j.name),
        ['second']
      )
      await api(path + '/dea/second/xlsx')
      const after = await (await api(path + '/download')).arrayBuffer()
      const restoredAfter = await fetch(url + '/workspaces', { method: 'POST', body: after })
      assert.deepEqual(
        (await restoredAfter.json()).jobs.map((j: Job) => j.name),
        ['second']
      )
    }
    await api(path, 'DELETE')
    await api(path, 'GET', undefined, 404)
  }
})
