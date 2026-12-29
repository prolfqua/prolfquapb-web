# prolfquapb-web

The TypeScript client for prolfquapb runs in the browser. R and Julia serve the same [Lit app](src/app.ts) at `/prolfqua`. All [API calls](src/api.ts) use the page's origin and append `/api` to the app path. Choose the server by URL. Workspace links belong to the server that created them and give their holder edit access.

The client and tests originated in [prolfqua/prolfquapb at 0678697](https://github.com/prolfqua/prolfquapb/tree/067869769c485bf79918a473b97905f5cbe02d6f/web). The source is public. The package is marked private to prevent publication to the npm registry.

## Build and test the client alone

Use Node 22.12 or newer. Run these commands from this directory.

```sh
npm ci
npm run test:unit
npm run build
npx playwright install chromium webkit
npm run test:ui
```

The build type-checks the app, test suites and scripts and writes static files to `dist/`. The [standalone tests](tests/ui/) serve that build with Vite preview, intercept the API and check the controls and version handling in Chromium and WebKit. [CI](.github/workflows/ci.yml) runs these checks and saves the versioned npm archive. It needs no analysis runtime or benchmark data.

The browser downloads the plotting, Parquet and table code with the app. An open tab can still draw plots after a new release removes the old assets. The standalone browser tests simulate this by returning HTTP 404 for all asset requests after the benchmark picker appears.

## Explore results

**Normalization → Heatmap** ranks features by CV (sample SD divided by mean of the observed raw intensities across included runs). It displays up to 500 variable features as normalized row z-scores. Complete-linkage clustering uses Euclidean distances on those scores. When two rows or two samples have no shared measurements, the corresponding axis uses sample first-percentile filling for clustering. Toggling imputation keeps the same order. Only the sample dendrogram is drawn.

**Results** links the volcano and the table for the selected contrast. Select a point to locate its row, select a row to highlight its point, or filter the table to restrict the plotted features.

**Compare → Scatterplots** matches feature IDs within one contrast. The fold-change and FDR panels each use the features with finite values in both analyses for that metric. The dotted line marks equality. Colors indicate which analysis has FDR below 0.1. When you compare more than two analyses, choose the X and Y analyses for the plots. Coverage and the two tables still include every selected analysis.

## Serve both backends on one portal

GitHub Actions tests the client in Chromium and WebKit and uploads one npm archive. Both application images bundle that archive. The portal routes `/prolfqua` directly to `prolfquapb` (R) and `/prolfqua/julia` to `prolfquapb-jl` (Julia). For Julia the portal replaces the public prefix with `/prolfqua` and sets `X-Forwarded-Prefix: /prolfqua/julia`. Each container serves its own HTML, assets and API and has its own workspace store.

## Connect to a backend

Keep `prolfquapb-web`, [prolfquapb](https://github.com/prolfqua/prolfquapb) (R server and staged examples) and [prolfqua-jl](https://github.com/prolfqua/prolfqua-jl) (Julia server) as sibling checkouts. Build the UI once. Follow the [R setup](https://github.com/prolfqua/prolfquapb#browser) for dependencies and staging. Only run `Rscript --vanilla examples.R` in `prolfquapb/web` for initial preparation. It replaces the staged examples. Both servers read those inputs and keep separate private workspace trees.

| Server | Start from this directory in a separate terminal | App | Development proxy |
| --- | --- | --- | --- |
| R | `(cd ../prolfquapb/web && Rscript --vanilla server.R)` | [port 8771](http://127.0.0.1:8771/prolfqua) | `npm run dev -- --backend r` |
| Julia | `make -C ../prolfqua-jl web` | [port 8772](http://127.0.0.1:8772/prolfqua) | `npm run dev -- --backend julia` |

For live editing, run one proxy command and open the Vite URL ending in `/prolfqua/`. The proxy preserves the Host header for same-origin requests. Edits made through it go to the running server. Production servers read `prolfquapb-web/dist` directly. Set `PROLFQUAPB_UI` to the absolute path of an unpacked `dist` to use a specific release.

## Run against real servers

The [test launcher](tests/server.ts) starts a new loopback server on a free port for each API run or Playwright worker, passes a temporary workspace directory and removes it on exit. The live suites require the built client and all 12 staged benchmarks. For Julia, run `make -C ../prolfqua-jl web-deps` once. The live suites run locally where these data and dependencies are available.

```sh
npm run test:api -- --backend r
npm run test:api -- --backend julia
npm run test:e2e -- --project=webkit-r
npm run test:e2e -- --project=webkit-mobile-julia
npm run test:e2e
```

The last command runs [all eight projects](playwright.config.ts). Combine `chromium` or `webkit`, optional `-mobile`, and `-r` or `-julia`. Desktop uses mouse input at 1280 × 800. Mobile uses touch at 375 × 667. These tests emulate mobile devices in browser engines.

[Browser tests](tests/e2e/benchmarks.spec.ts) cover benchmark selection, edits and reload, group plots, CPTAC VSN, method changes, failure messages and calibration retry. They run a Q Exactive analysis, inspect the plot and table, and reopen the fit. [API tests](tests/api/) check both servers' method lists, QC, error messages, normalization, analyses, comparisons, exports and ZIP round trips. Run `make -C ../prolfqua-jl compare-analysis` for numerical and cross-server checks.

## API version 1

[Types](src/types.ts) define the payloads. The client loads `GET /capabilities`, `GET /examples` and `GET /methods` under the API prefix. An incompatible `apiVersion` stops startup. The client uses the feature flags and advertised methods to populate the controls. The backend identifier and package version are informational.

The server supplies the ordered `normalizations` array of method IDs. Its first entry is the default. The client displays the corresponding `normalizationLabels` entry when available and otherwise shows the ID. Previews and analyses send the original ID. Adding a method to the backend catalogue requires no client change.

`GET /methods` returns model IDs (`name`), labels, descriptions, provider packages, input and log-scale requirements, and a JSON Schema for each model. Workspace responses supply ordered `inputModes`. Each entry gives an `id`, `label`, `level`, `values`, ordered `methods` and a `defaultMethod`. The first mode opens by default. Changing modes keeps the selected method and settings whenever it remains compatible.

The client submits `level`, `values`, `normalization` and `method` as before. Blank settings use model defaults. Selecting null sends an explicit JSON null. Saved results stay available if the receiving server cannot rerun that model or its settings.

| Capability | R | Julia |
| --- | --- | --- |
| Annotation | CSV, TSV, XLSX | CSV, TSV, XLSX |
| Normalization | VSN (default), robust scaling, low-CV robust scaling, log₂ only, TIC, median scaling, PQN, RLR, RlrMA and LoessF | Same ten choices |
| ZIP upload, differential expression, APB export | Available | Available |
| Analysis methods | Loaded compatible R models | Loaded compatible Julia models |

Both analysis backends read APB Parquet. For an existing APB MuData file, run `apb2 reformat scored.h5mu result.parquet` before staging the result. The optional APB Studio adapter in the R server runs this command on first use.

The two older Q Exactive FragPipe benchmarks lack a recognized intensity mapping in Julia. Their Overview works. Normalization needs a valid mapping for the selected input.

## Package a build

`npm pack` rebuilds the client and packages the static files in `package/dist/`. To update both Docker images, bump the client version and copy the same archive to `web/ui` in each backend repository. Update both Dockerfiles and remove the superseded archive. Neither container needs Node at runtime.
