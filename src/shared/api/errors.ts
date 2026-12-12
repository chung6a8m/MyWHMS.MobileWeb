export type BlockedReason =
  | 'NotLoggedIn' | 'AccountChanged' | 'AccountInactive'
  | 'AccessRevoked' | 'WarehouseScopeDenied' | 'ContractMismatch' | 'AntiforgeryRejected'

export type ErrorCode = BlockedReason | 'BackendContractUnavailable' | 'ValidationError'
  | 'SalesOrderRevisionConflict' | 'NotFound' | 'ReadUnavailable'
  | 'InsufficientAvailableStock' | 'SalesOrderPendingDeliveries' | 'SalesOrderActionBlocked'
  | 'DraftStorageUnavailable'
  | 'ProductNotPhysical' | 'SalesAmountOverflow' | 'InventoryBusy'
  | 'OutcomeUnknown' | 'Offline' | 'LoginRejected' | 'RateLimited'

export class GatewayError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code)
    this.name = 'GatewayError'
  }
}
