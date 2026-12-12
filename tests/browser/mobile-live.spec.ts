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
    await page.getByRole('link', { name: 'Tra cứu cho đơn mới' }).click()
    await expect(page.getByRole('heading', { name: 'Tra cứu cho đơn mới' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
    expect(writes).toEqual([])
  } finally {
    releaseRead()
  }
})
