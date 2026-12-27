# prolfquapb-web

The TypeScript client for prolfquapb runs in the browser. R and Julia serve the same [Lit app](src/app.ts) at `/prolfqua`. All [API calls](src/api.ts) use the page's origin and the prefix `/prolfqua/api`. Choose the server by URL. Workspace links belong to the server that created them and give their holder edit access.

The client and tests originated in [fgcz/prolfquapb at 0678697](https://github.com/fgcz/prolfquapb/tree/067869769c485bf79918a473b97905f5cbe02d6f/web). The npm package is private.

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

## Connect to a backend

Keep `prolfquapb-web`, `prolfquapb` (R server and staged examples) and `prolfqua-jl` (Julia server) as sibling checkouts. Build the UI once. Follow the [R setup](https://github.com/fgcz/prolfquapb#browser) for dependencies and staging. Only run `Rscript --vanilla examples.R` in `prolfquapb/web` for initial preparation. It replaces the staged examples. Both servers read those inputs and keep separate private workspace trees.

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

[Browser tests](tests/e2e/benchmarks.spec.ts) cover benchmark selection, edits and reload, group plots, CPTAC VSN, method changes, failure messages and calibration retry. [API tests](tests/api/) check the capabilities, catalogue, QC, error messages and normalization on both servers. They also exercise the full analysis and export round trip on R. Numerical parity checks live with the Julia server.

## API version 1

[Types](src/types.ts) define the payloads. The client loads `GET /capabilities`, `GET /examples` and `GET /methods` under the API prefix. An incompatible `apiVersion` stops startup. The client uses the feature flags and advertised methods to populate the controls. The backend identifier and package version are informational.

| Capability | R | Julia |
| --- | --- | --- |
| Annotation | CSV, TSV, XLSX | CSV, TSV |
| Normalization | VSN, robust scaling, low-CV robust scaling, log2 | Same four methods |
| ZIP upload, differential expression, APB export | Available | Unavailable |

The two older Q Exactive FragPipe benchmarks lack a recognized intensity mapping in Julia. Their Overview works. Normalization needs a valid mapping for the selected input.

## Package a build

`npm pack` rebuilds the client and packages the static files in `package/dist/`. To update the R Docker image, bump the client version, run `npm pack --pack-destination ../prolfquapb/web/ui`, update the archive name in the R Dockerfile and remove the superseded archive. The image and the Julia server can consume the same files without installing Node.
