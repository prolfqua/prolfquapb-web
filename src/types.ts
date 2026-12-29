export interface Sample {
  file: string
  name: string
  group: string
  subject: string
  CONTROL: string
  [column: string]: string
}
export interface Contrast {
  name: string
  expression: string
}
export interface Settings {
  level: string
  values: string
  normalization: string
  method: { name: string; [parameter: string]: unknown }
}
export interface RequestData {
  samples: Sample[]
  contrasts: Contrast[]
  settings: Settings
}
export interface Property {
  type: string | string[]
  enum?: string[]
  minLength?: number
  default?: string | boolean | number
}
export interface Method {
  name: string
  label: string
  description: string
  package: string
  needs_log: boolean
  needs: string
  schema: { properties: Record<string, Property> }
}
export interface Info {
  label: string
  levels: Record<string, number>
  inference?: {
    inferred_groups: number
    assigned: number
    input_features: number
    winning_proteins: number
    subsumed_proteins: number
  } | null
  runs: number
}
export interface Example extends Info {
  id: string
  source: string
  software: string
  studio: boolean
  groups?: number
}
export interface Job {
  name: string
  settings: Settings
  state: 'queued' | 'running' | 'done' | 'failed'
  error?: string
  rows?: number
  hits?: number
}
export interface InputMode {
  id: string
  label: string
  level: string
  values: string
  methods: string[]
  defaultMethod: string
}
export interface Workspace extends Info {
  inputModes: InputMode[]
  id: string
  jobs: Job[]
}
export interface ClusterTree {
  merge: [number, number][]
  height: number[]
}
export interface AbundanceTree extends ClusterTree {
  order: number[]
  filled: boolean
}
export interface QC {
  level: string
  counts: Record<string, number>[]
  features: number
  complete: number
  unmeasured: number
  heatmap: {
    rows: string[]
    runs: number[]
    labels: string[]
    tree: ClusterTree | null
  }
  pca: { coords: number[][]; variance: number[]; features: number } | null
  missing: number[]
  quantiles: number[][]
  correlation: number[][]
}
export interface Result {
  protein_Id: string
  peptide_Id?: string
  fasta_gene_names?: string
  contrast: string
  estimate: number | null
  FDR: number | null
  significant: boolean
}
export interface AlignedResult {
  protein_Id?: string
  peptide_Id?: string
  contrast: string
  method: string
  effect: number | null
  FDR: number | null
}
export interface Comparison {
  coverage: { estimated_by: string; pairs: number }[]
  aligned: AlignedResult[]
  conflicts: Record<string, unknown>[]
}

export interface Capabilities {
  apiVersion: number
  backend: string
  version: string
  normalizations: string[]
  normalizationLabels?: Record<string, string>
  annotationFormats: string[]
  features: {
    annotation: boolean
    normalization: boolean
    upload: boolean
    dea: boolean
    export: boolean
  }
}
export type Curve = { x: number[]; y: number[] } | null
export interface MissingGroup {
  counts: number[]
  density: Curve[]
}
export interface Preview {
  features: number
  before: Curve[]
  after: Curve[]
  spread: { group: string; cv: number[]; log2: number[]; normalized: number[] }[]
  meanBefore: number[][]
  meanAfter: number[][]
  trendBefore: Curve
  trendAfter: Curve
  views: {
    features: string[]
    observed: (number | null)[][]
    imputed: number[][]
    rowOrder: number[]
    rowsFilled: boolean
    columnTree: AbundanceTree | null
    pca: QC['pca']
    filledPca: QC['pca']
    missing: number[]
  }
  check: {
    eta: number
    used: number
    sampled: number
    null?: { splits: number; p05: number; fdr: number; ks: number }
  } | null
}

export interface PreviewJob {
  name: string
  state: Job['state']
  preview?: Preview
  error?: string
}
