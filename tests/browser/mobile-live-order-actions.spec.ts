import { expect, test } from '@playwright/test'
import type { Page, Route } from '@playwright/test'

const id = '9007199254740993'
const firstRevision = '9007199254740995'
const nextRevision = '9007199254740996'
const detail = '/m/sales/orders/' + id
const summary = {
  Id: id, Revision: firstRevision, Number: 'MW02-01', State: 1,
  WarehouseId: 1, WarehouseName: 'Kho thử', CustomerId: 2, CustomerName: 'Khách thử', OrderDate: '2026-12-12',
}

async function fixture(page: Page, command: (route: Route) => Promise<void>) {
  const state = { account: '42', order: summary, deliveries: false, failRetrieve: false }
  const writes: unknown[] = []
  await page.route('**/Services/Mobile/V1/Bootstrap', route => {
    const expected = route.request().headers()['x-mywhms-account']
    if (expected && expected !== state.account) return route.fulfill({ status: 409, json: { Error: { Code: 'AccountChanged' } } })
    return route.fulfill({ headers: { 'Set-Cookie': 'CSRF-TOKEN=order-action-fixture; Path=/' }, json: {
      SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: state.account, Username: 'tester', DisplayName: 'Test',
      Permissions: ['MasterData:Read', 'Warehouse:View', 'Warehouse:Confirm', 'Warehouse:Cancel', 'Warehouse:Close'],
      Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: true, CanUpdateSalesDraft: true },
      Warehouses: [{ Id: 1, Name: 'Kho thử' }], IssuedUtc: null, ExpiresUtc: null,
    } })
  })
  await page.route('**/Services/MasterData/Product/List', route => route.fulfill({
    json: { Entities: [{ Id: 11, Physical: true, BaseUnitMeasureId: 2 }], TotalCount: 1 },
  }))
  await page.route('**/Services/Sales/SalesOrder/*', async route => {
    const action = new URL(route.request().url()).pathname.split('/').at(-1)
    if (action === 'List') return route.fulfill({ json: { Entities: [state.order], TotalCount: 1 } })
    if (action === 'Retrieve') {
      if (state.failRetrieve) return route.fulfill({ status: 502 })
      return route.fulfill({ json: {
        Entity: state.order, HasOpenDeliveries: state.deliveries,
        Lines: [{ LineId: '1', ProductId: 11, ProductName: 'Hàng thử', UnitMeasureId: 2, UnitName: 'Cái',
          Quantity: '1.000000', UnitPrice: '9.000000' }],
      } })
    }
    writes.push(route.request().postDataJSON())
    await command(route)
  })
  return { state, writes }
}

test('a lifecycle command acts on a saved revision and is never queued while offline', async ({ page, context }) => {
  const { writes } = await fixture(page, route => route.abort())
  await page.goto(detail)
  const actions = page.getByRole('region', { name: 'Thao tác đơn' })
  const confirm = actions.getByRole('button', { name: 'Xác nhận đơn' })
  await confirm.click()
  await page.getByRole('button', { name: 'Quay lại đơn' }).click()
  expect(writes).toEqual([])

  await confirm.click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await expect(actions.getByRole('alert')).toContainText('Đang ngoại tuyến')
  await context.setOffline(false)
  await expect(confirm).toBeEnabled()
  expect(writes).toEqual([])

  await page.getByRole('button', { name: 'Sửa Hàng thử' }).click()
  await page.getByLabel('Số lượng').fill('2')
  await page.getByRole('button', { name: 'Đóng bảng' }).click()
  await expect(confirm).toBeDisabled()
  await expect(actions.getByRole('button', { name: 'Hủy đơn' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
  expect(writes).toEqual([])
})

test('an invalid ACK locks all writes until an explicit Retrieve shows a newer revision', async ({ page }) => {
  const { state, writes } = await fixture(page, route => route.fulfill({ json: { Id: id, Revision: nextRevision, State: 4 } }))
  await page.goto(detail)
  await page.getByRole('button', { name: 'Xác nhận đơn' }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  const unknown = page.getByText('Chưa rõ kết quả thao tác')
  await expect(unknown).toBeVisible()
  expect(writes).toEqual([{ Id: id, Revision: firstRevision }])
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
  await page.getByRole('button', { name: 'Xem bản hiện tại' }).click()
  await expect(unknown).toBeVisible()
  await page.getByRole('link', { name: 'Về danh sách đơn' }).click()
  await page.getByRole('link', { name: /MW02-01/ }).click()
  await expect(unknown).toBeVisible()
  state.order = { ...summary, Revision: nextRevision, State: 2 }
  await page.getByRole('button', { name: 'Xem bản hiện tại' }).click()
  await expect(page.getByText('Đã xác nhận', { exact: true })).toBeVisible()
  await expect(unknown).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Đóng đơn' })).toBeEnabled()
  await expect(page.getByText('Đã thực hiện thao tác')).toHaveCount(0)
  expect(writes).toHaveLength(1)
})

test('a late ACK cannot become success or share the outcome lock after an account switch', async ({ page }) => {
  let deliverAck!: () => void
  const delay = new Promise<void>(resolve => { deliverAck = resolve })
  const { state, writes } = await fixture(page, async route => {
    await delay
    await route.fulfill({ json: { Id: id, Revision: nextRevision, State: 2 } })
  })
  await page.goto(detail)
  await page.getByRole('button', { name: 'Xác nhận đơn' }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await expect.poll(() => writes.length).toBe(1)
  const switchAccount = async (account: string) => {
    state.account = account
    await page.evaluate(() => globalThis.dispatchEvent(new Event('online')))
    await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
    await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
    await expect(page.getByRole('heading', { name: 'Đơn MW02-01' })).toBeVisible()
  }
  try {
    await switchAccount('43')
    const response = page.waitForResponse('**/Services/Sales/SalesOrder/Confirm')
    deliverAck()
    await response
    await expect(page.getByRole('button', { name: 'Xác nhận đơn' })).toBeEnabled()
    await expect(page.getByText('Đã thực hiện thao tác')).toHaveCount(0)
    await switchAccount('42')
    await expect(page.getByText('Chưa rõ kết quả thao tác')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
    expect(writes).toHaveLength(1)
  } finally {
    deliverAck()
  }
})

test('a definite Confirm rejection keeps the same draft editable and allows an explicit Cancel', async ({ page }) => {
  const { state, writes } = await fixture(page, route => {
    if (route.request().url().endsWith('/Confirm')) {
      return route.fulfill({ status: 400, json: { Error: { Code: 'ProductNotPhysical' } } })
    }
    state.order = { ...summary, Revision: nextRevision, State: 4 }
    return route.fulfill({ json: { Id: id, Revision: nextRevision, State: 4 } })
  })
  await page.goto(detail)
  const actions = page.getByRole('region', { name: 'Thao tác đơn' })
  const confirm = async (label: string) => {
    await actions.getByRole('button', { name: label }).click()
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  }
  await confirm('Xác nhận đơn')
  await expect(actions.getByRole('alert')).toContainText('Đơn có sản phẩm phi vật lý')
  await expect(page.getByText('Chưa rõ kết quả thao tác')).toHaveCount(0)
  await expect(page.getByText('Đã thực hiện thao tác')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled()
  expect(writes).toEqual([{ Id: id, Revision: firstRevision }])

  await confirm('Hủy đơn')
  await expect(page.getByText('Đã hủy', { exact: true })).toBeVisible()
  expect(writes).toEqual([{ Id: id, Revision: firstRevision }, { Id: id, Revision: firstRevision }])
})

test('a delivery that opens after Retrieve blocks both finish actions until a fresh clear Retrieve', async ({ page }) => {
  const { state, writes } = await fixture(page, route => {
    if (state.deliveries) {
      return route.fulfill({ status: 400, json: { Error: { Code: 'SalesOrderPendingDeliveries' } } })
    }
    state.order = { ...summary, Revision: nextRevision, State: 3 }
    return route.fulfill({ json: { Id: id, Revision: nextRevision, State: 3 } })
  })
  state.order = { ...summary, State: 2 }
  await page.goto(detail)
  const actions = page.getByRole('region', { name: 'Thao tác đơn' })
  const close = actions.getByRole('button', { name: 'Đóng đơn' })
  const cancel = actions.getByRole('button', { name: 'Hủy đơn' })
  const review = actions.getByRole('button', { name: 'Xem bản hiện tại' })
  const continueAction = page.getByRole('button', { name: 'Tiếp tục', exact: true })
  await expect(cancel).toBeEnabled()
  await close.click()
  state.deliveries = true
  await continueAction.click()
  await expect(actions.getByRole('alert')).toContainText('phiếu giao đang mở')
  await expect(close).toBeDisabled()
  await expect(cancel).toBeDisabled()
  expect(writes).toHaveLength(1)

  await page.getByRole('link', { name: 'Về danh sách đơn' }).click()
  await page.getByRole('link', { name: /MW02-01/ }).click()
  await expect(actions.getByRole('alert')).toContainText('phiếu giao đang mở')
  state.failRetrieve = true
  await review.click()
  await expect(page.getByText('Không tải được dữ liệu', { exact: true })).toBeVisible()
  await expect(close).toBeDisabled()
  await expect(cancel).toBeDisabled()
  state.failRetrieve = false
  await review.click()
  await expect(review).toBeEnabled()
  await expect(page.getByText('Không tải được dữ liệu', { exact: true })).toHaveCount(0)
  await expect(close).toBeDisabled()
  await expect(cancel).toBeDisabled()
  expect(writes).toHaveLength(1)

  state.deliveries = false
  await review.click()
  await expect(close).toBeEnabled()
  await expect(cancel).toBeEnabled()
  expect(writes).toHaveLength(1)
  await close.click()
  await continueAction.click()
  await expect(page.getByText('Đã đóng', { exact: true })).toBeVisible()
  expect(writes).toEqual([{ Id: id, Revision: firstRevision }, { Id: id, Revision: firstRevision }])
})
