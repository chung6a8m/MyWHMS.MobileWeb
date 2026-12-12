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

// The MW-01B fixture host supplies ephemeral credentials and controls its ticket clock.
const input = createInterface({ input: process.stdin })
const [configuration] = await once(input, 'line')
const { passwords, accounts, sqlVersion, runtimeVersion } = JSON.parse(configuration)
const root = 'https://127.0.0.1:8443'
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const manifestFile = readFileSync(process.env.MW01B_BACKEND_MANIFEST)
const manifest = JSON.parse(manifestFile)
const dllHash = hash(readFileSync('MyWHMS.Web.dll'))
assert.equal(manifest.head, 'a4e97dcfbf9cece6e669bac209683628fe7c45a2')
assert.equal(dllHash, manifest.files.find(file => file.path === 'MyWHMS.Web.dll').sha256.toLowerCase())
assert.equal(git('status', '--porcelain'), '', 'Use a committed client candidate')

const run = randomUUID().slice(0, 8)
const api = await request.newContext({ baseURL: root, ignoreHTTPSErrors: true })
const browser = await chromium.launch()
const viewport = { width: 390, height: 844 }
const context = await browser.newContext({ baseURL: root, ignoreHTTPSErrors: true, viewport, hasTouch: true })
const page = await context.newPage()
page.setDefaultTimeout(10_000)
const result = {
  clientTestedSha: git('rev-parse', 'HEAD'), backendTestedSha: manifest.head, backendDllSha256: dllHash,
  backendPublishManifestSha256: hash(manifestFile),
  clientLockSha256: hash(readFileSync(new URL('../../../package-lock.json', import.meta.url))),
  timestampUtc: new Date().toISOString(), os: process.platform + ' ' + release(), node: process.versions.node,
  runtimeVersion, sqlVersion, browser: 'Chromium ' + browser.version(), viewport, profile: root,
  caddy: execFileSync(process.env.MW01B_CADDY, ['version'], { encoding: 'utf8' }).trim(),
  fixture: 'MyWhmsMobileB_Trial, synthetic admin and separate warehouse grants for two regular users',
  browserIgnoresLocalCertificateErrors: true, cases: [],
}
const record = (id, expected, observed) => {
  result.cases.push({ id, result: 'PASS', expected, observed })
  process.stdout.write('PASS ' + id + '\n')
}
const name = label => 'MW01C ' + label + ' ' + run
async function token(client) {
  return (await client.storageState()).cookies.find(cookie => cookie.name === 'CSRF-TOKEN')?.value
}
async function post(client, path, account, data, headers = {}) {
  return client.post(path, { data, headers: {
    'X-CSRF-TOKEN': await token(client), 'X-MyWHMS-Account': String(account), ...headers,
  } })
}
async function ok(response) {
  const payload = await response.json()
  assert.equal(response.status(), 200, payload.Error?.Code)
  assert.equal(payload.Error, undefined)
  return payload
}
async function admin(path, data) {
  return ok(await post(api, '/Services/' + path, accounts[0], data))
}
const create = async (path, Entity) => (await admin(path + '/Create', { Entity })).EntityId
const sales = '/Services/Sales/SalesOrder/'
const service = (action, payload, headers) => post(context.request, sales + action, accounts[1], payload, headers)
const save = page.getByRole('button', { name: 'Lưu nháp', exact: true })
const newDraft = '/m/sales/orders/new'
const detail = id => '/m/sales/orders/' + id

async function pick(button, search, query, option) {
  await page.getByRole('button', { name: button, exact: true }).click()
  if (search) await page.getByRole('searchbox', { name: search }).fill(query)
  await page.getByRole('dialog').getByRole('button', { name: option }).click()
}
async function fillDraft() {
  await pick('Chọn kho', null, null, name('Warehouse A'))
  await pick('Chọn khách hàng', 'Tìm tên khách hàng', run, name('Customer'))
  await addPaper()
}
const addPaper = () => pick('Thêm sản phẩm', 'Tìm tên sản phẩm', run, new RegExp(name('Paper')))
async function quantity(value, line = 0) {
  await page.getByRole('button', { name: 'Sửa ' + name('Paper') }).nth(line).click()
  await page.getByLabel('Số lượng').fill(value)
  await page.getByRole('button', { name: 'Đóng bảng' }).click()
}
const retrieve = async id => ok(await service('Retrieve', { Id: id }))
const refreshSession = () => page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('online')))
const writes = []
const pageErrors = []
page.on('request', req => {
  if (['Create', 'Update'].some(action => req.url().endsWith(sales + action))) writes.push(req)
})
page.on('pageerror', error => pageErrors.push(error.message))

try {
  assert.equal((await api.get('/Account/SessionStatus?refreshToken=true')).status(), 200)
  const login = await post(api, '/Account/Login', accounts[0], { Username: 'admin', Password: passwords[0] })
  await ok(login)
  await ok(await api.get('/Services/Mobile/V1/Bootstrap'))
  const grants = await admin('WarehouseSecurity/UserWarehouseGrant/List', {})
  if (!grants.Entities.some(row => row.UserId === accounts[0] && row.AllWarehouses)) {
    await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[0], AllWarehouses: true })
  }
  const warehouse = await create('MasterData/Warehouse', { Name: name('Warehouse A') })
  const deniedWarehouse = await create('MasterData/Warehouse', { Name: name('Warehouse B') })
  const unit = await create('MasterData/UnitMeasure', { Name: name('Unit') })
  const group = await create('MasterData/ProductGroup', { Name: name('Group') })
  const price = '9999999999999.999999'
  const product = await create('MasterData/Product', {
    Name: name('Paper'), Physical: true, BaseUnitMeasureId: unit, ProductGroupId: group, UnitPriceText: price,
  })
  const customer = await create('MasterData/Customer', {
    Name: name('Customer'), EmailAddress: run + '@example.test', Street: 'Trial street',
    City: 'City', State: 'Region', ZipCode: '10000', PhoneNumber: '5550100',
    CustomerGroupId: await create('MasterData/CustomerGroup', { Name: name('Customer group') }),
    CustomerCategoryId: await create('MasterData/CustomerCategory', { Name: name('Customer category') }),
  })
  const grant = await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[2], WarehouseId: deniedWarehouse })
  const permissions = ['MasterData:Read', 'Warehouse:View', 'Warehouse:Create', 'Warehouse:Update']
  const setPermissions = (user, keys) => admin('Administration/UserPermission/Update', {
    UserID: user, Permissions: keys.map(PermissionKey => ({ PermissionKey, Granted: true })),
  })
  for (const user of accounts.slice(1)) await setPermissions(user, permissions)

  await page.goto(newDraft)
  await page.waitForURL('**/Account/Login?**')
  assert.equal(new URL(page.url()).searchParams.get('returnUrl'), newDraft)
  await page.locator('input[name="Username"]').fill('mobile-test-1')
  await page.locator('input[name="Password"]').fill(passwords[1])
  await page.locator('#LoginPanel button[type="submit"]').click()
  await page.waitForURL('**' + newDraft)
  await fillDraft()
  await addPaper()
  await quantity('0,125')
  const date = await page.getByLabel('Ngày đơn').inputValue()
  const expected = {
    WarehouseId: warehouse, CustomerId: customer, OrderDate: date, TaxId: null,
    Lines: [
      { LineId: '1', ProductId: product, UnitMeasureId: unit, Quantity: '0.125', UnitPrice: price },
      { LineId: '2', ProductId: product, UnitMeasureId: unit, Quantity: '1', UnitPrice: price },
    ],
  }

  // Hold a real server ACK so both taps happen while the first save is pending.
  const createRoute = '**' + sales + 'Create'
  let releaseCreate
  const held = new Promise(resolve => { releaseCreate = resolve })
  let acknowledge
  const created = new Promise(resolve => { acknowledge = resolve })
  await page.route(createRoute, async route => {
    try {
      const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 })
      acknowledge(await ok(response))
      await held
      await route.fulfill({ response })
    } catch (error) {
      acknowledge({ error })
      await route.abort()
    }
  })
  await save.dblclick()
  const ack = await created
  if (ack.error) throw ack.error
  try {
    assert(BigInt(ack.Id) > 9007199254740991n)
    assert.deepEqual(ack, { Id: ack.Id, Revision: '1', State: 1 })
    assert.equal(writes.length, 1)
    assert.deepEqual(writes[0].postDataJSON(), expected)
    assert.equal(writes[0].headers()['x-mywhms-account'], String(accounts[1]))
    assert.equal(writes[0].headers()['x-csrf-token'], await token(context.request))
    await expect(page.getByLabel('Ngày đơn')).toBeDisabled()
    await expect(page.getByText('0,125', { exact: true })).toBeVisible()
  } finally { releaseCreate() }
  await page.waitForURL('**' + detail(ack.Id))
  await page.unroute(createRoute)
  await expect(save).toBeEnabled()
  await expect(page.getByText('0.125000', { exact: true })).toBeVisible()
  const persisted = await retrieve(ack.Id)
  assert.deepEqual(persisted.Lines.map(line => [line.LineId, line.Quantity, line.UnitPrice]),
    [['1', '0.125000', price], ['2', '1.000000', price]])
  assert.equal(persisted.Entity.Total ?? null, null)
  record('MW01C-CREATE', 'Two precise lines, bound flat payload, one dispatch during double tap, authoritative Retrieve', {
    ...ack, lineIds: persisted.Lines.map(line => line.LineId), quantity: persisted.Lines[0].Quantity,
    unitPrice: price, doubleTapWrites: writes.length, editingLockedWhilePending: true, total: null,
  })

  await page.getByRole('button', { name: 'Sửa ' + name('Paper') }).nth(1).click()
  await page.getByRole('button', { name: 'Xóa dòng' }).click()
  await page.getByRole('button', { name: 'Xác nhận xóa' }).click()
  await quantity('2,125001')
  const updated = page.waitForResponse(response => response.url().endsWith(sales + 'Update'))
  await save.click()
  const updateAck = await ok(await updated)
  assert.deepEqual(updateAck, { Id: ack.Id, Revision: '2', State: 1 })
  assert.deepEqual(writes[1].postDataJSON(), {
    ...expected, Id: ack.Id, Revision: '1', Lines: [{ ...expected.Lines[0], Quantity: '2.125001' }],
  })
  await expect(save).toBeEnabled()
  await page.reload()
  await expect(page.getByText('2.125001', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sửa ' + name('Paper') })).toHaveCount(1)
  record('MW01C-UPDATE', 'Update preserves the remaining LineId, increments Revision, and survives a deep-link reload', {
    ...updateAck, lineId: '1', quantity: '2.125001', removedLineId: '2',
  })

  const competing = { ...expected, Id: ack.Id, Revision: '2', Lines: [{ ...expected.Lines[0], Quantity: '4' }] }
  assert.equal((await ok(await service('Update', competing))).Revision, '3')
  await quantity('3,500001')
  const rejected = page.waitForResponse(response => response.url().endsWith(sales + 'Update'))
  await save.click()
  const conflict = await rejected
  assert.equal((await conflict.json()).Error.Code, 'SalesOrderRevisionConflict')
  await expect(page.getByText('3,500001', { exact: true })).toBeVisible()
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: 'Xem bản hiện tại' }).click()
  await expect(page.getByText('4.000000', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Bỏ thay đổi và dùng bản hiện tại' }).click()
  await expect(save).toBeEnabled()
  assert.equal((await retrieve(ack.Id)).Entity.Revision, '3')
  assert.equal(writes.filter(req => req.url().endsWith(sales + 'Update')).length, 2)
  record('MW-SAVE-02', 'A stale Update preserves local input and shows current data before explicit replacement', {
    status: conflict.status(), revisionSent: writes.at(-1).postDataJSON().Revision, currentRevision: '3',
    staleInput: '3,500001', currentQuantity: '4.000000', automaticUpdate: false,
  })

  const otherUnit = await create('MasterData/UnitMeasure', { Name: name('Box') })
  await create('MasterData/ProductUnitConversion', {
    ProductId: product, UnitMeasureId: otherUnit, FactorText: '2',
  })
  const taxId = await create('Settings/Tax', { Name: name('Tax'), PercentageText: '10' })
  const taxOrder = await ok(await service('Create', { ...expected, TaxId: taxId }))
  const unitOrder = await ok(await service('Create', {
    ...expected, Lines: [{ ...expected.Lines[0], UnitMeasureId: otherUnit }],
  }))
  for (const [id, reason] of [[taxOrder.Id, 'Có thuế'], [unitOrder.Id, 'Đơn vị ngoài phạm vi mẫu']]) {
    await page.goto(detail(id))
    await expect(page.getByText(reason, { exact: true })).toBeVisible()
    await expect(save).toHaveCount(0)
  }
  assert.equal((await retrieve(taxOrder.Id)).Entity.TaxId, taxId)
  assert.equal((await retrieve(unitOrder.Id)).Lines[0].UnitMeasureId, otherUnit)
  record('MW01C-READ-ONLY', 'Existing Drafts with tax or converted units are viewable with fields intact', {
    taxDraftReadOnly: true, conversionDraftReadOnly: true, uiWrites: 0,
  })

  const denied = await service('Create', { ...expected, WarehouseId: deniedWarehouse })
  assert.equal((await denied.json()).Error.Code, 'WarehouseScopeDenied')
  const csrf = await service('Create', expected, { 'X-CSRF-TOKEN': 'invalid-fixture-token' })
  assert.equal((await csrf.json()).Error.Code, 'AntiforgeryRejected')
  await page.goto(newDraft)
  await fillDraft()
  await setPermissions(accounts[1], permissions.filter(permission => permission !== 'Warehouse:Create'))
  const revoked = await service('Create', expected)
  assert.equal((await revoked.json()).Error.Code, 'AccessDenied')
  await refreshSession()
  await expect(save).toHaveCount(0)
  await expect(page.getByText(name('Customer'), { exact: true })).toHaveCount(0)
  await setPermissions(accounts[1], permissions)
  await refreshSession()
  await expect(page.getByRole('button', { name: name('Customer') })).toBeVisible()
  await admin('WarehouseSecurity/UserWarehouseGrant/Delete', { EntityId: grant })
  await refreshSession()
  await expect(page.getByRole('alert')).toHaveText('Kho này nằm ngoài phạm vi tài khoản.')
  await expect(save).toHaveCount(0)
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: warehouse })
  await refreshSession()
  await expect(save).toBeEnabled()
  record('MW01C-G05', 'Server rejects write outside scope or without permission/CSRF; editor hides input after revocation', {
    outsideWarehouse: denied.status(), invalidCsrf: csrf.status(), revokedCreate: revoked.status(), scopeLocked: true,
  })

  // Have MyWHMS reject a synthetic invalid reference and pass its real error to the browser.
  await page.route(createRoute, async route => {
    const response = await route.fetch({
      maxRedirects: 0, maxRetries: 0,
      postData: { ...route.request().postDataJSON(), CustomerId: 2_147_483_647 },
    })
    await route.fulfill({ response })
  }, { times: 1 })
  const validationResponse = page.waitForResponse(response => response.url().endsWith(sales + 'Create'))
  await save.click()
  const validation = await validationResponse
  assert.equal((await validation.json()).Error.Code, 'InvalidSalesOrder')
  await expect(page.getByRole('alert')).toContainText('dữ liệu chưa hợp lệ')
  await expect(page.getByRole('button', { name: name('Customer') })).toBeVisible()
  await expect(save).toBeEnabled()
  record('MW01C-VALIDATION', 'A backend validation error preserves input and permits a new explicit Save', {
    status: validation.status(), code: 'InvalidSalesOrder', inputRetained: true,
  })

  const beforeRecovery = writes.length
  await context.setOffline(true)
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Đang ngoại tuyến')
  await context.setOffline(false)
  await expect(save).toBeEnabled()
  assert.equal(writes.length, beforeRecovery)
  record('MW-OFFLINE-01', 'Known offline stops Save before POST and reconnect does not replay', { writes: 0 })

  const expired = once(input, 'line')
  process.stdout.write('expire\n')
  assert.deepEqual(await expired, ['expired'])
  await page.clock.setFixedTime(Date.now() + 61_000)
  await save.click()
  await expect(page.getByRole('heading', { name: 'Phiên đã hết hạn' })).toBeVisible()
  async function recover(index) {
    await page.getByLabel('Tên đăng nhập').fill('mobile-test-' + index)
    await page.getByLabel('Mật khẩu').fill(passwords[index])
    await page.getByRole('button', { name: 'Đăng nhập MyWHMS' }).click()
  }
  await recover(2)
  await expect(page.getByRole('alert')).toHaveText('Hãy dùng tài khoản ban đầu để khôi phục phiên này.')
  await recover(1)
  await expect(page.getByRole('button', { name: name('Customer') })).toBeVisible()
  assert.equal(writes.length, beforeRecovery)
  record('MW-AUTH-01', 'Save preflight checks expired backend ticket; only original account restores input', {
    ticketClockAdvancedMinutes: 31, writes: 0, wrongAccountRejected: true, inputRestored: true,
  })

  let lostAck
  await page.route(createRoute, async route => {
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 })
    lostAck = await ok(response)
    await route.abort('connectionreset')
  })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Chưa rõ kết quả lưu')
  await expect(save).toBeDisabled()
  assert.equal(writes.length, beforeRecovery + 1)
  assert.notEqual(lostAck.Id, ack.Id)
  const committed = await retrieve(lostAck.Id)
  assert.equal(committed.Entity.Id, lostAck.Id)
  await refreshSession()
  await expect(page.getByRole('alert')).toContainText('Chưa rõ kết quả lưu')
  await expect(save).toBeDisabled()
  assert.equal(writes.length, beforeRecovery + 1)
  record('MW-SAVE-01', 'Commit then drop Create ACK; Retrieve proves commit and reconnect does not replay', {
    committedId: lostAck.Id, revision: committed.Entity.Revision, createAttempts: 1, saveLocked: true,
  })
  await page.unroute(createRoute)

  // Hold a second real ACK across a native MVC account switch in the same browser context.
  await page.goto(newDraft)
  await fillDraft()
  let releaseObsolete
  const holdObsolete = new Promise(resolve => { releaseObsolete = resolve })
  let backendFinished
  const obsolete = new Promise(resolve => { backendFinished = resolve })
  let delivered
  const deliveredObsolete = new Promise(resolve => { delivered = resolve })
  await page.route(createRoute, async route => {
    try {
      const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 })
      backendFinished(await ok(response))
      await holdObsolete
      await route.fulfill({ response })
    } finally { delivered() }
  })
  await save.click()
  const obsoleteAck = await obsolete
  const otherTab = await context.newPage()
  try {
    await otherTab.goto('/Account/Login?returnUrl=%2Fm%2F')
    await otherTab.locator('input[name="Username"]').fill('mobile-test-2')
    await otherTab.locator('input[name="Password"]').fill(passwords[2])
    await otherTab.locator('#LoginPanel button[type="submit"]').click()
    await otherTab.waitForURL('**/m/sales/orders')
    await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
    await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
    await expect(page.getByRole('button', { name: 'Chọn kho' })).toBeVisible()
    releaseObsolete()
    await deliveredObsolete
    assert.equal(new URL(page.url()).pathname, newDraft)
    await expect(page.getByText('Đã lưu đơn nháp')).toHaveCount(0)
    await expect(page.getByText(name('Customer'), { exact: true })).toHaveCount(0)
    await expect(page.getByText('Chưa rõ kết quả lưu')).toHaveCount(0)
    record('MW-SAVE-03 / MW-AUTH-02', 'A real Create ACK from the previous account cannot navigate or update the new editor', {
      committedId: obsoleteAck.Id, currentRoute: newDraft, oldInputVisible: false, successToast: false,
    })
  } finally {
    releaseObsolete()
    await otherTab.close()
  }
  assert.deepEqual(pageErrors, [])
} finally {
  writeFileSync(process.env.MW01B_RESULT, JSON.stringify(result, null, 2) + '\n')
  input.close()
  await browser.close()
  await api.dispose()
}
