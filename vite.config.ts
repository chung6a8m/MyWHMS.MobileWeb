import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Connect, Plugin } from 'vite'

const mobileBase = '/m/'

function mobileNavigation(): Plugin {
  const middleware: Connect.NextHandleFunction = (request, response, next) => {
    if (!request.url || (request.method !== 'GET' && request.method !== 'HEAD')) return next()
    const url = new URL(request.url, 'http://127.0.0.1')
    if (url.pathname === '/m') {
      response.writeHead(308, { Location: mobileBase + url.search }).end()
      return
    }
    let path: string
    try {
      path = decodeURIComponent(url.pathname)
    } catch {
      return next()
    }
    const acceptsHtml = request.headers.accept?.split(',').some(type => type.trim().split(';')[0] === 'text/html')
    if (acceptsHtml && path.startsWith(mobileBase) && !path.startsWith('/m/assets/') &&
        !path.slice(path.lastIndexOf('/') + 1).includes('.')) {
      request.url = mobileBase + 'index.html' + url.search
    }
    next()
  }

  return {
    name: 'mobile-navigation',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    base: mobileBase,
    appType: 'mpa',
    define: { 'import.meta.env.VITE_API_MODE': JSON.stringify(demo ? 'mock' : 'live') },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    build: { outDir: demo ? 'dist-demo' : 'dist' },
    plugins: [
      react(),
      mobileNavigation(),
      {
        name: 'mobile-build-manifest',
        apply: 'build',
        generateBundle() {
          const git = (args: string[]) =>
            execFileSync('git', args, { encoding: 'utf8' }).trim()
          const revision = git(['rev-parse', 'HEAD'])
          const lockSha256 = createHash('sha256').update(readFileSync('package-lock.json')).digest('hex')
          const artifact = {
            clientRevision: revision,
            dirty: Boolean(git(['status', '--porcelain'])),
            lockSha256,
            node: process.versions.node,
            npm: process.env.npm_config_user_agent?.match(/^npm\/([^ ]+)/)?.[1] ?? null,
            mode: demo ? 'mock' : 'live',
            basePath: mobileBase,
            apiContractVersion: 'mobile-v1',
            verifiedBackendRevision: null,
          }
          this.emitFile({
            type: 'asset',
            fileName: 'manifest.json',
            source: JSON.stringify(artifact, null, 2) + '\n',
          })
        },
      },
    ],
  }
})
