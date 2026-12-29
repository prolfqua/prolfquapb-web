# prolfquapb-web 0.1.7

- Report inputs, model choices, defaults and settings now come from the server. Saved results stay readable when their model is unavailable.

# prolfquapb-web 0.1.6

- The server supplies normalization choices, their order and labels. New method IDs work without rebuilding the client.

# prolfquapb-web 0.1.5

- Preview TIC, median scaling, PQN, RLR, RlrMA and LoessF in both apps and carry the selected method into differential expression.

# prolfquapb-web 0.1.4

- Julia loads the institution logos from its own container, so the page works independently of the R service.

# prolfquapb-web 0.1.3

- The client ships as a tested npm archive bundled into the R and Julia applications. Deploying the interface requires only those two containers.

- Serve the same interface at `/prolfqua` for R and `/prolfqua/julia` for Julia. Each page keeps its analyses, downloads and workspace links on its own backend.

# prolfquapb-web 0.1.2

- Compare log₂ fold changes and FDRs side by side for matched proteins or peptides in one contrast. Choose a pair when comparing three or more analyses.
- Select a volcano point to locate its row or select a row to highlight its point. Table filters update the volcano.
- The normalization heatmap shows up to 500 features ranked by raw CV. It clusters the normalized rows and samples, with a sample dendrogram and group colors above the matrix.

# prolfquapb-web 0.1.1

- Open workspaces keep drawing charts and loading results after a server update replaces the previous build's files. The browser downloads the chart and table code when the app opens.

# prolfquapb-web 0.1.0

- The shared tests now check 20 method names, completed differential expression analyses, saved results, comparisons and downloads on both R and Julia.

- Use one TypeScript interface with R or Julia. The server advertises its available operations, annotation formats, normalization methods and analysis models. The client explains unavailable actions before a request is made.
- Keep the preview consistent when the normalization changes while a heatmap is loading.
- Run the shared API and desktop and mobile browser tests against either backend.
