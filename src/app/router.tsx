import { lazy } from 'react'
import type { ComponentType } from 'react'
import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import { Root, RouteError, RouteNotFound } from '../routes/root'

export const rootRoute = createRootRoute({
  component: Root, errorComponent: RouteError, notFoundComponent: RouteNotFound,
})

// Keep router preloading without its default reload on a missing module.
function lazyRoute(load: () => Promise<{ default: ComponentType }>) {
  let pending: ReturnType<typeof load> | undefined
  const loadOnce = () => pending ??= load()
  return Object.assign(lazy(loadOnce), { preload: async () => { await loadOnce() } })
}

const start = createRoute({
  getParentRoute: () => rootRoute, path: '/',
  beforeLoad: () => { throw redirect({ to: '/sales/orders', replace: true }) },
})

const list = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders', wrapInSuspense: true,
  component: lazyRoute(async () => ({ default: (await import('../routes/sales-orders')).SalesOrdersRoute })),
})
const newDraft = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders/new', wrapInSuspense: true,
  component: lazyRoute(async () => ({ default: (await import('../routes/sales-order-new')).SalesOrderNewRoute })),
})
export const orderDetail = createRoute({
  getParentRoute: () => rootRoute, path: '/sales/orders/$orderId', wrapInSuspense: true,
  component: lazyRoute(async () => ({ default: (await import('../routes/sales-order-detail')).SalesOrderDetailRoute })),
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
