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
const other = await request.newContext({ baseURL: root, ignoreHTTPSErrors: true })
const browser = await chromium.launch()
const context = await browser.newContext({ baseURL: root, viewport: { width: 390, height: 844 },
  hasTouch: true, ignoreHTTPSErrors: true })
const page = await context.newPage()
page.setDefaultTimeout(10_000)
const sales = 'Sales/SalesOrder/'
const run = randomUUID().slice(0, 8)
const name = label => `MW02 ${label} ${run}`
const date = '2026-12-12'
const evidence = {
  clientTestedSha: git('rev-parse', 'HEAD'), backendTestedSha: manifest.head,
  backendDllSha256: backendAssemblySha256, backendPublishManifestSha256: hash(manifestFile),
  clientLockSha256: hash(readFileSync(new URL('../../../package-lock.json', import.meta.url))),
  timestampUtc: new Date().toISOString(), os: process.platform + ' ' + release(), node: process.versions.node,
  runtimeVersion, sqlVersion, browser: 'Chromium ' + browser.version(), profile: root,
  caddy: execFileSync(process.env.MW01B_CADDY, ['version'], { encoding: 'utf8' }).trim(),
  fixture: 'MyWhmsMobileB_Trial, synthetic orders and distinct warehouse grants for two regular accounts',
  browserIgnoresLocalCertificateErrors: true, cases: [],
}
function record(id, observed) {
  evidence.cases.push({ id, result: 'PASS', observed })
  process.stdout.write(`PASS ${id}\n`)
}
const pageErrors = []
const commands = []
page.on('pageerror', error => pageErrors.push(error.message))
page.on('console', message => {
  if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) pageErrors.push(message.text())
})
page.on('request', req => {
  if (/\/SalesOrder\/(Confirm|Cancel|Close)$/.test(req.url())) commands.push(req)
})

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
async function denied(response, code) {
  const payload = await response.json()
  assert.equal(payload.Error?.Code, code)
}
async function login(client, index) {
  await ok(await client.get('/Account/SessionStatus?refreshToken=true'))
  await ok(await post(client, '/Account/Login', accounts[index], {
    Username: index === 0 ? 'admin' : 'mobile-test-' + index, Password: passwords[index],
  }))
  return ok(await client.get('/Services/Mobile/V1/Bootstrap'))
}
const admin = async (path, body) => ok(await post(api, '/Services/' + path, accounts[0], body))
const create = async (path, Entity) => (await admin(path + '/Create', { Entity })).EntityId
const user = (action, body) => post(context.request, '/Services/' + sales + action, accounts[1], body)
const retrieve = async Id => ok(await user('Retrieve', { Id }))
const document = ({ Id, Revision }) => ({ Id, Revision })
const detail = Id => '/m/sales/orders/' + Id
const buttons = page.getByRole('region', { name: 'Thao tác đơn' })
const button = label => buttons.getByRole('button', { name: label, exact: true })
const status = label => page.getByText(label, { exact: true })
const continueAction = page.getByRole('dialog').getByRole('button', { name: 'Tiếp tục', exact: true })
async function act(label) {
  await button(label).click()
  await continueAction.click()
}
async function open(order) { await page.goto(detail(order.Id)) }
function readSql(query) {
  return execFileSync('sqlcmd', ['-S', '(localdb)\\MSSQLLocalDB', '-E', '-C', '-b', '-d', 'MyWhmsMobileB_Trial',
    '-h', '-1', '-W', '-s', '|', '-Q', 'SET NOCOUNT ON; ' + query], { encoding: 'utf8' }).trim()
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
  const addProduct = label => create('MasterData/Product', { Name: name(label), Physical: true,
    BaseUnitMeasureId: unit, ProductGroupId: group, UnitPriceText: '8' })
  const product = await addProduct('Stocked')
  const unstocked = await addProduct('Unstocked')
  const customer = await create('MasterData/Customer', {
    Name: name('Customer'), EmailAddress: run + '@example.test', Street: 'Trial street',
    City: 'City', State: 'Region', ZipCode: '10000', PhoneNumber: '5550100',
    CustomerGroupId: await create('MasterData/CustomerGroup', { Name: name('Customer group') }),
    CustomerCategoryId: await create('MasterData/CustomerCategory', { Name: name('Customer category') }),
  })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[2], WarehouseId: otherWarehouse })
  const basePermissions = ['MasterData:Read', 'Warehouse:View', 'Warehouse:Create', 'Warehouse:Update']
  const actionPermissions = ['Warehouse:Confirm', 'Warehouse:Cancel', 'Warehouse:Close']
  const setPermissions = (index, keys) => admin('Administration/UserPermission/Update', {
    UserID: accounts[index], Permissions: keys.map(PermissionKey => ({ PermissionKey, Granted: true })),
  })
  await setPermissions(1, [...basePermissions, ...actionPermissions])
  await setPermissions(2, basePermissions)

  const adjustment = 'Adjustments/StockAdjustment/'
  const stock = await admin(adjustment + 'Create', { Kind: 1, DocumentDate: date, Reason: name('Opening stock'),
    Lines: [{ WarehouseId: warehouse, ProductId: product, UnitMeasureId: unit, Quantity: '8', BaseUnitCost: '2' }] })
  const stockConfirmed = await admin(adjustment + 'Confirm', document(stock))
  await admin(adjustment + 'Post', { ...document(stockConfirmed), OperationId: randomUUID() })

  assert(Number.isSafeInteger(warehouse) && Number.isSafeInteger(product))
  function balance(reserved) {
    assert.equal(readSql(`SELECT CONVERT(varchar(32), OnHandQuantity), CONVERT(varchar(32), ReservedQuantity),
      (SELECT COUNT(*) FROM dbo.InventoryLedger
      WHERE WarehouseId = ${warehouse} AND ProductId = ${product}) FROM dbo.InventoryBalance
      WHERE WarehouseId = ${warehouse} AND ProductId = ${product};`), `8.000000|${reserved}|1`)
  }
  function claim(Id, expected) {
    assert(/^\d+$/.test(Id))
    assert.equal(readSql(`SELECT COUNT(*) FROM dbo.SalesReservationClaim WHERE SalesOrderId = ${Id};`), expected)
  }
  const line = (Quantity, ProductId = product, LineId = '1') => ({
    LineId, ProductId, UnitMeasureId: unit, Quantity, UnitPrice: '8',
  })
  const draft = (Lines, WarehouseId = warehouse) => ({ WarehouseId, CustomerId: customer, TaxId: null, OrderDate: date, Lines })
  const order = Lines => admin(sales + 'Create', draft(Lines))
  balance('0.000000')

  const first = await order([line('2.125')])
  assert(BigInt(first.Id) > 9007199254740991n)
  await open(first)
  await page.waitForURL('**/Account/Login?**')
  assert.equal(new URL(page.url()).searchParams.get('returnUrl'), detail(first.Id))
  await page.locator('input[name="Username"]').fill('mobile-test-1')
  await page.locator('input[name="Password"]').fill(passwords[1])
  await page.locator('#LoginPanel button[type="submit"]').click()
  await page.waitForURL('**' + detail(first.Id))
  const session = await ok(await context.request.get('/Services/Mobile/V1/Bootstrap'))
  assert(actionPermissions.every(permission => session.Permissions.includes(permission)))
  assert(!session.Permissions.includes('Warehouse:Post'))
  assert.equal(await button('Đóng đơn').count(), 0)

  const confirmPath = '**/Services/' + sales + 'Confirm'
  let releaseAck
  const holdAck = new Promise(resolve => { releaseAck = resolve })
  await page.route(confirmPath, async route => {
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 })
    await holdAck
    await route.fulfill({ response })
  })
  await page.setViewportSize({ width: 360, height: 780 })
  await button('Xác nhận đơn').click()
  await expect(page.getByRole('dialog')).toContainText('giữ hàng cho toàn bộ đơn')
  assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth === globalThis.innerWidth))
  if (process.env.MW02_SCREENSHOT) {
    await continueAction.click({ trial: true })
    await page.screenshot({ path: process.env.MW02_SCREENSHOT, animations: 'disabled' })
  }
  const beforeConfirm = commands.length
  try {
    await continueAction.dblclick()
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
    assert.equal(commands.length - beforeConfirm, 1)
    const sent = commands.at(-1)
    assert.deepEqual(sent.postDataJSON(), document(first))
    assert.equal(sent.headers()['x-mywhms-account'], String(accounts[1]))
    assert.equal(sent.headers()['x-csrf-token'], await token(context.request))
  } finally { releaseAck() }
  await expect(status('Đã xác nhận')).toBeVisible()
  await page.unroute(confirmPath)
  const confirmed = (await retrieve(first.Id)).Entity
  assert.deepEqual([confirmed.State, confirmed.Revision], [2, '2'])
  assert.match(confirmed.Total, /^17(?:\.0+)?$/)
  await expect(status(confirmed.Total)).toBeVisible()
  balance('2.125000')
  claim(first.Id, '1')
  record('MW02-CONFIRM', { ...document(confirmed), total: confirmed.Total, reserved: '2.125000', commands: 1 })

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(button('Đóng đơn')).toBeEnabled()
  await expect(button('Hủy đơn')).toBeEnabled()
  assert.equal((await retrieve(first.Id)).HasOpenDeliveries, false)
  await button('Đóng đơn').click()
  const delivery = await admin('Sales/SalesDelivery/Create', { SalesOrderId: first.Id, DocumentDate: date,
    Lines: [{ LineId: '1', SalesOrderLineId: '1', UnitMeasureId: unit, Quantity: '1' }] })
  const beforeDeliveryRejection = commands.length
  const rejectedClose = page.waitForResponse('**/Services/' + sales + 'Close')
  await continueAction.click()
  const closeResponse = await rejectedClose
  assert.equal(closeResponse.status(), 400)
  await denied(closeResponse, 'SalesOrderPendingDeliveries')
  const deliveryNotice = buttons.getByRole('alert').filter({ hasText: 'phiếu giao đang mở' })
  await expect(deliveryNotice).toBeVisible()
  await expect(button('Đóng đơn')).toBeDisabled()
  await expect(button('Hủy đơn')).toBeDisabled()
  const withDelivery = await retrieve(first.Id)
  assert.equal(withDelivery.HasOpenDeliveries, true)
  assert.deepEqual(document(withDelivery.Entity), document(confirmed))
  balance('2.125000')
  for (const action of ['Close', 'Cancel']) await denied(await user(action, document(confirmed)), 'SalesOrderPendingDeliveries')

  const orderRetrievePath = '**/Services/' + sales + 'Retrieve'
  await page.route(orderRetrievePath, route => route.fulfill({ status: 503 }))
  await button('Xem bản hiện tại').click()
  await expect(status('Không tải được dữ liệu')).toBeVisible()
  await expect(button('Đóng đơn')).toBeDisabled()
  await expect(button('Hủy đơn')).toBeDisabled()
  await page.unroute(orderRetrievePath)
  const openDeliveryRetrieve = page.waitForResponse(orderRetrievePath)
  await button('Xem bản hiện tại').click()
  assert.equal((await ok(await openDeliveryRetrieve)).HasOpenDeliveries, true)
  await expect(button('Xem bản hiện tại')).toBeEnabled()
  await expect(status('Không tải được dữ liệu')).toHaveCount(0)
  await expect(button('Đóng đơn')).toBeDisabled()
  await expect(button('Hủy đơn')).toBeDisabled()

  await admin('Sales/SalesDelivery/Cancel', document(delivery))
  await button('Xem bản hiện tại').click()
  await expect(button('Đóng đơn')).toBeEnabled()
  await expect(button('Hủy đơn')).toBeEnabled()
  await expect(deliveryNotice).toHaveCount(0)
  assert.deepEqual(document((await retrieve(first.Id)).Entity), document(confirmed))
  assert.equal(commands.length - beforeDeliveryRejection, 1)
  await act('Đóng đơn')
  await expect(status('Đã đóng')).toBeVisible()
  balance('0.000000')
  const closed = (await retrieve(first.Id)).Entity
  assert.deepEqual([closed.State, closed.Revision], [3, '3'])
  assert.equal(commands.length - beforeDeliveryRejection, 2)
  record('F06-02', { id: first.Id, rejectedRevision: confirmed.Revision, finalRevision: closed.Revision,
    rejectedCode: 'SalesOrderPendingDeliveries', rejectedHttpStatus: closeResponse.status(), injectedRetrieveStatus: 503,
    blockedOnFailedAndOpenRetrieve: true, clearedOnSuccessfulRetrieve: true, commandsBeforeManualClose: 1 })

  const cancelledDraft = await order([line('1')])
  await open(cancelledDraft)
  await act('Hủy đơn')
  await expect(status('Đã hủy')).toBeVisible()
  claim(cancelledDraft.Id, '0')
  const cancelledConfirmed = await admin(sales + 'Confirm', document(await order([line('3')])))
  balance('3.000000')
  await open(cancelledConfirmed)
  await act('Hủy đơn')
  await expect(status('Đã hủy')).toBeVisible()
  balance('0.000000')
  record('MW02-FINISH', { closed: first.Id, cancelledDraft: cancelledDraft.Id, cancelledConfirmed: cancelledConfirmed.Id,
    blockedWithOpenDelivery: ['Close', 'Cancel'], finalReserved: '0.000000', ledgerRows: 1 })

  const reclassifiedProduct = await addProduct('Reclassified product')
  const rejectedDraft = await order([line('1'), line('1', reclassifiedProduct, '2')])
  await open(rejectedDraft)
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
  await button('Xác nhận đơn').click()
  await admin('MasterData/Product/Update', { EntityId: reclassifiedProduct, Entity: { Physical: false } })
  const beforeProductRejection = commands.length
  const rejectedConfirm = page.waitForResponse('**/Services/' + sales + 'Confirm')
  await continueAction.click()
  const confirmResponse = await rejectedConfirm
  assert.equal(confirmResponse.status(), 400)
  await denied(confirmResponse, 'ProductNotPhysical')
  await expect(buttons.getByRole('alert')).toContainText('Đơn có sản phẩm phi vật lý')
  await expect(status('Chưa rõ kết quả thao tác')).toHaveCount(0)
  await expect(status('Đã thực hiện thao tác')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
  const afterRejection = (await retrieve(rejectedDraft.Id)).Entity
  assert.deepEqual([afterRejection.State, afterRejection.Revision], [1, rejectedDraft.Revision])
  assert.equal(afterRejection.Total ?? null, null)
  balance('0.000000')
  claim(rejectedDraft.Id, '0')
  assert.equal(commands.length - beforeProductRejection, 1)
  await act('Hủy đơn')
  await expect(status('Đã hủy')).toBeVisible()
  const afterCancel = (await retrieve(rejectedDraft.Id)).Entity
  assert.deepEqual([afterCancel.State, afterCancel.Revision], [4, '2'])
  assert.deepEqual(commands.at(-1).postDataJSON(), document(rejectedDraft))
  assert.equal(commands.length - beforeProductRejection, 2)
  record('F06-01', { id: rejectedDraft.Id, rejectedCode: 'ProductNotPhysical', rejectedHttpStatus: confirmResponse.status(),
    rejectedRevision: afterRejection.Revision, reservationClaimsAfterRejection: 0, reservedAfterRejection: '0.000000',
    commandsBeforeManualCancel: 1, finalRevision: afterCancel.Revision })

  const short = await order([line('1'), line('1', unstocked, '2')])
  await open(short)
  await act('Xác nhận đơn')
  await expect(status('Không đủ tồn khả dụng để giữ hàng cho toàn bộ đơn.')).toBeVisible()
  assert.equal((await retrieve(short.Id)).Entity.Revision, short.Revision)
  claim(short.Id, '0')
  balance('0.000000')
  const contenders = await Promise.all([order([line('5')]), order([line('5')])])
  const outcomes = await Promise.all(contenders.map(async value => (await (await user('Confirm', document(value))).json())))
  const winner = outcomes.find(value => value.State === 2)
  assert(winner)
  assert.equal(outcomes.filter(value => value.Error?.Code === 'InsufficientAvailableStock').length, 1)
  const loser = contenders.find(value => value.Id !== winner.Id)
  assert.equal((await retrieve(loser.Id)).Entity.State, 1)
  claim(loser.Id, '0')
  balance('5.000000')
  await ok(await user('Cancel', document(winner)))
  record('MW02-RESERVE', { insufficientDraft: short.Id, winner: winner.Id, loser: loser.Id, reserved: '5.000000', ledgerRows: 1 })

  const conflict = await order([line('1')])
  await open(conflict)
  await expect(button('Xác nhận đơn')).toBeEnabled()
  await ok(await user('Update', { ...draft([line('2')]), ...document(conflict) }))
  await act('Xác nhận đơn')
  await expect(status('Phiên bản của đơn đã thay đổi. Tải bản hiện tại để kiểm tra trước khi thao tác lại.')).toBeVisible()
  await expect(button('Xác nhận đơn')).toBeDisabled()
  await button('Xem bản hiện tại').click()
  await expect(button('Xác nhận đơn')).toBeEnabled()
  await expect(status('2.000000')).toBeVisible()
  const current = document((await retrieve(conflict.Id)).Entity)
  const sameRevision = await Promise.all(['Confirm', 'Cancel'].map(async action => (await (await user(action, current)).json())))
  const applied = sameRevision.find(value => value.Revision === '3')
  assert(applied)
  assert.equal(sameRevision.filter(value => value.Error?.Code === 'SalesOrderRevisionConflict').length, 1)
  if (applied.State === 2) await ok(await user('Cancel', document(applied)))
  record('MW02-CONFLICT', { ...current, acceptedConcurrentState: applied.State, resultingRevision: applied.Revision })

  const outside = await admin(sales + 'Create', draft([line('1')], otherWarehouse))
  await login(other, 2)
  await denied(await post(other, '/Services/' + sales + 'Confirm', accounts[2], document(outside)), 'AccessDenied')
  const restricted = await order([line('1')])
  await setPermissions(2, [...basePermissions, 'Warehouse:Confirm'])
  await denied(await post(other, '/Services/' + sales + 'Confirm', accounts[2], document(restricted)), 'WarehouseScopeDenied')
  await open(restricted)
  await expect(button('Xác nhận đơn')).toBeEnabled()
  await setPermissions(1, basePermissions)
  await act('Xác nhận đơn')
  await expect(page.getByRole('heading', { name: 'Quyền thao tác đã thay đổi' })).toBeVisible()
  assert.equal((await retrieve(restricted.Id)).Entity.Revision, restricted.Revision)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
  await expect(button('Xác nhận đơn')).toHaveCount(0)
  await setPermissions(1, [...basePermissions, ...actionPermissions])
  record('MW02-PERMISSION', { missingPermission: 'AccessDenied', outsideWarehouse: 'WarehouseScopeDenied', revokedBeforeCommand: true })

  const lost = await admin(sales + 'Confirm', document(await order([line('4')])))
  await open(lost)
  const cancelPath = '**/Services/' + sales + 'Cancel'
  await page.route(cancelPath, async route => {
    const response = await route.fetch({ maxRetries: 0, maxRedirects: 0 })
    assert.deepEqual(await ok(response), { Id: lost.Id, Revision: '3', State: 4 })
    await route.abort('connectionreset')
  })
  const beforeLoss = commands.length
  await act('Hủy đơn')
  await expect(status('Chưa rõ kết quả thao tác')).toBeVisible()
  await expect(button('Đóng đơn')).toBeDisabled()
  await expect(button('Hủy đơn')).toBeDisabled()
  await button('Xem bản hiện tại').click()
  await expect(status('Đã hủy')).toBeVisible()
  await expect(status('Chưa rõ kết quả thao tác')).toHaveCount(0)
  assert.equal(commands.length - beforeLoss, 1)
  await page.unroute(cancelPath)
  balance('0.000000')
  record('MW02-OUTCOME', { id: lost.Id, sentRevision: lost.Revision, retrievedRevision: '3', commands: 1 })

  await open(restricted)
  await expect(button('Xác nhận đơn')).toBeEnabled()
  const expired = once(input, 'line')
  process.stdout.write('expire\n')
  assert.deepEqual(await expired, ['expired'])
  const beforeExpiry = commands.length
  await act('Xác nhận đơn')
  await expect(page.getByRole('heading', { name: 'Phiên đã hết hạn' })).toBeVisible()
  await page.getByLabel('Tên đăng nhập').fill('mobile-test-1')
  await page.getByLabel('Mật khẩu').fill(passwords[1])
  await page.getByRole('button', { name: 'Đăng nhập MyWHMS' }).click()
  await expect(button('Xác nhận đơn')).toBeEnabled()
  assert.equal(commands.length - beforeExpiry, 1)
  assert.equal((await retrieve(restricted.Id)).Entity.Revision, restricted.Revision)
  record('MW02-SESSION', { expiredRequestRejected: true, commandReplays: 0, draftRevision: restricted.Revision })

  await expect(page).toHaveTitle(/MyWHMS/)
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth === globalThis.innerWidth))
  assert.deepEqual(pageErrors, [])
  record('MW02-MOBILE', { widths: [360, 390], noHorizontalOverflow: true, uncaughtPageErrors: pageErrors.length })
  writeFileSync(process.env.MW01B_RESULT, JSON.stringify(evidence, null, 2) + '\n')
} finally {
  input.close()
  await browser.close()
  await other.dispose()
  await api.dispose()
}
