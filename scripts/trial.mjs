import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { link, lstat, mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process, { argv, env, stderr, stdout } from 'node:process'
import { fileURLToPath, URL } from 'node:url'

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = /^[a-f0-9]{64}$/
const revision = /^[a-f0-9]{40}$/
const assetName = /^[\w-]+-[\w-]{8}\.(js|css)$/
const backendAssembly = 'MyWHMS.Web.dll'
const backendRuntimeFiles = [backendAssembly, 'MyWHMS.Web.deps.json', 'MyWHMS.Web.runtimeconfig.json']
const config = fileURLToPath(new URL('../Caddyfile.trial', import.meta.url))

async function readRegular(path) {
  if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular file: ${path}`)
  return readFile(path)
}

async function verifyBackend(publish, manifest, targetRevision) {
  const manifestBytes = await readRegular(manifest)
  const { schemaVersion, head, files, buildContext } = JSON.parse(manifestBytes)
  if (schemaVersion !== 2 || !revision.test(head) || buildContext?.inputs?.sourceSha !== head || !Array.isArray(files)) {
    throw new Error('Incomplete version-2 backend publish provenance')
  }
  if (head !== targetRevision) throw new Error('Artifact and backend publish revisions are incompatible')

  const checksums = new Map()
  for (const file of files) {
    if (typeof file?.path !== 'string' || !file.path || typeof file.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(file.sha256) || checksums.has(file.path)) {
      throw new Error('Invalid backend publish file inventory')
    }
    checksums.set(file.path, file.sha256.toLowerCase())
  }
  if (backendRuntimeFiles.some(name => !checksums.has(name))) {
    throw new Error('Backend publish inventory is missing a MyWHMS.Web runtime file')
  }
  for (const name of backendRuntimeFiles) {
    if (sha256(await readRegular(join(publish, name))) !== checksums.get(name)) {
      throw new Error(`Backend publish checksum differs: ${name}`)
    }
  }
  stdout.write(`Verified backend publish files at ${resolve(publish)}\n` +
    `Revision ${head}, DLL SHA-256 ${checksums.get(backendAssembly)}, manifest SHA-256 ${sha256(manifestBytes)}\n`)
}

async function readArtifact(artifact) {
  const manifestBytes = await readRegular(join(artifact, 'manifest.json'))
  const { buildId, files, ...identity } = JSON.parse(manifestBytes)
  if (identity.schemaVersion !== 1 || identity.dirty !== false || identity.mode !== 'live' ||
      identity.basePath !== '/m/' || identity.apiContractVersion !== 'mobile-v1' ||
      !revision.test(identity.clientRevision) || !digest.test(identity.lockSha256) ||
      !digest.test(buildId) || !revision.test(identity.targetBackendRevision)) {
    throw new Error('Expected a clean live mobile-v1 artifact for /m/')
  }
  const entries = (await readdir(artifact)).sort()
  if (entries.join('/') !== 'assets/index.html/manifest.json' || !(await lstat(join(artifact, 'assets'))).isDirectory()) {
    throw new Error('Unexpected artifact layout')
  }
  const assets = await readdir(join(artifact, 'assets'))
  if (!assets.length || assets.some(name => !assetName.test(name))) throw new Error('Unexpected asset filename')
  const names = ['index.html', ...assets.map(name => 'assets/' + name)].sort()
  if (Object.keys(files).sort().join('\n') !== names.join('\n')) throw new Error('Artifact file list differs from manifest')
  const contents = new Map()
  for (const name of names) {
    const bytes = await readRegular(join(artifact, name))
    if (sha256(bytes) !== files[name]) throw new Error(`Artifact checksum differs: ${name}`)
    contents.set(name, bytes)
  }
  const html = contents.get('index.html').toString('utf8')
  const marker = `  <meta name="mywhms-build" content="${buildId}" />\n`
  const source = html.replace(marker, '')
  const sourceHashes = Object.fromEntries(names.map(name => [name, name === 'index.html' ? sha256(source) : files[name]]))
  if (source === html || sha256(JSON.stringify({ ...identity, files: sourceHashes })) !== buildId) {
    throw new Error('Artifact build identity differs from manifest')
  }
  return { buildId, targetBackendRevision: identity.targetBackendRevision, contents, manifestBytes }
}

async function publish(path, bytes, replace = false) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = join(dirname(path), `.staged-${randomUUID()}`)
  await writeFile(temporary, bytes, { flag: 'wx' })
  try {
    if (replace) {
      await rename(temporary, path)
      return
    }
    try {
      await link(temporary, path)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      if (!(await readRegular(path)).equals(bytes)) throw new Error(`Release file collision: ${path}`, { cause: error })
    }
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error })
  }
}

async function activate(artifact, root, backendPublish, backendManifest) {
  const { buildId, targetBackendRevision, contents, manifestBytes } = await readArtifact(artifact)
  await verifyBackend(backendPublish, backendManifest, targetBackendRevision)
  for (const [name, bytes] of contents) {
    if (name !== 'index.html') await publish(join(root, 'shared', name), bytes)
    await publish(join(root, 'releases', buildId, name), bytes)
  }
  await publish(join(root, 'releases', buildId, 'manifest.json'), manifestBytes)
  await publish(join(root, 'current', 'index.html'), contents.get('index.html'), true)
  stdout.write(`Active build ${buildId}, manifest SHA-256 ${sha256(manifestBytes)}\n`)
}

async function serve(caddy, root, origin, backendPort, backendPublish, backendManifest) {
  const url = new URL(origin)
  if (!/^https?:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || !url.port ||
      !/^[1-9]\d{0,4}$/.test(backendPort) || Number(backendPort) > 65535 || backendPort === url.port) {
    throw new Error('Use a loopback trial origin and a separate loopback backend port')
  }
  const current = await readRegular(join(root, 'current', 'index.html'))
  const buildId = /<meta name="mywhms-build" content="([a-f0-9]{64})"/.exec(current.toString('utf8'))?.[1]
  if (!buildId) throw new Error('Active HTML does not identify a staged release')
  const release = await readArtifact(join(root, 'releases', buildId))
  if (release.buildId !== buildId || !current.equals(release.contents.get('index.html'))) {
    throw new Error('Active HTML differs from the staged release')
  }
  await verifyBackend(backendPublish, backendManifest, release.targetBackendRevision)
  const version = execFileSync(caddy, ['version'], { encoding: 'utf8' }).trim()
  if (!/^v2\.11\.2(?:\s|$)/.test(version)) throw new Error(`Expected Caddy 2.11.2, found ${version}`)
  const options = {
    stdio: 'inherit',
    env: { ...env, MW_TRIAL_ROOT: resolve(root).replaceAll('\\', '/'), MW_TRIAL_ORIGIN: origin, MW_TRIAL_BACKEND_PORT: backendPort },
  }
  const args = ['--config', config, '--adapter', 'caddyfile']
  execFileSync(caddy, ['validate', ...args], options)
  execFileSync(caddy, ['run', ...args], options)
}

const [command, ...args] = argv.slice(2)
try {
  if (command === 'activate' && args.length === 4) await activate(...args)
  else if (command === 'serve' && args.length === 6) await serve(...args)
  else throw new Error('Usage: trial.mjs activate <artifact> <trial-root> <backend-publish> <backend-manifest> | ' +
    'serve <caddy-executable> <trial-root> <origin> <backend-port> <backend-publish> <backend-manifest>')
} catch (error) {
  stderr.write(`${error.message}\n`)
  process.exitCode = 1
}
