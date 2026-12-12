import type {
  CustomerOption, DraftSaveInput, MobileBootstrapV1, OrderDetails, OrderSummary, Page,
  ProductOption, SaveAck, Search,
} from './contracts'
import { GatewayError } from './errors'

export interface MobileGateway {
  bootstrap(signal?: AbortSignal): Promise<MobileBootstrapV1>
  listOrders(query: Search & { warehouseId?: number }, signal?: AbortSignal): Promise<Page<OrderSummary>>
  retrieveOrder(id: string, signal?: AbortSignal): Promise<OrderDetails>
  searchCustomers(query: Search, signal?: AbortSignal): Promise<Page<CustomerOption>>
  searchProducts(query: Search, signal?: AbortSignal): Promise<Page<ProductOption>>
  saveDraft(input: DraftSaveInput): Promise<SaveAck>
}

async function unavailable(): Promise<never> {
  throw new GatewayError('BackendContractUnavailable')
}

export const liveGateway: MobileGateway = {
  bootstrap: unavailable,
  listOrders: unavailable,
  retrieveOrder: unavailable,
  searchCustomers: unavailable,
  searchProducts: unavailable,
  saveDraft: unavailable,
}
