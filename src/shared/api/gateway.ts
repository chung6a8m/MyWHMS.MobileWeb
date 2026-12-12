import type {
  CustomerOption, DraftSaveInput, MobileBootstrapV1, OrderDetails, OrderSummary, Page,
  ProductOption, SaveAck, Search,
} from './contracts'
import type { OrderAction, OrderActionAck, OrderActionRequest } from './order-actions'

export type LoginCredentials = { Username: string; Password: string }

export interface MobileGateway {
  mode?: 'live'
  bootstrap(signal?: AbortSignal, expectedAccount?: string): Promise<MobileBootstrapV1>
  reauthenticate?(credentials: LoginCredentials, expectedAccount: string, signal: AbortSignal): Promise<void>
  listOrders(query: Search & { warehouseId?: number }, signal?: AbortSignal, context?: MobileBootstrapV1): Promise<Page<OrderSummary>>
  retrieveOrder(id: string, signal?: AbortSignal, context?: MobileBootstrapV1): Promise<OrderDetails>
  searchCustomers(query: Search, signal?: AbortSignal, context?: MobileBootstrapV1): Promise<Page<CustomerOption>>
  searchProducts(query: Search, signal?: AbortSignal, context?: MobileBootstrapV1): Promise<Page<ProductOption>>
  saveDraft(input: DraftSaveInput, context?: MobileBootstrapV1): Promise<SaveAck>
  actOnOrder?(action: OrderAction, input: OrderActionRequest, context: MobileBootstrapV1): Promise<OrderActionAck>
}
