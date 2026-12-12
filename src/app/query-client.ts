import { QueryClient } from '@tanstack/react-query'
import { GatewayError } from '../shared/api/errors'

export function createMobileQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        retry: (failures, error) => failures < 1 && error instanceof GatewayError && error.code === 'ReadUnavailable',
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  })
}
