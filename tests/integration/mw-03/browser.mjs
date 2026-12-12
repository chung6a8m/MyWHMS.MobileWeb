import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { release } from 'node:os'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { fileURLToPath, URL } from 'node:url'
import { chromium, expect, request } from '@playwright/test'

const input = createInterface({ input: process.stdin })
const [configuration] = await once(input, 'line')
const { passwords, accounts, sqlVersion, runtimeVersion, backendAssemblyPath, backendAssemblySha256 } = JSON.parse(configuration)
const root = 'https://127.0.0.1:8443'
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const manifestFile = readFileSync(process.env.MW01B_BACKEND_MANIFEST)
const manifest = JSON.parse(manifestFile)
assert.equal(manifest.head, 'a4e97dcfbf9cece6e669bac209683628fe7c45a2')
assert.equal(hash(readFileSync(backendAssemblyPath)), backendAssemblySha256)
assert.equal(backendAssemblySha256, manifest.files.find(file => file.path === 'MyWHMS.Web.dll').sha256.toLowerCase())
assert.equal(git('status', '--porcelain'), '', 'Use a committed client candidate')

const api = await request.newContext({ baseURL: root, ignoreHTTPSErrors: true })
const browser = await chromium.launch()
const context = await browser.newContext({ baseURL: root, viewport: { width: 390, height: 844 },
  hasTouch: true, ignoreHTTPSErrors: true })
const run = randomUUID().slice(0, 8)
const name = label => `MW03 ${label} ${run}`
const price = '9999999999999.999999'
const sales = '/Services/Sales/SalesOrder/'
const routeNew = '/m/sales/orders/new'
const detail = id => '/m/sales/orders/' + id
const stored = 'Đã giữ bản nhập trên thiết bị trong 24 giờ.'
const unknown = 'Chưa rõ kết quả lưu'
const evidence = {
  clientTestedSha: git('rev-parse', 'HEAD'), backendTestedSha: manifest.head,
  backendDllSha256: backendAssemblySha256, backendPublishManifestSha256: hash(manifestFile),
  clientLockSha256: hash(readFileSync(new URL('../../../package-lock.json', import.meta.url))),
  timestampUtc: new Date().toISOString(), os: process.platform + ' ' + release(), node: process.versions.node,
  runtimeVersion, sqlVersion, browser: 'Chromium ' + browser.version(), profile: root,
  caddy: execFileSync(process.env.MW01B_CADDY, ['version'], { encoding: 'utf8' }).trim(),
  fixture: 'MyWhmsMobileB_Trial, synthetic catalog/orders and two regular accounts with distinct trial warehouse grants',
  browserIgnoresLocalCertificateErrors: true, cases: [],
}

const writes = []
const pageErrors = []
context.on('request', req => {
  const action = /\/SalesOrder\/(Create|Update|Confirm|Cancel|Close)$/.exec(req.url())?.[1]
  if (action) writes.push(action)
})
context.on('page', page => page.on('pageerror', error => pageErrors.push(error.message)))
const token = async client => (await client.storageState()).cookies.find(cookie => cookie.name === 'CSRF-TOKEN')?.value
async function post(client, path, account, data) {
  return client.post(path, { data, headers: { 'X-CSRF-TOKEN': await token(client), 'X-MyWHMS-Account': String(account) } })
}
async function ok(response) {
  const payload = await response.json()
  assert.equal(response.status(), 200, payload.Error?.Code)
  assert.equal(payload.Error, undefined)
  return payload
}
async function login(client, index) {
  await ok(await client.get('/Account/SessionStatus?refreshToken=true'))
  await ok(await post(client, '/Account/Login', accounts[index], {
    Username: index === 0 ? 'admin' : 'mobile-test-' + index, Password: passwords[index],
  }))
  const response = await client.get('/Services/Mobile/V1/Bootstrap')
  assert.equal(response.headers()['cache-control'], 'no-store')
  const bootstrap = await ok(response)
  assert.equal(bootstrap.ApiContractVersion, 'mobile-v1')
  assert.equal(bootstrap.UserId, String(accounts[index]))
  return bootstrap
}

const admin = async (path, body) => ok(await post(api, '/Services/' + path, accounts[0], body))
const create = async (path, Entity) => (await admin(path + '/Create', { Entity })).EntityId
const user = async (action, body) => ok(await post(context.request, sales + action, accounts[1], body))
const save = page => page.getByRole('button', { name: 'Lưu nháp', exact: true })
const exact = (page, label) => page.getByText(label, { exact: true })

async function pick(page, button, option, queryLabel) {
  await page.getByRole('button', { name: button, exact: true }).click()
  if (queryLabel) await page.getByRole('searchbox', { name: queryLabel }).fill(run)
  await page.getByRole('dialog').getByRole('button', { name: option }).click()
}

function record(id, observed) {
  evidence.cases.push({ id, result: 'PASS', observed })
  process.stdout.write(`PASS ${id}\n`)
}

try {
  await login(api, 0)
  const grants = await admin('WarehouseSecurity/UserWarehouseGrant/List', {})
  if (!grants.Entities.some(row => row.UserId === accounts[0] && row.AllWarehouses)) {
    await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[0], AllWarehouses: true })
  }
  const warehouse = await create('MasterData/Warehouse', { Name: name('Warehouse A') })
  const otherWarehouse = await create('MasterData/Warehouse', { Name: name('Warehouse B') })
  const unit = await create('MasterData/UnitMeasure', { Name: name('Unit') })
  const group = await create('MasterData/ProductGroup', { Name: name('Group') })
  const product = await create('MasterData/Product', { Name: name('Product'), Physical: true,
    BaseUnitMeasureId: unit, ProductGroupId: group, UnitPriceText: price })
  const customer = await create('MasterData/Customer', {
    Name: name('Customer'), EmailAddress: run + '@example.test', Street: 'Trial street',
    City: 'City', State: 'Region', ZipCode: '10000', PhoneNumber: '5550100',
    CustomerGroupId: await create('MasterData/CustomerGroup', { Name: name('Customer group') }),
    CustomerCategoryId: await create('MasterData/CustomerCategory', { Name: name('Customer category') }),
  })
  const grant = await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[2], WarehouseId: otherWarehouse })
  const permissions = ['MasterData:Read', 'Warehouse:View', 'Warehouse:Create', 'Warehouse:Update']
  for (const userId of accounts.slice(1)) {
    await admin('Administration/UserPermission/Update', {
      UserID: userId, Permissions: permissions.map(PermissionKey => ({ PermissionKey, Granted: true })),
    })
  }
  await login(context.request, 1)
  let page = await context.newPage()
  await page.goto(routeNew)
  await pick(page, 'Chọn kho', name('Warehouse A'))
  await pick(page, 'Chọn khách hàng', name('Customer'), 'Tìm tên khách hàng')
  await pick(page, 'Thêm sản phẩm', new RegExp(name('Product')), 'Tìm tên sản phẩm')
  await page.getByRole('button', { name: 'Sửa ' + name('Product') }).click()
  await page.getByLabel('Số lượng').fill('0,125001')
  await page.getByRole('button', { name: 'Đóng bảng' }).click()
  await expect(exact(page, stored)).toBeVisible()
  await page.close()
  page = await context.newPage()
  await page.goto(routeNew)
  await expect(exact(page, '0,125001')).toBeVisible()
  await expect(exact(page, price)).toBeVisible()
  assert.deepEqual(writes, [])
  record('MW-RECOVER-01', { quantity: '0,125001', price, restoredAfterTabClose: true, salesWrites: 0 })

  await context.clearCookies()
  const scopeB = await login(context.request, 2)
  assert(!scopeB.Warehouses.some(item => item.Id === warehouse))
  await page.reload()
  await expect(save(page)).toBeEnabled()
  await expect(exact(page, name('Customer'))).toHaveCount(0)
  await context.clearCookies()
  await login(context.request, 1)
  await admin('WarehouseSecurity/UserWarehouseGrant/Delete', { EntityId: grant })
  const revoked = await ok(await context.request.get('/Services/Mobile/V1/Bootstrap'))
  assert(!revoked.Warehouses.some(item => item.Id === warehouse))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText(/kho/i)
  await expect(exact(page, name('Customer'))).toHaveCount(0)
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await page.reload()
  await expect(exact(page, '0,125001')).toBeVisible()
  assert.deepEqual(writes, [])
  record('MW-RECOVER-02', { accountSwitchIsolated: true, warehouseRevocationHidden: true, restoredAfterGrant: true })

  let acknowledge
  let failed
  const committed = new Promise((resolve, reject) => { acknowledge = resolve; failed = reject })
  await page.route('**' + sales + 'Create', async route => {
    try {
      const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 })
      acknowledge(await ok(response))
      await route.abort('connectionreset')
    } catch (error) { failed(error) }
  })
  await save(page).click()
  const ack = await committed
  assert(BigInt(ack.Id) > 9007199254740991n)
  await expect(exact(page, unknown)).toBeVisible()
  await page.reload()
  await expect(exact(page, unknown)).toBeVisible()
  await expect(save(page)).toBeDisabled()
  const result = await user('Retrieve', { Id: ack.Id })
  assert.equal(result.Entity.Revision, '1')
  assert.deepEqual(result.Lines.map(line => [line.LineId, line.Quantity, line.UnitPrice]), [['1', '0.125001', price]])
  assert.deepEqual(writes, ['Create'])
  record('MW-RECOVER-04-LOST', { orderId: ack.Id, revision: '1', salesWrites: 1, createReplayed: false })

  await page.goto(detail(ack.Id))
  await page.getByLabel('Ngày đơn').fill('2026-12-10')
  await expect(exact(page, stored)).toBeVisible()
  const line = { LineId: '1', ProductId: product, UnitMeasureId: unit, Quantity: '0.125001', UnitPrice: price }
  const otherUpdate = await user('Update', { Id: ack.Id, Revision: '1', WarehouseId: warehouse,
    CustomerId: customer, OrderDate: '2026-12-11', TaxId: null, Lines: [line] })
  await page.reload()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-10')
  await expect(save(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Xem bản hiện tại' }).click()
  await expect(page.getByRole('dialog').getByText('Phiên bản ' + otherUpdate.Revision)).toBeVisible()
  await page.getByRole('button', { name: 'Bỏ thay đổi và dùng bản hiện tại' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Bỏ bản nhập' }).click()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-11')
  await expect(save(page)).toBeEnabled()
  assert.deepEqual(writes, ['Create'])
  record('MW-RECOVER-03', { originalRevision: '1', comparedRevision: otherUpdate.Revision, browserUpdates: 0 })

  await page.getByLabel('Ngày đơn').fill('2026-12-12')
  await expect(exact(page, stored)).toBeVisible()
  await save(page).click()
  await expect(exact(page, 'Đã lưu đơn nháp')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-12')
  await expect(exact(page, stored)).toHaveCount(0)
  const saved = await user('Retrieve', { Id: ack.Id })
  assert.equal(saved.Entity.Revision, '3')
  assert.deepEqual(writes, ['Create', 'Update'])
  record('MW-RECOVER-04-ACK', { orderId: ack.Id, revision: '3', localSnapshotAfterReload: false, browserUpdates: 1 })

  await page.getByLabel('Ngày đơn').fill('2026-12-13')
  await expect(exact(page, stored)).toBeVisible()
  await page.evaluate(() => {
    const put = globalThis.IDBObjectStore.prototype.put
    globalThis.IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'drafts' && !value.snapshot && !value.unconfirmed) throw new globalThis.DOMException('fixture', 'QuotaExceededError')
      return put.call(this, value, key)
    }
  })
  await save(page).click()
  const cleanupWarning = exact(page, 'Máy chủ đã lưu đơn nháp. Chưa thể dọn bản nhập trên thiết bị.')
  await expect(cleanupWarning).toBeVisible()
  await page.reload()
  await expect(cleanupWarning).toBeVisible()
  await expect(exact(page, unknown)).toHaveCount(0)
  await page.getByRole('button', { name: 'Thử hoàn tất trên thiết bị' }).click()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-13')
  await expect(save(page)).toBeEnabled()
  await expect(exact(page, stored)).toHaveCount(0)
  const repaired = await user('Retrieve', { Id: ack.Id })
  assert.equal(repaired.Entity.Revision, '4')
  assert.deepEqual(writes, ['Create', 'Update', 'Update'])
  record('F07-01', { revision: '4', realAck: true, localCleanupErrorInjected: true, sameTabReloadRecoveredReceipt: true,
    localCleanupRetried: true, replayedUpdates: 0 })

  await page.getByLabel('Ngày đơn').fill('2026-12-14')
  await expect(exact(page, stored)).toBeVisible()
  await page.evaluate(() => {
    const put = globalThis.IDBObjectStore.prototype.put
    globalThis.IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'drafts' && value.snapshot?.form.orderDate === '2026-12-15') {
        globalThis.IDBObjectStore.prototype.put = put
        throw new globalThis.DOMException('fixture', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await page.getByLabel('Ngày đơn').fill('2026-12-15')
  await expect(page.getByRole('alert')).toContainText('Không thể kiểm tra hoặc giữ bản nhập')
  const bootstrap = page.waitForResponse('**/Services/Mobile/V1/Bootstrap')
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('online')))
  await bootstrap
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-15')
  await expect(save(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Thử giữ bản nhập trên thiết bị' }).click()
  await expect(exact(page, stored)).toBeVisible()
  assert.deepEqual(writes, ['Create', 'Update', 'Update'])
  record('F07-02', { storageWriteErrorInjected: true, newerInput: '2026-12-15', survivedServerSessionRefresh: true,
    persistedOnLocalRetry: true, replayedUpdates: 0 })

  await page.getByRole('link', { name: 'Về danh sách đơn' }).click()
  const retrieve = '**' + sales + 'Retrieve'
  await page.route(retrieve, route => route.fulfill({ status: 503, json: {} }))
  const orderNumber = repaired.Entity.Number
  await page.getByRole('link', { name: new RegExp(orderNumber) }).click()
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true })
  await expect(retry).toBeVisible()
  await expect(page.getByLabel('Ngày đơn')).toHaveCount(0)
  await expect(exact(page, stored)).toHaveCount(0)
  await page.unroute(retrieve)
  await retry.click()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-15')
  await expect(exact(page, stored)).toBeVisible()
  assert.deepEqual(writes, ['Create', 'Update', 'Update'])
  record('F07-03', { cachedOrderReopened: true, retrieve503Injected: true, restoreBlocked: true,
    restoredAfterRealRetrieve: true, replayedUpdates: 0 })

  const sending = await context.newPage()
  await sending.goto(detail(ack.Id))
  await expect(sending.getByLabel('Ngày đơn')).toHaveValue('2026-12-15')
  await page.evaluate(() => {
    const put = globalThis.IDBObjectStore.prototype.put
    globalThis.IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'drafts' && value.snapshot?.form.orderDate === '2026-12-16') {
        throw new globalThis.DOMException('fixture', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await page.getByLabel('Ngày đơn').fill('2026-12-16')
  await expect(page.getByRole('alert')).toContainText('Không thể kiểm tra hoặc giữ bản nhập')
  await sending.evaluate(() => {
    const put = globalThis.IDBObjectStore.prototype.put
    globalThis.IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'drafts' && !value.snapshot && !value.unconfirmed) {
        throw new globalThis.DOMException('fixture', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await save(sending).click()
  await expect(exact(sending, 'Máy chủ đã lưu đơn nháp. Chưa thể dọn bản nhập trên thiết bị.')).toBeVisible()

  const refreshed = page.waitForResponse('**/Services/Mobile/V1/Bootstrap')
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('online')))
  await refreshed
  await expect(cleanupWarning).toBeVisible()
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-16')
  await expect(save(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Thử hoàn tất trên thiết bị' }).click()
  await expect(cleanupWarning).toHaveCount(0)
  await expect(page.getByLabel('Ngày đơn')).toHaveValue('2026-12-16')
  await expect(save(page)).toBeDisabled()
  await sending.reload()
  await expect(sending.getByLabel('Ngày đơn')).toHaveValue('2026-12-15')
  await expect(save(sending)).toBeEnabled()
  assert.equal((await user('Retrieve', { Id: ack.Id })).Entity.Revision, '5')
  assert.deepEqual(writes, ['Create', 'Update', 'Update', 'Update'])
  assert.deepEqual(pageErrors, [])
  record('F07-04', { revision: '5', serverDate: '2026-12-15', retainedTabDate: '2026-12-16', twoTabs: true,
    realAck: true, localWriteAndCleanupErrorsInjected: true, saveStillLockedInRetainedTab: true, replayedUpdates: 0 })
  writeFileSync(process.env.MW01B_RESULT, JSON.stringify(evidence, null, 2) + '\n')
} finally {
  input.close()
  await browser.close()
  await api.dispose()
}
