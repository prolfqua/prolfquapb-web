import Plotly from 'plotly.js-dist-min'
import type { Data, Layout } from 'plotly.js'
import type { QC, Sample, Result, Preview, Curve, MissingGroup, ClusterTree } from './types.ts'
import { groups, type PairedPoint } from './comparison.ts'
import { palette, sampleLabel, sampleColor } from './labels.ts'

const layout: Partial<Layout> = {
  autosize: true,
  margin: { t: 22, l: 65, r: 25, b: 65 },
  font: { family: 'system-ui', size: 12, color: '#41566c' },
  xaxis: { gridcolor: '#e7edf2', automargin: true },
  yaxis: { gridcolor: '#e7edf2', automargin: true },
  legend: { orientation: 'h', y: 1.16 }
}
const options = { responsive: true, displaylogo: false }
const axis = (text: string) => ({ title: { text }, automargin: true, gridcolor: '#e7edf2' })

export function quality(el: HTMLElement, qc: QC, samples: Sample[], plot: string) {
  const names = samples.map(sampleLabel)
  const colors = samples.map((s) => sampleColor(samples, s))
  const style = { ...layout }
  let data: Data[]
  if (plot === 'PCA') {
    const pca = qc.pca
    if (!pca) {
      Plotly.purge(el)
      el.textContent = 'PCA needs three samples and two features measured in every sample.'
      return
    }
    el.textContent = ''
    data = [
      {
        type: 'scatter',
        mode: 'text+markers',
        x: pca.coords.map((p) => p[0]),
        y: pca.coords.map((p) => p[1]),
        text: names,
        textposition: 'top center',
        marker: { color: colors, size: 12 },
        hovertext: samples.map((s) => s.name)
      }
    ]
    style.xaxis = axis('PC1 (' + pca.variance[0] + '%)')
    style.yaxis = axis('PC2 (' + pca.variance[1] + '%)')
  } else if (plot === 'Missingness') {
    const { rows, labels, runs, tree } = qc.heatmap
    if (!rows.length) {
      Plotly.purge(el)
      el.textContent = 'All features were measured in every run.'
      return
    }
    const x = runs.map((_, i) => i)
    const z = rows.map((row) => runs.map((id) => Number(row[id - 1])))
    data = [
      {
        type: 'heatmap',
        x,
        y: labels,
        z,
        customdata: z.map((row) => row.map((v, i) => names[runs[i] - 1] + (v ? ' · Missing' : ' · Observed'))),
        hovertemplate: '%{y}<br>%{customdata}<extra></extra>',
        zmin: 0,
        zmax: 1,
        showscale: false,
        zsmooth: false,
        colorscale: [
          [0, '#ffffff'],
          [1, '#000000']
        ]
      }
    ]
    style.xaxis = {
      tickmode: 'array',
      tickvals: x,
      ticktext: runs.map((id) => names[id - 1]),
      showgrid: false,
      zeroline: false,
      automargin: true,
      range: [-0.5, runs.length - 0.5]
    }
    style.yaxis = {
      type: 'category',
      domain: [0, 0.86],
      autorange: 'reversed',
      showticklabels: false,
      ticks: '',
      showgrid: false,
      title: { text: 'Features' }
    }
    style.shapes = runs.map((id, i) => ({
      type: 'rect',
      x0: i - 0.5,
      x1: i + 0.5,
      yref: 'paper',
      y0: 0.87,
      y1: 0.9,
      fillcolor: colors[id - 1],
      line: { width: 0 }
    }))
    if (tree) {
      style.yaxis2 = { domain: [0.91, 1], visible: false, rangemode: 'tozero' }
      data.push(columnTree(runs, tree))
    }
  } else if (plot === 'Correlation') {
    data = [{ type: 'heatmap', x: names, y: names, z: qc.correlation, colorscale: 'Blues', hoverongaps: false }]
  } else if (plot === 'Intensity') {
    data = qc.quantiles.map((y, i) => ({
      type: 'box',
      name: names[i],
      y,
      boxpoints: false,
      marker: { color: colors[i] },
      showlegend: false
    }))
    style.yaxis = axis('Log₂ intensity')
  } else {
    data = [{ type: 'bar', x: names, y: qc.missing, marker: { color: colors } }]
    style.yaxis = axis('Missing measurements (%)')
  }
  return Plotly.newPlot(el, data, style, options)
}

// hclust numbers leaves by negative sample index and internal nodes by merge order.
function columnTree(order: number[], tree: ClusterTree): Data {
  const nodes = new Map(order.map((id, x) => [-id, { x, y: 0 }]))
  const x: number[] = []
  const y: number[] = []
  tree.merge.forEach(([left, right], index) => {
    const a = nodes.get(left)!
    const b = nodes.get(right)!
    const height = tree.height[index]
    x.push(a.x, a.x, b.x, b.x, NaN)
    y.push(a.y, height, height, b.y, NaN)
    nodes.set(index + 1, { x: (a.x + b.x) / 2, y: height })
  })
  return {
    type: 'scatter',
    mode: 'lines',
    x,
    y,
    yaxis: 'y2',
    line: { color: 'black', width: 1 },
    hoverinfo: 'skip',
    showlegend: false
  }
}

function abundanceHeatmap(views: Preview['views'], samples: Sample[], names: string[], impute: boolean) {
  const { rowOrder: rows, columnTree: tree } = views
  const runs = tree?.order ?? samples.map((_, i) => i + 1)
  const matrix = impute ? views.imputed : views.observed
  const z = rows.map((row) => runs.map((run) => matrix[row - 1][run - 1]))
  let limit = 0
  for (const row of z) for (const value of row) if (value != null) limit = Math.max(limit, Math.abs(value))
  const labels = runs.map((id) => names[id - 1])
  const x = runs.map((_, i) => i)
  const data: Data[] = [{
    type: 'heatmap',
    x,
    y: rows.map((_, i) => i),
    z,
    zmin: -limit,
    zmax: limit,
    colorscale: [[0, '#2166AC'], [0.5, '#F7F7F7'], [1, '#B2182B']],
    colorbar: { thickness: 10, len: 0.68, y: 0.4, title: { text: 'Row z' } },
    customdata: rows.map((row) => runs.map((run) => {
      const measured = views.observed[row - 1][run - 1] != null
      const value = matrix[row - 1][run - 1]
      const state = value == null ? 'Missing' : (measured ? 'Measured' : 'Imputed') + ' · z = ' + value.toFixed(2)
      return names[run - 1] + ' · ' + samples[run - 1].group + '<br>' +
        views.features[row - 1].replaceAll('~lfq~', '<br>') + '<br>' + state
    })),
    hovertemplate: '%{customdata}<extra></extra>'
  }]
  const top = tree ? 0.80 : 0.94
  const style: Partial<Layout> = {
    ...layout,
    margin: { t: 10, r: 2, b: 55, l: 6 },
    xaxis: {
      range: [-0.5, runs.length - 0.5],
      tickmode: 'array', tickvals: x, ticktext: labels, tickangle: 'auto', automargin: true,
      showgrid: false, zeroline: false
    },
    yaxis: { domain: [0, top], range: [rows.length - 0.5, -0.5], visible: false },
    shapes: [{
      type: 'rect', xref: 'x domain', yref: 'y domain', x0: 0, x1: 1, y0: 0, y1: 1,
      fillcolor: '#D3D3D3', layer: 'below', line: { width: 0 }
    }, ...runs.map((id, i) => ({
      type: 'rect' as const, x0: i - 0.5, x1: i + 0.5, yref: 'paper' as const, y0: top + 0.008, y1: top + 0.042,
      fillcolor: sampleColor(samples, samples[id - 1]), line: { width: 0 }
    }))]
  }
  if (tree) {
    data.push(columnTree(runs, tree))
    style.yaxis2 = { domain: [top + 0.05, 1], visible: false, range: [0, (tree.height.at(-1) || 1) * 1.04] }
  }
  return { data, style }
}

export function missingGroups(el: HTMLElement, groups: MissingGroup[], total: number) {
  // Use the same axes across group facets, as in the QC report.
  const lines = groups.flatMap((group) => group.density).filter((line) => line !== null)
  const xmin = lines.map((line) => line.x[0])
  const xmax = lines.map((line) => line.x.at(-1)!)
  const ymax = lines.map((line) => Math.max(...line.y))
  const densityAxes = lines.length
    ? {
        xaxis: { range: [Math.min(...xmin), Math.max(...xmax)] },
        yaxis: { range: [0, 1.05 * Math.max(...ymax)] }
      }
    : {}
  return Promise.all(
    Array.from(el.querySelectorAll<HTMLElement>('.group-plot'), (plot, i) =>
      missingGroup(plot, groups[Math.floor(i / 3)], i % 3, total, densityAxes)
    )
  )
}

function missingGroup(
  el: HTMLElement,
  summary: MissingGroup,
  panel: number,
  total: number,
  densityAxes: Partial<Layout>
) {
  const style = { ...layout, margin: { t: 28, l: 54, b: 50, r: 12 } }
  let data: Data[]
  if (panel === 2) {
    data = summary.density.flatMap((line, k): Data[] =>
      line
        ? [
            {
              type: 'scatter',
              mode: 'lines',
              x: line.x,
              y: line.y,
              name: k + ' missing',
              line: { color: palette[k % palette.length], width: 2 },
              fill: 'tozeroy',
              fillcolor: palette[k % palette.length] + '1a',
              hovertemplate: '%{x:.2f} · %{y:.3f}'
            }
          ]
        : []
    )
    style.xaxis = { ...axis('Log₁₀ mean intensity'), ...densityAxes.xaxis }
    style.yaxis = { ...axis('Density'), ...densityAxes.yaxis }
    style.legend = { orientation: 'h', y: 1.02, yanchor: 'bottom', font: { size: 10 } }
  } else {
    let sum = 0
    const y = summary.counts.map((n) => (panel ? (sum += n) : n))
    data = [
      {
        type: 'bar',
        x: y.map((_, k) => k),
        y,
        marker: { color: 'white', line: { color: 'black', width: 1 } },
        text: y.map((n) => n.toLocaleString('en-US')),
        textposition: 'outside',
        textangle: -45,
        hovertemplate: '%{x} missing · %{y:,} features<extra></extra>'
      }
    ]
    style.xaxis = { ...axis('Missing runs'), dtick: 1, zeroline: false }
    style.yaxis = { ...axis(panel ? 'Cumulative features' : 'Features'), range: [0, total * 1.25] }
  }
  return Plotly.newPlot(el, data, style, options)
}

export function agreement(el: HTMLElement, points: PairedPoint[], names: string[], metric: 'Log₂ FC' | 'FDR') {
  if (!points.length) {
    Plotly.purge(el)
    el.textContent = 'No features have ' + metric + ' in both analyses for this contrast.'
    return
  }
  el.textContent = ''
  const data: Data[] = []
  let low = 0
  let high = metric === 'FDR' ? 1 : 0
  for (const [key, group] of Object.entries(groups)) {
    const values = points.filter((p) => p.group === key)
    if (!values.length) continue
    for (const { x, y } of values) {
      low = Math.min(low, x, y)
      high = Math.max(high, x, y)
    }
    data.push({
      type: 'scattergl', mode: 'markers', name: group.label,
      x: values.map((p) => p.x), y: values.map((p) => p.y), text: values.map((p) => p.id),
      marker: { size: 5, color: group.color, opacity: 0.65 },
      hovertemplate: '%{text}<br>' + names[0] + ' · %{x:.4g}<br>' + names[1] + ' · %{y:.4g}<extra></extra>'
    })
  }
  const padding = (high - low || 1) * 0.035
  const range = [low - padding, high + padding]
  return Plotly.newPlot(el, data, {
    ...layout, showlegend: false, margin: { l: 60, r: 12, b: 55, t: 18 },
    xaxis: { ...axis(names[0] + ' · ' + metric), range, constrain: 'domain' },
    yaxis: { ...axis(names[1] + ' · ' + metric), range, constrain: 'domain', scaleanchor: 'x' },
    shapes: [{
      type: 'line', x0: low, x1: high, y0: low, y1: high,
      line: { color: '#354f67', width: 1.3, dash: 'dot' }
    }]
  }, options)
}

function plottable(r: Result): r is Result & { estimate: number; FDR: number } {
  return Number.isFinite(r.estimate) && Number.isFinite(r.FDR)
}

const minusLog = (fdr: number) => -Math.log10(Math.max(fdr, 1e-300))

function volcanoData(rows: Result[]) {
  const plotted = rows.filter(plottable)
  const data: Data[] = ['Lower', 'Other', 'Higher'].map((name, index) => {
    const values = plotted.filter((r) => (r.significant ? (r.estimate > 0 ? 2 : 0) : 1) === index)
    return {
      type: 'scattergl',
      name,
      mode: 'markers',
      x: values.map((r) => r.estimate),
      y: values.map((r) => minusLog(r.FDR)),
      text: values.map((r) => r.peptide_Id ?? r.protein_Id),
      customdata: values.map((r) => r.FDR),
      hovertemplate: '%{text}<br>Log₂ FC %{x:.4g}<br>FDR %{customdata:.4g}<extra></extra>',
      marker: { color: ['#156ba8', '#a6b6c5', '#d75c35'][index], size: 5, opacity: 0.72 }
    }
  })
  data.push({
    type: 'scatter', mode: 'markers', name: 'Selected', showlegend: false, hoverinfo: 'skip',
    x: [], y: [], marker: { size: 15, symbol: 'circle-open', color: '#172b43', line: { width: 2.5 } }
  })
  return data
}

export async function volcano(el: HTMLElement, rows: Result[], choose: (id: string) => void) {
  const style: Partial<Layout> = {
    ...layout,
    xaxis: axis('Log₂ fold change'),
    yaxis: axis('−log₁₀ FDR'),
    shapes: [-1, 1].map((x) => ({
      type: 'line', x0: x, x1: x, y0: 0, y1: 1, yref: 'paper',
      line: { color: '#8897a8', dash: 'dot', width: 1 }
    }))
  }
  const graph = await Plotly.newPlot(el, volcanoData(rows), style, options)
  graph.on('plotly_click', ({ points }) => {
    const point = points[0]
    if (point) choose(point.data.text![point.pointNumber])
  })
  return {
    filter: (active: Result[]) => Plotly.react(el, volcanoData(active), style, options),
    highlight: (row?: Result) => {
      const point = row && plottable(row) ? row : undefined
      return Plotly.restyle(el, { x: [point ? [point.estimate] : []], y: [point ? [minusLog(point.FDR)] : []] }, 3)
    }
  }
}

function curves(lines: Curve[], samples: Sample[], names: string[]): Data[] {
  const colors = samples.map((s) => sampleColor(samples, s))
  return lines.flatMap((line, i): Data[] =>
    line
      ? [
          {
            type: 'scatter',
            mode: 'lines',
            x: line.x,
            y: line.y,
            name: names[i],
            showlegend: false,
            line: { width: 1.6, color: colors[i] },
            hovertemplate: names[i] + ' · ' + samples[i].group + '<br>%{x:.2f} · %{y:.3f}<extra></extra>'
          }
        ]
      : []
  )
}

export function diagnostic(
  el: HTMLElement,
  preview: Preview,
  samples: Sample[],
  names: string[],
  plot: string,
  impute: boolean,
  panel: number
) {
  const views = preview.views
  const style = { ...layout, margin: { t: 12, b: 55, l: 60, r: 14 } }
  let data: Data[]
  if (plot === 'Densities') {
    data = curves(panel ? preview.after : preview.before, samples, names)
    style.xaxis = axis(panel ? 'Transformed intensity' : 'Log₂ intensity')
    style.yaxis = axis('Density')
  } else if (plot === 'Variability') {
    const key = (['cv', 'log2', 'normalized'] as const)[panel]
    data = preview.spread.map((r, i) => ({
      type: 'violin',
      name: r.group,
      y: r[key],
      points: false,
      meanline: { visible: false },
      box: { visible: true },
      line: { color: i === preview.spread.length - 1 ? '#65798c' : palette[i % palette.length] },
      showlegend: false,
      spanmode: 'hard',
      hoverinfo: 'y+name'
    }))
    style.yaxis = axis(panel ? 'Standard deviation' : 'Coefficient of variation')
  } else if (plot === 'Mean vs SD') {
    const points = panel ? preview.meanAfter : preview.meanBefore
    const trend = panel ? preview.trendAfter : preview.trendBefore
    data = [
      {
        type: 'scatter',
        mode: 'markers',
        x: points.map((p) => p[0]),
        y: points.map((p) => p[1]),
        showlegend: false,
        hovertemplate: 'Mean %{x:.2f} · SD %{y:.3f}<extra></extra>',
        marker: { color: panel ? palette[1] : palette[0], size: 5, opacity: 0.35 }
      }
    ]
    if (trend) {
      data.push({
        type: 'scatter',
        mode: 'lines',
        x: trend.x,
        y: trend.y,
        showlegend: false,
        line: { color: '#bd4111', width: 3 },
        hovertemplate: 'LOESS · Mean %{x:.2f} · SD %{y:.3f}<extra></extra>'
      })
    }
    style.xaxis = axis('Mean intensity')
    style.yaxis = axis('Standard deviation')
  } else if (plot === 'Heatmap') {
    if (!views.features.length) {
      Plotly.purge(el)
      el.textContent = 'No features have two or more measurements with different intensities.'
      return
    }
    const heatmap = abundanceHeatmap(views, samples, names, impute)
    return Plotly.newPlot(el, heatmap.data, heatmap.style, options)
  } else {
    const pca = impute ? views.filledPca : views.pca
    if (!pca) {
      Plotly.purge(el)
      el.textContent = 'PCA needs three samples and two complete, variable features.'
      return
    }
    el.textContent = ''
    data = [
      {
        type: 'scatter',
        mode: 'text+markers',
        x: pca.coords.map((r) => r[0]),
        y: pca.coords.map((r) => r[1]),
        text: names,
        textposition: 'top center',
        hovertext: samples.map((s) => s.name),
        marker: { color: samples.map((s) => sampleColor(samples, s)), size: 11 }
      }
    ]
    style.xaxis = axis('PC1 (' + pca.variance[0] + '%)')
    style.yaxis = axis('PC2 (' + pca.variance[1] + '%)')
  }
  return Plotly.newPlot(el, data, style, options)
}
