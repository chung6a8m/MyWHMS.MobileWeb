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
const { passwords, accounts, sqlVersion, runtimeVersion } = JSON.parse(configuration)
const root = 'https://127.0.0.1:8443'
const plain = 'http://127.0.0.1:8080'
const run = randomUUID().slice(0, 6)
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const hash = contents => createHash('sha256').update(contents).digest('hex')
const manifestFile = readFileSync(process.env.MW01B_BACKEND_MANIFEST)
const manifest = JSON.parse(manifestFile)
const dllHash = hash(readFileSync('MyWHMS.Web.dll'))
assert.equal(manifest.files.find(file => file.path === 'MyWHMS.Web.dll').sha256.toLowerCase(), dllHash)
assert.equal(git('status', '--porcelain'), '', 'Use a committed client candidate')
const report = {
  timestampUtc: new Date().toISOString(),
  clientTestedSha: git('rev-parse', 'HEAD'),
  backendTestedSha: manifest.head,
  clientLockSha256: hash(readFileSync(new URL('../../../package-lock.json', import.meta.url))),
  backendPublishManifestSha256: hash(manifestFile),
  backendDllSha256: dllHash,
  node: process.versions.node,
  runtimeVersion,
  os: process.platform + ' ' + release(),
  sqlVersion,
  caddy: execFileSync(process.env.MW01B_CADDY, ['version'], { encoding: 'utf8' }).trim(),
  profile: [plain, root],
  viewport: { width: 390, height: 844 },
  browserIgnoresLocalCertificateErrors: true,
  fixture: 'MyWhmsMobileB_Trial, synthetic admin and separate warehouse grants for two regular users',
  cases: [],
}
function record(id, expected, observed) {
  report.cases.push({ id, result: 'PASS', expected, observed })
  process.stdout.write('PASS ' + id + '\n')
}
const api = await request.newContext({ baseURL: root, ignoreHTTPSErrors: true })
const client = await chromium.launch()
report.browser = 'Chromium ' + client.version()
const context = await client.newContext({ ignoreHTTPSErrors: true, viewport: report.viewport, hasTouch: true })
try {
  async function checkRoutes(target) {
    const api = await request.newContext({ baseURL: target, ignoreHTTPSErrors: true })
    try {
      const redirect = await api.get('/m?lang=vi', { maxRedirects: 0 })
      assert.equal(redirect.status(), 308)
      assert.equal(redirect.headers().location, '/m/?lang=vi')
      const asset = await api.get('/m/assets/absent.js', { headers: { Accept: 'text/html' } })
      assert.equal(asset.status(), 404)
      const apiMissing = await api.get('/Services/Mobile/V2/Bootstrap', { headers: { Accept: 'text/html' } })
      assert.equal(apiMissing.status(), 404)
      const anonymous = await api.get('/Services/Mobile/V1/Bootstrap')
      assert.equal(anonymous.status(), 401)
      assert.match(anonymous.headers()['content-type'], /^application\/json/)
      assert.equal((await anonymous.json()).Error.Code, 'NotLoggedIn')
      const nativeAsset = await api.get('/esm/Modules/Membership/Account/Login/LoginPage.js')
      assert.equal(nativeAsset.status(), 200)
      assert.match(nativeAsset.headers()['content-type'], /javascript/)
      return {
        origin: target, mobileRedirect: redirect.status(), location: redirect.headers().location,
        missingAsset: asset.status(), missingApi: apiMissing.status(), bootstrap: anonymous.status(),
        bootstrapContentType: anonymous.headers()['content-type'], mvcLoginModule: nativeAsset.status(),
      }
    } finally { await api.dispose() }
  }
  record('MW01B-ROUTING', 'Preserve the query in the mobile redirect and route assets and services correctly',
    [await checkRoutes(plain), await checkRoutes(root)])

  async function token(context) { return (await context.storageState()).cookies.find(cookie => cookie.name === 'CSRF-TOKEN') }
  await api.get('/Account/SessionStatus?refreshToken=true')
  assert.equal((await token(api)).secure, true)
  const login = await api.post('/Account/Login', {
    headers: { 'X-CSRF-TOKEN': (await token(api)).value },
    data: { Username: 'admin', Password: passwords[0] },
  })
  assert.equal(login.status(), 200)
  assert.equal((await api.storageState()).cookies.find(cookie => cookie.name === '.AspNetAuth').secure, true)
  const admin = await api.get('/Services/Mobile/V1/Bootstrap')
  assert.equal(admin.status(), 200)
  assert.match(admin.headers()['cache-control'], /no-store/)
  assert.equal((await token(api)).secure, true)
  record('MW01B-HTTPS', 'HTTPS forwarded to MyWHMS, secure auth and CSRF cookies, uncached Bootstrap', {
    secureAuth: (await api.storageState()).cookies.find(cookie => cookie.name === '.AspNetAuth').secure,
    secureCsrf: (await token(api)).secure, cacheControl: admin.headers()['cache-control'],
  })

  async function administrative(path, data) {
    const response = await api.post('/Services/' + path, {
      data, headers: { 'X-CSRF-TOKEN': (await token(api)).value, 'X-MyWHMS-Account': String(accounts[0]) },
    })
    const payload = await response.json()
    assert.equal(response.status(), 200, path + ' ' + payload.Error?.Code + ' ' + payload.Error?.Message)
    return payload
  }
  const name = label => 'MW01B ' + label + ' ' + run
  const create = async (path, Entity) => (await administrative(path + '/Create', { Entity })).EntityId
  const grants = await administrative('WarehouseSecurity/UserWarehouseGrant/List', {})
  if (!grants.Entities.some(row => row.UserId === accounts[0] && row.AllWarehouses)) {
    await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[0], AllWarehouses: true })
  }
  const w1 = await create('MasterData/Warehouse', { Name: name('Warehouse A') })
  const w2 = await create('MasterData/Warehouse', { Name: name('Warehouse B') })
  const unit = await create('MasterData/UnitMeasure', { Name: name('Unit') })
  const group = await create('MasterData/ProductGroup', { Name: name('Product group') })
  const physical = await create('MasterData/Product', {
    Name: name('Paper'), Physical: true, BaseUnitMeasureId: unit, ProductGroupId: group, UnitPriceText: '9999999999999.999999',
  })
  await create('MasterData/Product', {
    Name: name('Paper nonphysical'), Physical: false, BaseUnitMeasureId: unit, ProductGroupId: group, UnitPriceText: '2',
  })
  const customer = await create('MasterData/Customer', {
    Name: name('Customer'), EmailAddress: run + '@example.test', Street: 'Trial street',
    City: 'City', State: 'Region', ZipCode: '10000', PhoneNumber: '5550100',
    CustomerGroupId: await create('MasterData/CustomerGroup', { Name: name('Customer group') }),
    CustomerCategoryId: await create('MasterData/CustomerCategory', { Name: name('Customer category') }),
  })
  await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[2], WarehouseId: w2 })
  const grant = await create('WarehouseSecurity/UserWarehouseGrant', { UserId: accounts[1], WarehouseId: w1 })
  const readWrite = ['MasterData:Read', 'Warehouse:View', 'Warehouse:Create', 'Warehouse:Update']
  function setPermissions(user, keys) {
    return administrative('Administration/UserPermission/Update', {
      UserID: user, Permissions: keys.map(PermissionKey => ({ PermissionKey, Granted: true })),
    })
  }
  for (const user of accounts.slice(1)) await setPermissions(user, readWrite)
  const first = await administrative('Sales/SalesOrder/Create', {
    WarehouseId: w1, CustomerId: customer, OrderDate: '2026-12-10',
    Lines: [{ LineId: '9007199254740999', ProductId: physical, UnitMeasureId: unit, Quantity: '0.125000', UnitPrice: '9999999999999.999999' }],
  })
  assert(BigInt(first.Id) > 9007199254740991n)
  const second = await administrative('Sales/SalesOrder/Create', {
    WarehouseId: w2, CustomerId: customer, OrderDate: '2026-12-11',
    Lines: [{ LineId: '1', ProductId: physical, UnitMeasureId: unit, Quantity: '1', UnitPrice: '1' }],
  })

  const page = await context.newPage()
  const bootstrapPath = '/Services/Mobile/V1/Bootstrap'
  const refreshSession = () => page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('online')))
  const retry = () => page.getByRole('button', { name: 'Thử lại' }).click()
  const writes = []
  const runtimeErrors = []
  page.on('pageerror', error => runtimeErrors.push(error.message))
  page.on('request', req => {
    if (/\/SalesOrder\/(Create|Update)$/.test(new URL(req.url()).pathname)) writes.push(req.url())
  })
  const deep = '/m/sales/orders/' + first.Id
  await page.goto(root + deep)
  await page.waitForURL(url => url.pathname === '/Account/Login')
  assert.equal(new URL(page.url()).searchParams.get('returnUrl'), deep)
  async function nativeLogin(tab, index) {
    await tab.locator('input[name="Username"]').fill('mobile-test-' + index)
    await tab.locator('input[name="Password"]').fill(passwords[index])
    await tab.locator('#LoginPanel button[type="submit"]').click()
  }
  const websocket = page.waitForEvent('websocket')
  const posted = page.waitForRequest(req => req.url().endsWith('/SalesOrder/Retrieve'))
  await nativeLogin(page, 1)
  await page.waitForURL(root + deep)
  const ws = new URL((await websocket).url())
  assert.equal(ws.origin, 'wss://127.0.0.1:8443')
  const read = await posted
  assert.equal(read.headers()['x-mywhms-account'], String(accounts[1]))
  assert.equal(read.headers()['x-csrf-token'], (await token(context)).value)
  await expect(page.getByText('9999999999999.999999', { exact: true })).toBeVisible()
  await expect(page.getByText('0.125000', { exact: true })).toBeVisible()
  await expect(page.getByText('Chưa chốt', { exact: true })).toBeVisible()
  await expect(page.getByText('Chỉ xem', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  record('MW01B-LOGIN-RETURN', 'Native login returns to the exact mobile deep link with bound, read-only Retrieve', {
    returnPath: new URL(page.url()).pathname, hmrOrigin: ws.origin, expectedAccountMatched: true, csrfMatched: true,
    quantityText: await page.getByText('0.125000', { exact: true }).innerText(),
    priceText: await page.getByText('9999999999999.999999', { exact: true }).innerText(),
    totalLabel: await page.getByText('Chưa chốt', { exact: true }).innerText(),
    readOnlyLabel: await page.getByText('Chỉ xem', { exact: true }).innerText(),
  })

  const bound = async (path, data, headers = {}) => context.request.post(root + '/Services/' + path, {
    data, headers: { 'X-CSRF-TOKEN': (await token(context)).value, 'X-MyWHMS-Account': String(accounts[1]), ...headers },
  })
  const denied = await bound('Sales/SalesOrder/Retrieve', { Id: second.Id })
  assert.equal((await denied.json()).Error.Code, 'DocumentUnavailable')
  const mismatch = await context.request.get(root + '/Services/Mobile/V1/Bootstrap',
    { headers: { 'X-MyWHMS-Account': String(accounts[2]) } })
  assert.equal(mismatch.status(), 409)
  assert.equal((await mismatch.json()).Error.Code, 'AccountChanged')
  const csrf = await bound('Sales/SalesOrder/List', {}, { 'X-CSRF-TOKEN': 'invalid-fixture-token' })
  assert.equal(csrf.status(), 400)
  assert.equal((await csrf.json()).Error.Code, 'AntiforgeryRejected')
  record('MW01B-SERVICE-DENIALS', 'Backend denies out-of-scope reads, mismatched accounts and invalid CSRF', {
    outOfScope: { status: denied.status(), code: (await denied.json()).Error.Code },
    wrongAccount: { status: mismatch.status(), code: (await mismatch.json()).Error.Code },
    invalidCsrf: { status: csrf.status(), code: (await csrf.json()).Error.Code },
  })

  await page.getByRole('link', { name: 'Về danh sách đơn' }).click()
  await expect(page.getByText(name('Warehouse A'), { exact: true }).last()).toBeVisible()
  await expect(page.getByText(name('Warehouse B'), { exact: true })).toHaveCount(0)
  const searched = page.waitForResponse(res => res.url().endsWith('/SalesOrder/List') && res.request().postDataJSON().Criteria)
  await page.getByRole('searchbox').fill(name('Customer'))
  assert.equal((await searched).status(), 200)
  await expect(page.locator('.order-card')).toHaveCount(1)
  await page.getByRole('link', { name: 'Tra cứu cho đơn mới' }).click()
  await page.getByRole('button', { name: 'Chọn kho' }).click()
  await page.getByRole('button', { name: name('Warehouse A') }).click()
  await page.getByRole('button', { name: 'Chọn khách hàng' }).click()
  await page.getByRole('searchbox', { name: 'Tìm tên khách hàng' }).fill(name('Customer'))
  await page.getByRole('button', { name: name('Customer') }).click()
  await page.getByRole('button', { name: 'Thêm sản phẩm' }).click()
  await page.getByRole('searchbox', { name: 'Tìm tên sản phẩm' }).fill(run)
  await expect(page.getByRole('button', { name: new RegExp(name('Paper')) })).toBeVisible()
  await expect(page.getByText(name('Paper nonphysical'), { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: new RegExp(name('Paper')) }).click()
  await expect(page.getByText('9999999999999.999999', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
  const selectedCustomer = page.getByRole('button', { name: name('Customer'), exact: true })
  await expect(selectedCustomer).toBeVisible()
  record('MW01B-LOOKUP', 'Search orders and choose current warehouse, customer and a physical product at exact price', {
    filteredOrderResponse: (await searched).status(), selectedWarehouse: name('Warehouse A'),
    selectedCustomer: await selectedCustomer.innerText(),
    physicalProduct: name('Paper'), nonphysicalProductShown: false,
    priceText: await page.getByText('9999999999999.999999', { exact: true }).innerText(),
  })

  const expired = once(input, 'line')
  process.stdout.write('expire\n')
  assert.deepEqual(await expired, ['expired'])
  await refreshSession()
  await expect(page.getByRole('heading', { name: 'Phiên đã hết hạn' })).toBeVisible()
  await expect(selectedCustomer).toHaveCount(0)
  async function recover(index) {
    await page.getByLabel('Tên đăng nhập').fill('mobile-test-' + index)
    await page.getByLabel('Mật khẩu').fill(passwords[index])
    await page.getByRole('button', { name: 'Đăng nhập MyWHMS' }).click()
  }
  await recover(2)
  await expect(page.getByRole('alert')).toHaveText('Hãy dùng tài khoản ban đầu để khôi phục phiên này.')
  await recover(1)
  await expect(page.getByRole('button', { name: name('Customer'), exact: true })).toBeVisible()
  record('MW-AUTH-01', 'Expired ticket hides preview, other-account login is rejected, original account restores preview', {
    advancedTicketClockMinutes: 31, expired: true, otherAccountRejected: true, originalPreviewRestored: true,
  })

  const tab = await context.newPage()
  await tab.goto(root + '/Account/Login?returnUrl=%2Fm%2F')
  await nativeLogin(tab, 2)
  await tab.waitForURL(root + '/m/sales/orders')
  await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
  await expect(selectedCustomer).toHaveCount(0)
  await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
  await expect(page.getByRole('button', { name: 'Chọn kho' })).toBeVisible()
  await expect(selectedCustomer).toHaveCount(0)
  await tab.close()

  const back = await context.newPage()
  await back.goto(root + '/Account/Login?returnUrl=%2Fm%2F')
  await nativeLogin(back, 1)
  await back.waitForURL(root + '/m/sales/orders')
  await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
  await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
  await expect(selectedCustomer).toBeVisible()
  await back.close()
  record('MW-AUTH-02', 'Cross-tab MVC account changes hide the old preview and partition input by account', {
    changeDetected: true, oldPreviewHiddenWhileBlocked: true, oldPreviewHiddenForOtherAccount: true,
    originalPreviewRestoredOnReturn: true,
  })
  await api.get('/Account/SessionStatus?refreshToken=true')
  await api.post('/Account/Login', {
    headers: { 'X-CSRF-TOKEN': (await token(api)).value },
    data: { Username: 'admin', Password: passwords[0] },
  })
  await api.get('/Services/Mobile/V1/Bootstrap')

  await context.setOffline(true)
  const failedCheck = page.waitForEvent('requestfailed', req => req.url().endsWith(bootstrapPath))
  await refreshSession()
  const networkError = (await failedCheck).failure()?.errorText
  assert.match(networkError, /ERR_INTERNET_DISCONNECTED/)
  await expect(page.getByRole('heading', { name: 'Chưa kết nối MyWHMS' })).toBeVisible()
  await expect(selectedCustomer).toHaveCount(0)
  await context.setOffline(false)
  await expect(selectedCustomer).toBeVisible()
  record('MW01B-G03-OFFLINE', 'An actual browser network failure during Bootstrap locks the preview; reconnect restores it', {
    networkError, connectionScreenShown: true, priorPreviewHidden: true, originalPreviewRestored: true,
  })

  const boundBootstrap = () => context.request.get(root + bootstrapPath, {
    headers: { 'X-MyWHMS-Account': String(accounts[1]) },
  })
  async function assertDenied(path) {
    const response = await bound(path, {})
    const code = (await response.json()).Error.Code
    assert(response.status() >= 400 && response.status() < 500)
    assert.equal(code, 'AccessDenied')
    return { status: response.status(), code }
  }

  await setPermissions(accounts[1], readWrite.filter(key => key !== 'MasterData:Read'))
  const catalogContext = await boundBootstrap()
  const catalog = await catalogContext.json()
  assert.equal(catalogContext.status(), 200)
  assert.equal(catalog.Permissions.includes('MasterData:Read'), false)
  assert.equal(catalog.Capabilities.CanReadSalesDrafts, true)
  const customerDenied = await assertDenied('MasterData/Customer/List')
  const productDenied = await assertDenied('MasterData/Product/List')
  await refreshSession()
  await expect(page.getByRole('alert')).toHaveText('Quyền thao tác đã thay đổi')
  await expect(selectedCustomer).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Thêm sản phẩm' })).toHaveCount(0)
  await setPermissions(accounts[1], readWrite)
  await refreshSession()
  await expect(selectedCustomer).toBeVisible()
  record('MW01B-G05-CATALOG-REVOKED', 'Catalog loss hides remembered catalog data and denies direct lookups while Sales read remains', {
    bootstrap: catalogContext.status(), salesRead: catalog.Capabilities.CanReadSalesDrafts,
    catalogRead: false, customerDenied, productDenied, previewLocked: true, restoredAfterGrant: true,
  })

  await setPermissions(accounts[1], ['MasterData:Read'])
  const salesContext = await boundBootstrap()
  const sales = await salesContext.json()
  assert.equal(salesContext.status(), 200)
  assert.equal(sales.Capabilities.CanReadSalesDrafts, false)
  const salesDenied = await assertDenied('Sales/SalesOrder/List')
  await refreshSession()
  await expect(page.getByRole('heading', { name: 'Quyền thao tác đã thay đổi' })).toBeVisible()
  await expect(selectedCustomer).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Tra cứu cho đơn mới' })).toHaveCount(0)
  await setPermissions(accounts[1], readWrite)
  await retry()
  await expect(selectedCustomer).toBeVisible()
  record('MW01B-G05-SALES-REVOKED', 'Sales read loss removes the protected screen and denies direct List', {
    bootstrap: salesContext.status(), salesRead: sales.Capabilities.CanReadSalesDrafts,
    salesDenied, protectedScreenHidden: true, restoredAfterGrant: true,
  })

  await administrative('WarehouseSecurity/UserWarehouseGrant/Delete', { EntityId: grant })
  await refreshSession()
  const scopeLock = page.getByRole('alert')
  await expect(scopeLock).toHaveText('Kho này nằm ngoài phạm vi tài khoản.')
  await expect(page.getByRole('button', { name: name('Warehouse A') })).toHaveCount(0)
  await expect(selectedCustomer).toHaveCount(0)
  record('MW-SCOPE-01', 'Revoking the selected warehouse locks the preview without switching warehouses', {
    alert: await scopeLock.innerText(), revokedWarehouseShown: false, priorPreviewHidden: true,
  })

  const bootstrapRoute = '**' + bootstrapPath
  await page.route(bootstrapRoute, async route => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...await response.json(), SchemaVersion: 2 } })
  })
  await refreshSession()
  await expect(page.getByRole('heading', { name: 'Phiên bản API chưa tương thích' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tra cứu cho đơn mới' })).toHaveCount(0)
  await page.unroute(bootstrapRoute)
  record('MW01B-CONTRACT-MISMATCH', 'An injected unsupported schema locks protected views', {
    profile: 'HTTP response modified through Chromium routing', schemaVersion: 2, protectedScreenHidden: true,
  })

  function setActive(IsActive) {
    return administrative('Administration/User/Update', { EntityId: accounts[1], Entity: { IsActive } })
  }
  await setActive(0)
  try {
    const observed = page.waitForResponse(response => response.url().endsWith(bootstrapPath))
    await retry()
    const inactive = await observed
    assert.equal(inactive.status(), 401)
    assert.equal(inactive.headers()['x-mywhms-session-error'], 'AccountInactive')
    assert.equal((await inactive.json()).Error.Code, 'NotLoggedIn')
    await expect(page.getByRole('heading', { name: 'Tài khoản đang bị vô hiệu hóa' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tra cứu cho đơn mới' })).toHaveCount(0)
    record('MW01B-G03-INACTIVE', 'An inactive principal is identified by the session error header and sees no protected data', {
      httpStatus: inactive.status(), sessionError: inactive.headers()['x-mywhms-session-error'],
      jsonError: (await inactive.json()).Error.Code, inactiveScreenShown: true, protectedScreenHidden: true,
    })
  } finally {
    await setActive(1)
  }
  assert.deepEqual(writes, [])
  assert.deepEqual(runtimeErrors, [])
  record('MW01B-NO-WRITES', 'The mobile journey emits no order mutations or browser page errors', {
    salesOrderWrites: writes.length, pageErrors: runtimeErrors.length,
  })
  writeFileSync(process.env.MW01B_RESULT, JSON.stringify(report, null, 2) + '\n')
} finally {
  input.close()
  await client.close()
  await api.dispose()
}
