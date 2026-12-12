import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Connect, Plugin } from 'vite'

const mobileBase = '/m/'
const trialBackendRevision = 'a4e97dcfbf9cece6e669bac209683628fe7c45a2'
const sha256 = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex')

function artifactManifest(demo: boolean, draftRecovery: boolean): Plugin {
  return {
    name: 'mobile-build-manifest',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
        const index = bundle['index.html']
        if (index?.type !== 'asset' || typeof index.source !== 'string' || !index.source.includes('</head>')) {
          throw new Error('Cannot identify the mobile build HTML')
        }
        const fileHashes = () => Object.fromEntries(Object.keys(bundle).sort().map(name => {
          const output = bundle[name]
          if (name !== 'index.html' && !/^assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(name)) {
            throw new Error(`Unexpected mobile build file: ${name}`)
          }
          return [name, sha256(output.type === 'chunk' ? output.code : output.source)]
        }))
        const identity = {
          schemaVersion: 1,
          clientRevision: git(['rev-parse', 'HEAD']),
          dirty: Boolean(git(['status', '--porcelain'])),
          lockSha256: sha256(readFileSync('package-lock.json')),
          node: process.versions.node,
          npm: process.env.npm_config_user_agent?.match(/^npm\/([^ ]+)/)?.[1] ?? null,
          vite: JSON.parse(readFileSync('node_modules/vite/package.json', 'utf8')).version as string,
          mode: demo ? 'mock' : 'live',
          basePath: mobileBase,
          apiContractVersion: 'mobile-v1',
          draftRecovery,
          targetBackendRevision: demo ? null : trialBackendRevision,
        }
        const buildId = sha256(JSON.stringify({ ...identity, files: fileHashes() }))
        index.source = index.source.replace('</head>', `  <meta name="mywhms-build" content="${buildId}" />\n</head>`)
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.json',
          source: JSON.stringify({ ...identity, buildId, files: fileHashes() }, null, 2) + '\n',
        })
      },
    },
  }
}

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
  const draftRecovery = !demo && loadEnv(mode, process.cwd()).VITE_MW03_DRAFT_RECOVERY === 'true'
  return {
    base: mobileBase,
    appType: 'mpa',
    define: { 'import.meta.env.VITE_API_MODE': JSON.stringify(demo ? 'mock' : 'live') },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    publicDir: false,
    build: { outDir: demo ? 'dist-demo' : 'dist', sourcemap: false },
    plugins: [react(), mobileNavigation(), artifactManifest(demo, draftRecovery)],
  }
})
