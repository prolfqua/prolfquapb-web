import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'

// R and Julia mount the app at /prolfqua. Vite expects a trailing slash.
function mountApp(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    if (req.url === '/prolfqua') req.url = '/prolfqua/'
    next()
  })
}

export default defineConfig({
  base: '/prolfqua/',
  // The portal mounts the same bundle at two paths. Resolve imported assets beside the script or stylesheet.
  experimental: { renderBuiltUrl: (_, { hostType }) => ({ relative: hostType !== 'html' }) },
  // Both servers replace dist on release. An open workspace must already have its plots and tables.
  build: { rolldownOptions: { output: { codeSplitting: false } }, cssCodeSplit: false },
  plugins: [{ name: 'prolfquapb', configureServer: mountApp, configurePreviewServer: mountApp }]
})
