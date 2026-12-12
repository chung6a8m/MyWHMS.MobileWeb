import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import { createMemoryHistory } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { createMockGateway } from '../../src/mocks/gateway'
import { App } from '../../src/app/App'
import { createAppRouter } from '../../src/app/router'

function open(path: string, demo: boolean) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }))
  render(<StrictMode><App router={router} {...(demo ? createMockGateway(0) : undefined)} /></StrictMode>)
  return router
}

describe('app shell', () => {
  it('renders the new order route under the mobile base with a visible demo label', async () => {
    open('/m/sales/orders/new', true)
    expect(await screen.findByRole('heading', { name: 'Tạo đơn nháp' })).toBeTruthy()
    expect(screen.getByText('Dữ liệu mô phỏng')).toBeTruthy()
  })

  it('keeps the long ID in the router match', async () => {
    const router = open('/m/sales/orders/9007199254740993', true)
    expect(await screen.findByRole('heading', { name: 'Đơn BH-1042' })).toBeTruthy()
    expect(router.state.matches.at(-1)?.params).toMatchObject({ orderId: '9007199254740993' })
  })

  it('shows a closed live shell without fixtures', async () => {
    open('/m/sales/orders/new', false)
    expect(await screen.findByRole('heading', { name: 'Chưa kết nối MyWHMS' })).toBeTruthy()
    expect(screen.queryByText('Dữ liệu mô phỏng')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
  })
})
