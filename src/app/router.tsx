import { lazy } from 'react'
import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import { Root, RouteError, RouteNotFound } from '../routes/root'

export const rootRoute = createRootRoute({
  component: Root, errorComponent: RouteError, notFoundComponent: RouteNotFound,
})

const start = createRoute({
  getParentRoute: () => rootRoute, path: '/',
  beforeLoad: () => { throw redirect({ to: '/sales/orders', replace: true }) },
})

const list = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders', wrapInSuspense: true,
  component: lazy(async () => ({ default: (await import('../routes/sales-orders')).SalesOrdersRoute })),
})
const newDraft = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders/new', wrapInSuspense: true,
  component: lazy(async () => ({ default: (await import('../routes/sales-order-new')).SalesOrderNewRoute })),
})
export const orderDetail = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders/$orderId', wrapInSuspense: true,
  component: lazy(async () => ({ default: (await import('../routes/sales-order-detail')).SalesOrderDetailRoute })),
})

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree: rootRoute.addChildren([start, list, newDraft, orderDetail]),
    basepath: '/m',
    history,
    scrollRestoration: true,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
