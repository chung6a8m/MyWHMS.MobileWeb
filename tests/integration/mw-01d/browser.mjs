import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { cp, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { release } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath, URL } from 'node:url'
import { promisify } from 'node:util'
import { chromium, expect, request } from '@playwright/test'

const exec = promisify(execFile)
const input = createInterface({ input: process.stdin })
const { passwords, accounts, sqlVersion, runtimeVersion, hostPid, backendAssemblyPath, backendAssemblySha256 } =
  JSON.parse((await once(input, 'line'))[0])
const env = process.env
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const root = resolve(env.MW01D_TRIAL_ROOT)
const reviewSmoke = env.MW01D_REVIEW_SMOKE === '1'
const backendPublish = resolve(env.MW01D_BACKEND_PUBLISH)
const selectedAssembly = join(backendPublish, 'MyWHMS.Web.dll')
const npmCli = resolve(env.MW01D_NPM_CLI)
const npmVersion = execFileSync(process.execPath, [npmCli, '--version'], { encoding: 'utf8' }).trim()
assert.equal(npmVersion, '11.21.3')
const https = 'https://127.0.0.1:18443'
const http = 'http://127.0.0.1:18080'
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const backendManifest = await readFile(env.MW01B_BACKEND_MANIFEST)
const backend = JSON.parse(backendManifest)
const dll = backend.files.find(file => file.path === 'MyWHMS.Web.dll').sha256.toLowerCase()
assert.equal(backend.head, 'a4e97dcfbf9cece6e669bac209683628fe7c45a2')
assert(isAbsolute(backendAssemblyPath), 'The managed host must report the loaded assembly location')
assert.equal(backendAssemblySha256, dll, 'Loaded assembly hash differs from the qualified publish')
assert.equal(sha256(await readFile(selectedAssembly)), dll, 'Selected backend assembly hash differs from the qualified publish')
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
assert.equal(git('status', '--porcelain'), '', 'Run from a clean client checkout')

async function artifact(directory) {
  const bytes = await readFile(join(directory, 'manifest.json'))
  const manifest = JSON.parse(bytes)
  assert.equal(manifest.dirty, false)
  assert.equal(manifest.targetBackendRevision, backend.head)
  return { directory, ...manifest, manifestSha256: sha256(bytes) }
}

const previous = await artifact(env.MW01D_RELEASE_A)
const candidate = await artifact(env.MW01D_RELEASE_B)
assert.equal(candidate.clientRevision, git('rev-parse', 'HEAD'))
assert.notEqual(previous.buildId, candidate.buildId)
const oldChunk = Object.keys(previous.files).find(path => /^assets\/sales-order-new-/.test(path))
const newChunk = Object.keys(candidate.files).find(path => /^assets\/sales-order-new-/.test(path))
assert(oldChunk && !(oldChunk in candidate.files), 'Use two releases with different lazy new-order chunks')

const browser = await chromium.launch()
const viewport = { width: 390, height: 844 }
const context = await browser.newContext({ baseURL: https, ignoreHTTPSErrors: true, viewport, hasTouch: true })
const adminClient = await request.newContext({ baseURL: https, ignoreHTTPSErrors: true })
const caddyVersion = execFileSync(env.MW01B_CADDY, ['version'], { encoding: 'utf8' }).trim()
assert.match(caddyVersion, /^v2\.11\.2\b/)
const builds = [previous, candidate].map(({ clientRevision, buildId, manifestSha256, files }) => ({
  clientRevision, buildId, manifestSha256, indexSha256: files['index.html'],
}))
const result = {
  timestampUtc: new Date().toISOString(), clientTestedSha: candidate.clientRevision,
  selection: reviewSmoke ? 'F05-01/F05-02 launcher, release and restart smoke' : 'full MW-01D',
  backendRevision: backend.head, backendDllSha256: dll,
  initialLoadedAssembly: {
    pathRelativeToCheckout: relative(repo, backendAssemblyPath).replaceAll('\\', '/'),
    sha256: backendAssemblySha256, pid: hostPid,
  },
  backendManifestSha256: sha256(backendManifest), clientLockSha256: candidate.lockSha256,
  node: candidate.node, npm: candidate.npm, vite: candidate.vite, os: process.platform + ' ' + release(),
  runtimeVersion, sqlVersion, caddy: caddyVersion, browser: `Chromium ${browser.version()}`, viewport,
  origins: [http, https], browserIgnoresLocalCertificateErrors: true,
  fixture: 'MyWhmsMobileB_Trial on MSSQLLocalDB; synthetic customer/product and scoped regular account',
  builds, cases: [],
}

function record(id, expected, observed) {
  result.cases.push({ id, result: 'PASS', expected, observed })
  process.stdout.write(`PASS ${id}\n`)
}

const children = new Map()
function start(executable, args, options = {}, tree = false) {
  const child = spawn(executable, args, { stdio: 'ignore', windowsHide: true, ...options })
  child.on('error', error => process.stderr.write(`${error.message}\n`))
  children.set(child, tree)
  child.once('exit', () => children.delete(child))
  return child
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return
  const exited = once(child, 'exit')
  if (children.get(child)) {
    await exec('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'])
  } else child.kill()
  await exited
}

async function waitForStatus(client, url, status, child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    assert.equal(child.exitCode, null, `Process exited while waiting for ${url}`)
    const response = await client.get(url, { failOnStatusCode: false, timeout: 1500 }).catch(() => null)
    if (response?.status() === status) return response
    await setTimeout(250)
  }
  throw new Error(`Timed out waiting for HTTP ${status} from ${url}`)
}

function serveArgs(origin, backendPort = 5181, publish = backendPublish) {
  return [npmCli, 'run', 'trial', '--', 'serve', env.MW01B_CADDY, root, origin,
    String(backendPort), publish, env.MW01B_BACKEND_MANIFEST]
}

const serve = (origin, backendPort) => start(process.execPath, serveArgs(origin, backendPort), { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] }, true)
const activate = (directory, provenance = env.MW01B_BACKEND_MANIFEST, publish = backendPublish) => exec(process.execPath,
  [join(repo, 'scripts/trial.mjs'), 'activate', directory, root, publish, provenance], { cwd: repo })

async function assertBackendListener(pid) {
  const { stdout } = await exec('netstat.exe', ['-ano', '-p', 'tcp'])
  const listener = /^\s*TCP\s+127\.0\.0\.1:5181\s+0\.0\.0\.0:0\s+LISTENING\s+(\d+)\s*$/m.exec(stdout)
  assert.equal(Number(listener?.[1]), pid, 'The verified backend process must own port 5181')
}
const bootstrap = '/Services/Mobile/V1/Bootstrap'
const draft = '/m/sales/orders/new'
const detail = id => `/m/sales/orders/${id}`
const sales = '/Services/Sales/SalesOrder/'
const run = randomUUID().slice(0, 8)
const name = label => `MW01D ${label} ${run}`
const price = '9999999999999.999999'

async function json(response, status = 200, code) {
  assert.equal(response.status(), status, new URL(response.url()).pathname)
  assert.match(response.headers()['content-type'], /^application\/json/)
  const value = await response.json()
  assert.equal(value.Error?.Code, code)
  return value
}

const cookies = async client => (await client.storageState()).cookies
const cookie = async (client, name) => (await cookies(client)).find(entry => entry.name === name)
async function post(client, path, data, account) {
  return client.post(path, { data, headers: {
    'X-CSRF-TOKEN': (await cookie(client, 'CSRF-TOKEN')).value,
    'X-MyWHMS-Account': String(account),
  } })
}

async function nativeLogin(page, path) {
  await page.goto(path)
  await page.waitForURL('**/Account/Login?**')
  assert.equal(new URL(page.url()).searchParams.get('returnUrl'), path)
  await page.locator('input[name="Username"]').fill('mobile-test-1')
  await page.locator('input[name="Password"]').fill(passwords[1])
  await page.locator('#LoginPanel button[type="submit"]').click()
  await page.waitForURL('**' + path)
}

async function pick(page, button, option, search) {
  await page.getByRole('button', { name: button, exact: true }).click()
  const dialog = page.getByRole('dialog')
  if (search) await dialog.getByRole('searchbox', { name: search }).fill(run)
  await dialog.getByRole('button', { name: option }).click()
}

const save = page => page.getByRole('button', { name: 'Lưu nháp', exact: true })
const marker = page => page.locator('meta[name="mywhms-build"]')
const notice = page => page.getByText('Đã đổi phiên bản MyWHMS Mobile.', { exact: false })
const checkBuild = async (client, build) => {
  const response = await client.get('/m/index.html')
  assert.equal(response.status(), 200)
  assert.equal(sha256(await response.body()), build.files['index.html'])
  assert.equal(response.headers()['cache-control'], 'no-store')
}

try {
  await assertBackendListener(hostPid)
  await activate(previous.directory)
  const wrongPublish = join(root, 'mismatched-backend')
  await mkdir(wrongPublish)
  await writeFile(join(wrongPublish, 'MyWHMS.Web.dll'), 'different bytes from a different publish')
  await assert.rejects(exec(process.execPath, serveArgs(https, 5181, wrongPublish), { cwd: repo }), /Backend publish checksum differs: MyWHMS.Web.dll/)
  await assert.rejects(adminClient.get('/m/index.html', { timeout: 1500 }), /ECONNREFUSED/)
  record('MW01D-REJECT-SERVE', 'Public serve rejects a mismatched backend folder before binding the trial origin', { listenerStarted: false })

  let secureCaddy = serve(https)
  const plainCaddy = serve(http)
  for (const [origin, child] of [[http, plainCaddy], [https, secureCaddy]]) {
    const client = await request.newContext({ baseURL: origin, ignoreHTTPSErrors: true })
    try {
      await waitForStatus(client, '/m/index.html', 200, child)
      const redirects = []
      for (const query of ['', '?return=%2Fm%2F&lang=vi&lang=en']) {
        const response = await client.get('/m' + query, { maxRedirects: 0 })
        assert.equal(response.status(), 308)
        assert.equal(response.headers().location, '/m/' + query)
        redirects.push(response.headers().location)
      }
      const navigation = { headers: { Accept: 'text/html,application/xhtml+xml' } }
      assert.equal(sha256(await (await client.get(draft, navigation)).body()), previous.files['index.html'])
      assert.equal((await client.head(draft, navigation)).status(), 200)
      assert.equal((await client.get(draft)).status(), 404)
      assert.equal((await client.post(draft, navigation)).status(), 404)
      for (const missing of ['/m/assets', '/m/assets/absent-Abc12345.js', '/m/nested/missing.woff2', '/m/manifest.json']) {
        const response = await client.get(missing, navigation)
        assert.equal(response.status(), 404, missing)
        assert.doesNotMatch(response.headers()['cache-control'] ?? '', /immutable/)
      }
      for (const ext of ['js', 'css']) {
        const path = Object.keys(previous.files).find(file => file.endsWith('.' + ext))
        const response = await client.get('/m/' + path)
        assert.equal(response.status(), 200)
        assert.match(response.headers()['content-type'], ext === 'js' ? /javascript/ : /text\/css/)
        assert.match(response.headers()['cache-control'], /immutable/)
        assert.equal(sha256(await response.body()), previous.files[path])
      }
      assert.equal((await client.get('/Services/Mobile/V2/Bootstrap', navigation)).status(), 404)
      await json(await client.get(bootstrap, navigation), 401, 'NotLoggedIn')
      const mvc = await client.get('/esm/Modules/Membership/Account/Login/LoginPage.js')
      assert.match(mvc.headers()['content-type'], /javascript/)
      assert.equal(mvc.status(), 200)
      await client.get('/Account/SessionStatus?refreshToken=true')
      assert.equal((await cookie(client, 'CSRF-TOKEN')).secure, origin === https)
      record(origin === http ? 'MW01D-ROUTING-HTTP' : 'MW01D-ROUTING-HTTPS',
        'Static navigation, missing files, exact JS/CSS, uncached API errors and native login module',
        { origin, redirects, navigation: [200, 200, 404, 404], missingAssets: 404, missingApi: 404,
          bootstrap: 401, mvcModule: 200, secureCsrf: origin === https })
    } finally { await client.dispose() }
  }

  if (!reviewSmoke) {
    const forbiddenServer = createServer((_request, reply) => {
      reply.writeHead(403, { 'Content-Type': 'application/json', 'X-MyWHMS-Session-Error': 'AccessRevoked' })
      reply.end('{"Error":{"Code":"AccessRevoked"}}')
    })
    try {
      forbiddenServer.listen(0, '127.0.0.1')
      await once(forbiddenServer, 'listening')
      const origin = 'http://127.0.0.1:18081'
      const proxy = serve(origin, forbiddenServer.address().port)
      await waitForStatus(adminClient, origin + '/m/index.html', 200, proxy)
      const denied = await adminClient.get(origin + bootstrap, { headers: { Accept: 'text/html' } })
      await json(denied, 403, 'AccessRevoked')
      assert.equal(denied.headers()['x-mywhms-session-error'], 'AccessRevoked')
      await stop(proxy)
      record('MW01D-PROXY-403', 'Preserve a JSON 403 and session header through Caddy', { status: 403, upstream: 'HTTP fixture' })
    } finally { forbiddenServer.close() }
  }

  await adminClient.get('/Account/SessionStatus?refreshToken=true')
  await json(await post(adminClient, '/Account/Login', { Username: 'admin', Password: passwords[0] }, accounts[0]))
  await json(await adminClient.get(bootstrap))
  const admin = async (path, data) => json(await post(adminClient, '/Services/' + path, data, accounts[0]))
  const create = async (path, Entity) => (await admin(path + '/Create', { Entity })).EntityId
  const grants = await admin('WarehouseSecurity/UserWarehouseGrant/List', {})
  if (!grants.Entities.some(row => row.UserId === accounts[0] && row.AllWarehouses)) {
    await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[0], AllWarehouses: true })
  }
  const warehouse = await create('MasterData/Warehouse', { Name: name('Warehouse') })
  const unit = await create('MasterData/UnitMeasure', { Name: name('Unit') })
  const product = await create('MasterData/Product', {
    Name: name('Paper'), Physical: true, BaseUnitMeasureId: unit, UnitPriceText: price,
    ProductGroupId: await create('MasterData/ProductGroup', { Name: name('Group') }),
  })
  const customer = await create('MasterData/Customer', {
    Name: name('Customer'), EmailAddress: run + '@example.test', Street: 'Trial street', City: 'City',
    State: 'Region', ZipCode: '10000', PhoneNumber: '5550100',
    CustomerGroupId: await create('MasterData/CustomerGroup', { Name: name('Customer group') }),
    CustomerCategoryId: await create('MasterData/CustomerCategory', { Name: name('Customer category') }),
  })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await admin('Administration/UserPermission/Update', { UserID: accounts[1], Permissions:
    ['MasterData:Read', 'Warehouse:View', 'Warehouse:Create', 'Warehouse:Update']
      .map(PermissionKey => ({ PermissionKey, Granted: true })),
  })

  const page = await context.newPage()
  const writes = []
  page.on('request', request => { if (/\/SalesOrder\/(Create|Update)$/.test(request.url())) writes.push(request) })
  await nativeLogin(page, draft)
  assert.equal((await cookie(context.request, '.AspNetAuth')).secure, true)
  const mismatch = await context.request.get(bootstrap, { headers: { 'X-MyWHMS-Account': String(accounts[2]) } })
  await json(mismatch, 409, 'AccountChanged')
  assert.equal(mismatch.headers()['x-mywhms-session-error'], 'AccountChanged')
  const session = await json(await context.request.get(bootstrap))
  assert.equal((await cookie(context.request, 'CSRF-TOKEN')).secure, true)
  assert.equal(session.ApiContractVersion, 'mobile-v1')
  assert.equal(session.UserId, String(accounts[1]))
  record('MW01D-SESSION', 'Real native login returns to the static deep link, secure cookies and bound bootstrap',
    { nativeReturn: draft, secureAuth: true, secureCsrf: true, version: session.ApiContractVersion, wrongAccountStatus: 409 })

  await pick(page, 'Chọn kho', name('Warehouse'))
  await pick(page, 'Chọn khách hàng', name('Customer'), 'Tìm tên khách hàng')
  const add = () => pick(page, 'Thêm sản phẩm', new RegExp(name('Paper')), 'Tìm tên sản phẩm')
  await add()
  await add()
  const quantity = async (value, index = 0) => {
    await page.getByRole('button', { name: 'Sửa ' + name('Paper') }).nth(index).click()
    await page.getByLabel('Số lượng').fill(value)
    await page.getByRole('button', { name: 'Đóng bảng' }).click()
  }
  await quantity('0,125')
  const created = page.waitForResponse(response => response.url().endsWith(sales + 'Create'))
  await save(page).click()
  const createAck = await json(await created)
  assert.equal(createAck.Revision, '1')
  assert(BigInt(createAck.Id) > BigInt(Number.MAX_SAFE_INTEGER))
  await page.waitForURL('**' + detail(createAck.Id))
  await expect(save(page)).toBeEnabled()
  await quantity('2,125001')
  const updated = page.waitForResponse(response => response.url().endsWith(sales + 'Update'))
  await save(page).click()
  const updateAck = await json(await updated)
  assert.deepEqual(updateAck, { Id: createAck.Id, Revision: '2', State: 1 })
  await expect(save(page)).toBeEnabled()
  await expect(page.getByText('2.125001', { exact: true })).toBeVisible()
  const retrieve = client => post(client, sales + 'Retrieve', { Id: createAck.Id }, accounts[1]).then(response => json(response))
  const saved = await retrieve(context.request)
  assert.deepEqual(saved.Lines.map(line => [line.LineId, line.Quantity, line.UnitPrice]),
    [['1', '2.125001', price], ['2', '1.000000', price]])
  assert.equal(saved.Entity.WarehouseId, warehouse)
  assert.equal(saved.Entity.CustomerId, customer)
  assert(saved.Lines.every(line => line.ProductId === product && line.UnitMeasureId === unit))
  assert.equal(writes.length, 2)
  assert.equal(writes[1].postDataJSON().Revision, '1')
  assert.equal(writes[1].headers()['x-mywhms-account'], String(accounts[1]))
  record('MW01D-WRITE', 'Static client creates two precise lines, updates with revision, then reads the saved draft',
    { ...updateAck, lines: saved.Lines.map(({ LineId, Quantity, UnitPrice }) => ({ LineId, Quantity, UnitPrice })), writes: writes.length })

  const old = await context.newPage()
  let oldChunkRequests = 0
  old.on('request', request => { if (request.url().endsWith(oldChunk)) oldChunkRequests += 1 })
  await old.goto('/m/sales/orders')
  await expect(old.getByRole('link', { name: /Tạo đơn nháp/ })).toBeVisible()
  assert.equal(oldChunkRequests, 0)
  await quantity('3,250001')
  await checkBuild(context.request, previous)
  let navigations = 0
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations += 1 })

  const rejected = join(root, 'wrong-backend.json')
  const wrongRevision = '0'.repeat(40)
  await writeFile(rejected, JSON.stringify({ ...backend, head: wrongRevision, buildContext: {
    ...backend.buildContext, inputs: { ...backend.buildContext.inputs, sourceSha: wrongRevision },
  } }))
  await assert.rejects(activate(candidate.directory, rejected), /incompatible/)
  await checkBuild(context.request, previous)
  const incomplete = join(root, 'incomplete-provenance.json')
  await writeFile(incomplete, JSON.stringify({ ...backend, files: backend.files.filter(file => file.path !== 'MyWHMS.Web.dll') }))
  await assert.rejects(activate(candidate.directory, incomplete), /Backend publish inventory is missing/)
  await checkBuild(context.request, previous)
  await assert.rejects(activate(candidate.directory, env.MW01B_BACKEND_MANIFEST, wrongPublish), /Backend publish checksum differs: MyWHMS.Web.dll/)
  await checkBuild(context.request, previous)
  const corrupted = join(root, 'corrupted-artifact')
  await cp(candidate.directory, corrupted, { recursive: true })
  await writeFile(join(corrupted, 'index.html'), 'bad artifact')
  await assert.rejects(activate(corrupted), /checksum differs/)
  await checkBuild(context.request, previous)
  const collision = join(root, 'shared', Object.keys(candidate.files).find(path => /^assets\/sales-order-new-/.test(path)))
  await writeFile(collision, 'foreign bytes', { flag: 'wx' })
  try {
    await assert.rejects(activate(candidate.directory), /collision/)
    assert.equal(await readFile(collision, 'utf8'), 'foreign bytes')
    await checkBuild(context.request, previous)
  } finally { await unlink(collision) }
  record('MW01D-REJECT-ARTIFACT', 'Every rejected activation leaves the old HTML active', { rejected: [
    'incompatible revision', 'missing assembly inventory entry', 'different selected DLL', 'bad frontend checksum', 'immutable asset collision',
  ] })

  await activate(candidate.directory)
  await checkBuild(context.request, candidate)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  await expect(notice(page)).toBeVisible()
  await expect(page.getByText('3,250001', { exact: true })).toBeVisible()
  const oldLoaded = old.waitForResponse(response => response.url().endsWith(oldChunk))
  await old.getByRole('link', { name: /Tạo đơn nháp/ }).click()
  assert.equal((await oldLoaded).status(), 200)
  await expect(old.getByRole('button', { name: 'Chọn kho' })).toBeVisible()
  assert.equal(oldChunkRequests, 1)
  await expect(marker(old)).toHaveAttribute('content', previous.buildId)
  const fresh = await context.newPage()
  await fresh.goto(detail(createAck.Id))
  await expect(marker(fresh)).toHaveAttribute('content', candidate.buildId)
  await expect(fresh.getByText('2.125001', { exact: true })).toBeVisible()
  await activate(join(root, 'releases', previous.buildId))
  await checkBuild(context.request, previous)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  await expect(notice(page)).toHaveCount(0)
  await expect(page.getByText('3,250001', { exact: true })).toBeVisible()
  assert.equal(navigations, 0)
  assert.equal(writes.length, 2)
  await fresh.reload()
  await expect(marker(fresh)).toHaveAttribute('content', previous.buildId)
  await expect(fresh.getByText('2.125001', { exact: true })).toBeVisible()
  record('MW01D-RELEASE-ROLLBACK', 'Old lazy chunk loads after switch, release notice preserves dirty editor, deep link survives rollback',
    { oldChunk, oldChunkRequests, automaticNavigations: navigations, writesWhileSwitching: writes.length - 2, rollback: previous.buildId })

  await activate(join(root, 'releases', candidate.buildId))
  if (!reviewSmoke) {
    const incompatible = await context.newPage()
    let writesOnMismatch = 0
    incompatible.on('request', req => { if (/\/SalesOrder\/(Create|Update)$/.test(req.url())) writesOnMismatch += 1 })
    await incompatible.route('**' + bootstrap, async route => {
      const response = await route.fetch()
      await route.fulfill({ response, json: { ...(await response.json()), ApiContractVersion: 'future' } })
    })
    await incompatible.goto(draft)
    await expect(incompatible.getByRole('heading', { name: 'Phiên bản API chưa tương thích' })).toBeVisible()
    await expect(save(incompatible)).toHaveCount(0)
    assert.equal(writesOnMismatch, 0)
    await incompatible.close()
    record('MW01D-CONTRACT-MISMATCH', 'An incompatible Bootstrap locks the static editor',
      { input: 'Playwright response fixture over real Bootstrap', writes: writesOnMismatch })
  }

  const stopped = once(input, 'line')
  process.stdout.write('stop-host\n')
  assert.equal((await stopped)[0], 'host-stopped')
  const unavailable = await adminClient.get(bootstrap)
  assert.equal(unavailable.status(), 502)
  assert.doesNotMatch(await unavailable.text(), /mywhms-build/)
  await checkBuild(context.request, candidate)
  const initialServePid = secureCaddy.pid
  await stop(secureCaddy)
  await stop(plainCaddy)
  await assert.rejects(adminClient.get('/m/index.html', { timeout: 1500 }), /ECONNREFUSED/)
  const restartedDllSha256 = sha256(await readFile(selectedAssembly))
  assert.equal(restartedDllSha256, dll)
  const restarted = start('dotnet', [selectedAssembly, '--urls', 'http://127.0.0.1:5181',
    '--environment', 'Production', '--Data:Default:ConnectionString', env.MW01B_SQL,
    '--Data:Default:ProviderName', 'Microsoft.Data.SqlClient', '--DataProtection:FolderPath', env.MW01B_KEYS,
    '--BackgroundJobs:Enabled', 'false', '--Logging:LogLevel:Default', 'Warning',
    '--UseForwardedHeaders', 'True', '--AccountRateLimit:PermitLimit', '64'], { cwd: backendPublish })
  assert.notEqual(restarted.pid, hostPid)
  secureCaddy = serve(https)
  assert.notEqual(secureCaddy.pid, initialServePid)
  const reopened = await browser.newContext({ baseURL: https, ignoreHTTPSErrors: true, viewport, hasTouch: true })
  await waitForStatus(reopened.request, bootstrap, 401, restarted)
  await assertBackendListener(restarted.pid)
  const reopenPage = await reopened.newPage()
  await nativeLogin(reopenPage, detail(createAck.Id))
  await expect(marker(reopenPage)).toHaveAttribute('content', candidate.buildId)
  await expect(reopenPage.getByText('2.125001', { exact: true })).toBeVisible()
  await expect(reopenPage.getByText('3,250001', { exact: true })).toHaveCount(0)
  assert.deepEqual(await retrieve(reopened.request), saved)
  record('MW-PERSIST-01', 'Stop and reopen the public serve command and the verified published backend, log in and Retrieve without reseeding',
    { initialBackendPid: hostPid, reopenedBackendPid: restarted.pid, backendDownStatus: 502,
      initialServePid, reopenedServePid: secureCaddy.pid, serveCommand: 'npm run trial -- serve',
      reopenedAssembly: { pathRelativeToCheckout: relative(repo, selectedAssembly).replaceAll('\\', '/'), sha256: restartedDllSha256, listenerPid: restarted.pid },
      exactRetrieve: true, id: updateAck.Id, revision: updateAck.Revision, unsavedValueInNewTab: false })

  if (!reviewSmoke) {
    await reopenPage.getByRole('button', { name: 'Sửa ' + name('Paper') }).first().click()
    await reopenPage.getByLabel('Số lượng').fill('4,000001')
    await reopenPage.getByRole('button', { name: 'Đóng bảng' }).click()
    const savedAgain = reopenPage.waitForResponse(response => response.url().endsWith(sales + 'Update'))
    await save(reopenPage).click()
    const candidateAck = await json(await savedAgain)
    assert.deepEqual(candidateAck, { ...updateAck, Revision: '3' })
    await expect(reopenPage.getByText('4.000001', { exact: true })).toBeVisible()
    assert.equal((await retrieve(reopened.request)).Lines[0].Quantity, '4.000001')
    record('MW01D-CANDIDATE-WRITE', 'The new release can update the persisted draft through the reopened backend',
      { ...candidateAck, quantity: '4.000001' })

    const mobileWidths = []
    for (const width of [360, 390]) {
      await reopenPage.setViewportSize({ width, height: 800 })
      const addProduct = reopenPage.getByRole('button', { name: 'Thêm sản phẩm', exact: true })
      await addProduct.focus()
      await reopenPage.keyboard.press('Enter')
      await expect(reopenPage.getByRole('searchbox')).toBeFocused()
      assert(await reopenPage.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth))
      await reopenPage.goBack()
      await expect(reopenPage.getByRole('dialog')).toHaveCount(0)
      await expect(addProduct).toBeFocused()
      assert(await reopenPage.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth))
      mobileWidths.push(width)
    }
    record('MW01D-CHROMIUM-VIEWPORTS', 'Open picker with keyboard, use Back and restore focus without horizontal overflow', { mobileWidths })

    const unavailableChunk = await reopened.newPage()
    await unavailableChunk.route('**/' + newChunk, route => route.fulfill({ status: 404 }))
    await unavailableChunk.goto('/m/sales/orders')
    await expect(unavailableChunk.getByRole('link', { name: /Tạo đơn nháp/ })).toBeVisible()
    let documentRequests = 0
    unavailableChunk.on('request', req => { if (req.isNavigationRequest()) documentRequests += 1 })
    await unavailableChunk.getByRole('link', { name: /Tạo đơn nháp/ }).click()
    await expect(unavailableChunk.getByRole('heading', { name: 'Không tải được dữ liệu' })).toBeVisible()
    assert.equal(documentRequests, 0)
    record('MW01D-MISSING-CHUNK', 'A missing lazy chunk shows an error without automatic document reload', { documentRequests })
  }
} finally {
  await writeFile(env.MW01B_RESULT, JSON.stringify(result, null, 2) + '\n')
  input.close()
  await browser.close()
  await adminClient.dispose()
  await Promise.all([...children.keys()].map(stop))
}
