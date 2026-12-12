import { expect, test } from '@playwright/test'

test('live mode clears account data on account change and ignores an obsolete Sales response', async ({ page }) => {
  let account = '1'
  const bootstrapAccounts: (string | undefined)[] = []
  const serviceAccounts: (string | undefined)[] = []
  const writes: string[] = []
  let releaseRead!: () => void
  const holdRead = new Promise<void>(resolve => { releaseRead = resolve })
  let startedRead!: () => void
  const started = new Promise<void>(resolve => { startedRead = resolve })
  let completedRead!: () => void
  const completed = new Promise<void>(resolve => { completedRead = resolve })

  await page.route('**/Services/Mobile/V1/Bootstrap', async route => {
    const expected = route.request().headers()['x-mywhms-account']
    bootstrapAccounts.push(expected)
    if (expected && expected !== account) {
      await route.fulfill({ status: 409, json: { Error: { Code: 'AccountChanged' } } })
      return
    }
    await route.fulfill({
      headers: { 'Set-Cookie': 'CSRF-TOKEN=fixture-' + account + '; Path=/' },
      json: {
        SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: account,
        Username: 'fixture', DisplayName: 'Fixture',
        Permissions: ['Warehouse:View', 'MasterData:Read'],
        Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: true, CanUpdateSalesDraft: true },
        Warehouses: [{ Id: Number(account), Name: 'Kho ' + account }],
        IssuedUtc: null, ExpiresUtc: null,
      },
    })
  })
  await page.route('**/Services/Sales/SalesOrder/*', async route => {
    const request = route.request()
    const sent = request.headers()['x-mywhms-account']
    serviceAccounts.push(sent)
    if (!request.url().endsWith('/List')) writes.push(request.url())
    expect(request.headers()['x-csrf-token']).toBe('fixture-' + sent)
    const delayed = sent === '1' && request.postDataJSON().Criteria
    if (delayed) {
      startedRead()
      await holdRead
    }
    await route.fulfill({
      json: { TotalCount: 1, Entities: [{
        Id: '9007199254740993', Revision: '1', Number: 'SO-' + sent,
        State: 1, WarehouseId: Number(sent), WarehouseName: 'Kho ' + sent,
        CustomerId: 10, CustomerName: 'Khách ' + sent, OrderDate: '2026-12-12T00:00:00',
      }] },
    }).catch(error => {
      if (sent !== '1' || account === '1') throw error
    }).finally(() => {
      if (delayed) completedRead()
    })
  })
  try {
    await page.goto('/m/')
    await expect(page.getByText('Khách 1')).toBeVisible()
    await expect(page.getByText('Dữ liệu mô phỏng')).toHaveCount(0)
    await page.getByRole('searchbox').fill('search sent under account 1')
    await started
    account = '2'
    await page.evaluate(() => {
      const channel = new BroadcastChannel('MyWHMS.Session')
      channel.postMessage('changed')
      channel.close()
    })
    await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
    await expect(page.getByText('Khách 1')).toHaveCount(0)
    await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
    await expect(page.getByText('Khách 2')).toBeVisible()
    releaseRead()
    await completed
    await expect(page.getByText('Khách 1')).toHaveCount(0)
    expect(bootstrapAccounts).toEqual([undefined, '1', undefined])
    const firstNewAccountRead = serviceAccounts.indexOf('2')
    expect(firstNewAccountRead).toBeGreaterThanOrEqual(2)
    expect(serviceAccounts.slice(0, firstNewAccountRead)).not.toContain(undefined)
    expect(new Set(serviceAccounts.slice(firstNewAccountRead))).toEqual(new Set(['2']))
    await page.getByRole('link', { name: 'Tạo đơn nháp' }).click()
    await expect(page.getByRole('heading', { name: 'Tạo đơn nháp' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeVisible()
    expect(writes).toEqual([])
  } finally {
    releaseRead()
  }
})

test('renders one consistent revision after revalidating a cached live order', async ({ page }) => {
  const id = '9007199254740993'
  const firstOrder = {
    Id: id, Revision: '9007199254740995', Number: 'SO-42', State: 1,
    WarehouseId: 1, WarehouseName: 'Kho trước', CustomerId: 1, CustomerName: 'Khách trước',
    OrderDate: '2026-12-10T00:00:00',
  }
  const firstLine = {
    LineId: '1', ProductId: 1, ProductName: 'Hàng trước', UnitMeasureId: 1, UnitName: 'Cái',
    Quantity: '0.125000', UnitPrice: '9999999999999.999999',
  }
  const nextOrder = {
    ...firstOrder, Revision: '9007199254740996', State: 2,
    WarehouseId: 2, WarehouseName: 'Kho hiện tại', CustomerId: 2, CustomerName: 'Khách hiện tại',
    OrderDate: '2026-12-11T00:00:00', TaxId: 4, Total: '864.197523',
  }
  const nextLine = {
    ...firstLine, ProductId: 2, ProductName: 'Hàng hiện tại', UnitMeasureId: 2, UnitName: 'Hộp',
    Quantity: '7.000001', UnitPrice: '123.456771',
  }
  let revalidate = false
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/Services/Mobile/V1/Bootstrap', route => route.fulfill({
    headers: { 'Set-Cookie': 'CSRF-TOKEN=fixture-current; Path=/' },
    json: {
      SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: '1',
      Username: 'fixture', DisplayName: 'Fixture', Permissions: ['Warehouse:View'],
      Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: false, CanUpdateSalesDraft: true },
      Warehouses: [{ Id: 1, Name: firstOrder.WarehouseName }, { Id: 2, Name: nextOrder.WarehouseName }],
      IssuedUtc: null, ExpiresUtc: null,
    },
  }))
  await page.route('**/Services/Sales/SalesOrder/List', route => route.fulfill({
    json: { Entities: [firstOrder], TotalCount: 1 },
  }))
  await page.route('**/Services/Sales/SalesOrder/Retrieve', async route => {
    expect(route.request().postDataJSON()).toEqual({ Id: id })
    if (revalidate) await held
    await route.fulfill({
      json: {
        Entity: revalidate ? nextOrder : firstOrder, Lines: [revalidate ? nextLine : firstLine],
        HasOpenDeliveries: false,
      },
    }).catch(error => {
      if (!route.request().failure()) throw error
    })
  })

  try {
    const start = Date.parse('2026-12-12T08:00:00Z')
    await page.clock.setFixedTime(start)
    await page.goto('/m/sales/orders/' + id)
    await expect(page.getByText(firstLine.ProductName, { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Về danh sách đơn' }).click()
    await expect(page.getByRole('heading', { name: 'Đơn bán hàng' })).toBeVisible()
    await page.clock.setFixedTime(start + 30_000)
    revalidate = true
    const refresh = page.waitForRequest(req => req.url().endsWith('/SalesOrder/Retrieve'))
    await page.getByRole('link', { name: /SO-42/ }).click()
    await refresh
    await expect(page.getByText(firstLine.ProductName, { exact: true })).toBeVisible()
    await expect(page.getByText('Chưa chốt', { exact: true })).toBeVisible()
    release()
    await expect(page.getByText(nextOrder.Total, { exact: true })).toBeVisible()
    await expect(page.getByText('Đã xác nhận', { exact: true })).toBeVisible()
    for (const value of [nextOrder.WarehouseName, nextOrder.CustomerName, '2026-12-11',
      nextLine.ProductName, nextLine.UnitName, nextLine.Quantity, nextLine.UnitPrice]) {
      await expect(page.getByText(value, { exact: true })).toBeVisible()
    }
    for (const value of [firstOrder.WarehouseName, firstOrder.CustomerName,
      firstLine.ProductName, firstLine.UnitName, firstLine.Quantity, firstLine.UnitPrice, 'Chưa chốt']) {
      await expect(page.getByText(value, { exact: true })).toHaveCount(0)
    }
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
  } finally {
    release()
  }
})

for (const mode of ['dirty', 'conflict', 'unknown'] as const) {
  test(`recovers a ${mode} local Draft when the live order becomes read only`, async ({ page }) => {
    const id = '9007199254740993'
    const initial = {
      Id: id, Revision: '5', Number: 'SO-51', State: 1,
      WarehouseId: 1, WarehouseName: 'Kho đơn hiện tại', CustomerId: 10, CustomerName: 'Khách thử',
      OrderDate: '2026-12-12T00:00:00',
    }
    const line = {
      LineId: '1', ProductId: 11, ProductName: 'Sản phẩm thử', UnitMeasureId: 2, UnitName: 'Cái',
      Quantity: '1.000000', UnitPrice: '9999999999999.999999',
    }
    const originalWarehouse = { Id: 1, Name: initial.WarehouseName }
    const selectedWarehouse = { Id: 2, Name: 'Kho của bản nhập' }
    let currentWarehouseAllowed = true
    let selectedWarehouseAllowed = true
    let canUpdate = true
    let canReadCatalog = true
    let account = '1'
    let readOnly = false
    const writes: unknown[] = []
    await page.route('**/Services/Mobile/V1/Bootstrap', route => {
      const expected = route.request().headers()['x-mywhms-account']
      if (expected && expected !== account) {
        return route.fulfill({ status: 409, json: { Error: { Code: 'AccountChanged' } } })
      }
      return route.fulfill({
        headers: { 'Set-Cookie': 'CSRF-TOKEN=fixture-recovery; Path=/' },
        json: {
          SchemaVersion: 1, ApiContractVersion: 'mobile-v1', UserId: account,
          Username: 'fixture', DisplayName: 'Fixture',
          Permissions: canReadCatalog ? ['Warehouse:View', 'MasterData:Read'] : ['Warehouse:View'],
          Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: false, CanUpdateSalesDraft: canUpdate },
          Warehouses: [
            ...(currentWarehouseAllowed ? [originalWarehouse] : []),
            ...(selectedWarehouseAllowed ? [selectedWarehouse] : []),
          ],
          IssuedUtc: null, ExpiresUtc: null,
        },
      })
    })
    await page.route('**/Services/MasterData/Product/List', route => route.fulfill({
      json: { Entities: [{ Id: 11, Physical: true, BaseUnitMeasureId: 2 }], TotalCount: 1 },
    }))
    await page.route('**/Services/Sales/SalesOrder/*', route => {
      const path = route.request().url()
      if (path.endsWith('/Retrieve')) {
        if (!currentWarehouseAllowed) {
          return route.fulfill({ status: 400, json: { Error: { Code: 'DocumentUnavailable' } } })
        }
        return route.fulfill({
          json: {
            Entity: readOnly ? { ...initial, Revision: '6', State: 2 } : initial,
            Lines: [line], HasOpenDeliveries: false,
          },
        })
      }
      expect(path).toMatch(/\/(Create|Update)$/)
      writes.push(route.request().postDataJSON())
      if (mode === 'unknown') return route.abort('connectionreset')
      return route.fulfill({ status: 400, json: { Error: { Code: 'SalesOrderRevisionConflict' } } })
    })

    const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('online')))
    const save = page.getByRole('button', { name: 'Lưu nháp', exact: true })
    const recovery = page.getByRole('region', { name: 'Bản nhập trong tab' })
    const current = page.getByText('Đã xác nhận', { exact: true })
    const status = {
      dirty: undefined,
      conflict: 'Xung đột phiên bản',
      unknown: 'Chưa rõ kết quả lưu',
    }[mode]
    const quantity = '7,654321'

    await page.goto('/m/sales/orders/' + id)
    await expect(save).toBeEnabled()
    await page.getByRole('button', { name: originalWarehouse.Name }).click()
    await page.getByRole('dialog').getByRole('button', { name: selectedWarehouse.Name }).click()
    await page.getByRole('button', { name: 'Sửa ' + line.ProductName }).click()
    await page.getByLabel('Số lượng').fill(quantity)
    await page.getByRole('button', { name: 'Đóng bảng' }).click()
    await expect(page.getByText(quantity, { exact: true })).toBeVisible()
    if (mode !== 'dirty') {
      await save.click()
      await expect(save).toBeDisabled()
      await expect(page.getByRole('button', { name: 'Xem bản hiện tại' })).toBeVisible()
      expect(writes).toHaveLength(1)
    }
    const originalWriteCount = writes.length
    readOnly = true
    await refresh()
    await expect(current).toBeVisible()
    await expect(save).toHaveCount(0)
    await expect(recovery).toBeVisible()
    if (status) await expect(recovery.getByText(status, { exact: true })).toBeVisible()

    async function openRecovery() {
      await recovery.getByText('Xem nội dung đã nhập', { exact: true }).click()
      await expect(recovery.getByText(quantity, { exact: true })).toBeVisible()
      await expect(recovery.getByText(selectedWarehouse.Name, { exact: true })).toBeVisible()
      await expect(page.getByText(line.Quantity, { exact: true })).toBeVisible()
    }
    await openRecovery()

    if (mode === 'dirty') {
      for (const setAllowed of [
        (allowed: boolean) => { canUpdate = allowed },
        (allowed: boolean) => { canReadCatalog = allowed },
        (allowed: boolean) => { selectedWarehouseAllowed = allowed },
        (allowed: boolean) => { currentWarehouseAllowed = allowed },
      ]) {
        setAllowed(false)
        await refresh()
        await expect(recovery).toHaveCount(0)
        await expect(page.getByText(quantity, { exact: true })).toHaveCount(0)
        await expect(save).toHaveCount(0)
        setAllowed(true)
        await refresh()
        await expect(current).toBeVisible()
        await openRecovery()
      }
      async function switchAccount(next: string) {
        account = next
        await refresh()
        await expect(page.getByRole('heading', { name: 'Tài khoản đã thay đổi' })).toBeVisible()
        await page.getByRole('button', { name: 'Tiếp tục với tài khoản hiện tại' }).click()
        await expect(current).toBeVisible()
      }
      await switchAccount('2')
      await expect(recovery).toHaveCount(0)
      await expect(page.getByText(quantity, { exact: true })).toHaveCount(0)
      await switchAccount('1')
      await openRecovery()
    }

    await recovery.getByRole('button', { name: 'Bỏ bản nhập' }).click()
    await page.getByRole('button', { name: 'Giữ bản nhập' }).click()
    await expect(recovery.getByText(quantity, { exact: true })).toBeVisible()
    await recovery.getByRole('button', { name: 'Bỏ bản nhập' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Bỏ bản nhập' }).click()
    await expect(recovery).toHaveCount(0)
    await refresh()
    await expect(current).toBeVisible()
    await expect(recovery).toHaveCount(0)
    expect(writes).toHaveLength(originalWriteCount)

    if (mode === 'unknown') {
      readOnly = false
      await refresh()
      await expect(save).toBeDisabled()
      await expect(page.getByText('Chưa rõ kết quả lưu', { exact: true })).toBeVisible()
      await expect(page.getByText(quantity, { exact: true })).toHaveCount(0)
      expect(writes).toHaveLength(originalWriteCount)
    }
  })
}
