import { expect, test } from '@playwright/test'
import type { BrowserContext, Page } from '@playwright/test'

const id = '9007199254740993'
const originalRevision = '9007199254740999'
const nextRevision = '9007199254741000'
const newOrder = '/m/sales/orders/new'
const existingOrder = '/m/sales/orders/' + id
const stored = 'Đã giữ bản nhập trên thiết bị trong 24 giờ.'
const unknown = 'Chưa rõ kết quả lưu'
const warehouseName = 'Kho tổng hợp A'
const customerName = 'Khách thử MW03'
const productName = 'Hàng thử MW03'
const originalDate = '2026-12-10'
const editedDate = '2026-12-11'

async function fixture(context: BrowserContext) {
  const state = { account: 'A', warehouse: true, canEdit: true, online: true, revision: originalRevision, orderState: 1,
    saveOutcome: 'ack' as 'ack' | 'lost' }
  const writes: { action: string; body: unknown }[] = []
  const line = { LineId: '9223372036854775806', ProductId: 3, ProductName: productName,
    UnitMeasureId: 4, UnitName: 'Cái', Quantity: '0.123456', UnitPrice: '9999999999999.999999' }
  await context.route('**/Services/Mobile/V1/Bootstrap', route => {
    if (!state.online) return route.fulfill({ status: 503, json: {} })
    return route.fulfill({ headers: { 'Set-Cookie': 'CSRF-TOKEN=fixture-mw03; Path=/' }, json: {
      SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: state.account, Username: 'fixture', DisplayName: 'Fixture',
      Permissions: state.canEdit ? ['Warehouse:View', 'MasterData:Read'] : ['Warehouse:View'],
      Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: state.canEdit, CanUpdateSalesDraft: state.canEdit },
      Warehouses: state.warehouse ? [{ Id: 1, Name: warehouseName }] : [{ Id: 2, Name: 'Kho tổng hợp B' }],
      IssuedUtc: null, ExpiresUtc: null,
    } })
  })
  await context.route('**/Services/MasterData/Customer/List', route => route.fulfill({ json: {
    Entities: [{ Id: 2, Number: 'MW03', Name: customerName }], TotalCount: 1,
  } }))
  await context.route('**/Services/MasterData/Product/List', route => route.fulfill({ json: {
    Entities: [{ Id: 3, Number: 'MW03P', Name: productName, Physical: true, BaseUnitMeasureId: 4, BaseUnitMeasureName: 'Cái',
      UnitPriceText: line.UnitPrice }], TotalCount: 1,
  } }))
  await context.route('**/Services/Sales/SalesOrder/*', route => {
    const request = route.request()
    const action = request.url().split('/').at(-1)!
    if (action === 'Retrieve') {
      return route.fulfill({ json: {
        Entity: { Id: id, Number: 'SO-MW03', Revision: state.revision, State: state.orderState, WarehouseId: 1,
          WarehouseName: warehouseName, CustomerId: 2, CustomerName: customerName, OrderDate: originalDate + 'T00:00:00' },
        Lines: [line], HasOpenDeliveries: false,
      } })
    }
    writes.push({ action, body: request.postDataJSON() })
    if (state.saveOutcome === 'lost') return route.abort('connectionreset')
    if (action === 'Update') state.revision = (BigInt(state.revision) + 1n).toString()
    return route.fulfill({ json: { Id: id, Revision: action === 'Create' ? '1' : state.revision, State: 1 } })
  })
  return { state, writes }
}

const date = (page: Page) => page.locator('input[type=date]')
const save = (page: Page) => page.getByRole('button', { name: 'Lưu nháp', exact: true })
const editLine = (page: Page) => page.getByRole('button', { name: 'Sửa ' + productName })
const inDialog = (page: Page, name: string) => page.getByRole('dialog').getByRole('button', { name, exact: true })

async function fillNewDraft(page: Page) {
  await page.getByRole('button', { name: 'Chọn kho' }).click()
  await inDialog(page, warehouseName).click()
  await page.getByRole('button', { name: 'Chọn khách hàng' }).click()
  await inDialog(page, customerName).click()
  await page.getByRole('button', { name: 'Thêm sản phẩm' }).click()
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(productName) }).click()
  await date(page).fill(editedDate)
  await expect(page.getByText(stored)).toBeVisible()
}

async function verifyLocalDate(page: Page) {
  await date(page).fill(editedDate)
  await expect(page.getByText(stored)).toBeVisible()
}

test('restores incomplete input after closing the tab and binds restore to account, permission and warehouse', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  await page.goto(newOrder)
  await fillNewDraft(page)
  await editLine(page).click()
  await page.getByLabel('Số lượng').fill('')
  await page.getByRole('button', { name: 'Đóng bảng' }).click()
  await expect(page.getByText(stored)).toBeVisible()
  await page.close()
  const reopened = await context.newPage()
  await reopened.goto(newOrder)
  await expect(date(reopened)).toHaveValue(editedDate)
  await editLine(reopened).click()
  await expect(reopened.getByLabel('Số lượng')).toHaveValue('')
  await expect(reopened.getByLabel('Đơn giá')).toHaveValue('9999999999999.999999')
  await reopened.getByRole('button', { name: 'Đóng bảng' }).click()

  state.account = 'B'
  await reopened.reload()
  await expect(save(reopened)).toBeEnabled()
  await expect(reopened.getByText(customerName)).toHaveCount(0)
  await expect(editLine(reopened)).toHaveCount(0)
  state.account = 'A'
  state.warehouse = false
  await reopened.reload()
  await expect(reopened.getByRole('alert')).toContainText(/kho/i)
  await expect(reopened.getByText(customerName)).toHaveCount(0)
  state.warehouse = true
  state.canEdit = false
  await reopened.reload()
  await expect(reopened.getByRole('alert')).toBeVisible()
  await expect(reopened.getByText(customerName)).toHaveCount(0)
  state.canEdit = true
  await reopened.reload()
  await expect(date(reopened)).toHaveValue(editedDate)
  expect(writes).toEqual([])
})

test('compares saved revision before accepting a recovered edit', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  await page.goto(existingOrder)
  await verifyLocalDate(page)
  state.revision = nextRevision
  await page.reload()
  await expect(date(page)).toHaveValue(editedDate)
  await expect(save(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Xem bản hiện tại' }).click()
  const compare = page.getByRole('dialog')
  await expect(compare.getByText(new RegExp(nextRevision))).toBeVisible()
  await compare.getByRole('button', { name: /dùng bản hiện tại/i }).click()
  await inDialog(page, 'Bỏ bản nhập').click()
  await expect(date(page)).toHaveValue(originalDate)
  await expect(save(page)).toBeEnabled()
  await page.reload()
  await expect(date(page)).toHaveValue(originalDate)
  expect(writes).toEqual([])
})

test('keeps an unknown Create locked after reload, discard and payload expiry', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  state.saveOutcome = 'lost'
  await page.goto(newOrder)
  await fillNewDraft(page)
  await save(page).click()
  await expect(page.getByText(unknown, { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText(unknown, { exact: true })).toBeVisible()
  await expect(date(page)).toHaveValue(editedDate)
  await page.getByRole('button', { name: 'Bỏ bản nhập' }).click()
  await inDialog(page, 'Bỏ bản nhập').click()
  await expect(editLine(page)).toHaveCount(0)
  await page.clock.setFixedTime(Date.now() + 25 * 60 * 60 * 1000)
  await page.reload()
  await expect(page.getByText(unknown, { exact: true })).toBeVisible()
  await expect(save(page)).toBeDisabled()
  expect(writes.map(write => write.action)).toEqual(['Create'])
})

test('expires draft input, keeps an unresolved Update revision and never writes on reconnect', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  state.saveOutcome = 'lost'
  await page.goto(existingOrder)
  await verifyLocalDate(page)
  await save(page).click()
  await expect(page.getByText(unknown, { exact: true })).toBeVisible()
  state.online = false
  await page.reload()
  await expect(date(page)).toHaveCount(0)
  state.online = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(date(page)).toHaveValue(editedDate)
  await page.clock.setFixedTime(Date.now() + 25 * 60 * 60 * 1000)
  await page.reload()
  await expect(date(page)).toHaveValue(originalDate)
  await expect(save(page)).toBeDisabled()
  await expect(page.getByText(unknown, { exact: true })).toBeVisible()
  expect(writes).toEqual([{ action: 'Update', body: expect.objectContaining({ Id: id, Revision: originalRevision,
    Lines: [expect.objectContaining({ LineId: '9223372036854775806', Quantity: '0.123456', UnitPrice: '9999999999999.999999' })],
  }) }])
})

test('an old tab cannot recreate input after a valid ACK clears the slot', async ({ context, page }) => {
  const { writes } = await fixture(context)
  await page.goto(existingOrder)
  await expect(save(page)).toBeEnabled()
  const oldTab = await context.newPage()
  await oldTab.goto(existingOrder)
  await expect(save(oldTab)).toBeEnabled()
  await verifyLocalDate(page)
  await save(page).click()
  await expect(page.getByText('Đã lưu đơn nháp')).toBeVisible()
  await date(oldTab).fill('2026-12-13')
  await expect(oldTab.getByRole('alert')).toContainText('Bản nhập đã đổi ở tab khác')
  await expect(save(oldTab)).toBeDisabled()
  await oldTab.reload()
  await expect(date(oldTab)).toHaveValue(originalDate)
  await expect(oldTab.getByText(stored)).toHaveCount(0)
  expect(writes.map(write => write.action)).toEqual(['Update'])
})

test('an unsupported storage record fails closed before an order write', async ({ context, page }) => {
  const { writes } = await fixture(context)
  await page.goto(existingOrder)
  await expect(save(page)).toBeEnabled()
  await page.evaluate(async draftId => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('MyWHMS.MobileWeb.Drafts')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction('drafts', 'readwrite')
        transaction.objectStore('drafts').put({ version: 99 }, JSON.stringify(['A', draftId]))
        transaction.oncomplete = () => { db.close(); resolve() }
        transaction.onabort = () => { db.close(); reject(transaction.error) }
      }
    })
  }, id)
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Không thể kiểm tra hoặc giữ bản nhập trên thiết bị')
  await expect(save(page)).toBeDisabled()
  expect(writes).toEqual([])
})

test('shows retained input for a now read-only order and can discard it', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  await page.goto(existingOrder)
  await verifyLocalDate(page)
  state.orderState = 2
  state.revision = nextRevision
  await page.reload()
  const recovery = page.getByRole('region', { name: 'Bản nhập trên thiết bị' })
  await recovery.getByText('Xem nội dung đã nhập').click()
  await expect(recovery.getByText(editedDate)).toBeVisible()
  await expect(save(page)).toHaveCount(0)
  await recovery.getByRole('button', { name: 'Bỏ bản nhập' }).click()
  await inDialog(page, 'Bỏ bản nhập').click()
  await expect(recovery).toHaveCount(0)
  await page.reload()
  await expect(recovery).toHaveCount(0)
  expect(writes).toEqual([])
})

test('an obsolete account cannot restore after a delayed IndexedDB open', async ({ context, page }) => {
  const { state, writes } = await fixture(context)
  await page.goto(newOrder)
  await fillNewDraft(page)

  const delayed = await context.newPage()
  await delayed.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (name, version) => {
      const request = open(name, version)
      Object.defineProperty(request, 'onsuccess', { set(handler: () => void) {
        request.addEventListener('success', () => {
          document.body.dataset.recoveryWaiting = 'true'
          window.addEventListener('release-draft-read', handler, { once: true })
        })
      } })
      return request
    }
  })
  await delayed.goto(newOrder)
  await expect(delayed.locator('body')).toHaveAttribute('data-recovery-waiting', 'true')
  state.account = 'B'
  await delayed.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(delayed.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
  await delayed.evaluate(() => window.dispatchEvent(new Event('release-draft-read')))
  await expect(delayed.getByText(customerName)).toHaveCount(0)
  await delayed.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
  await expect(save(delayed)).toBeEnabled()
  await expect(delayed.getByText(customerName)).toHaveCount(0)
  expect(writes).toEqual([])
})
