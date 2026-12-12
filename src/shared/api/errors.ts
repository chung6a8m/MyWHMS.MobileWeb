export type BlockedReason =
  | 'NotLoggedIn' | 'AccountChanged' | 'AccountInactive'
  | 'AccessRevoked' | 'WarehouseScopeDenied' | 'ContractMismatch' | 'AntiforgeryRejected'

export type ErrorCode = BlockedReason | 'BackendContractUnavailable' | 'ValidationError'
  | 'SalesOrderRevisionConflict' | 'NotFound' | 'ReadUnavailable'
  | 'OutcomeUnknown' | 'Offline' | 'LoginRejected' | 'RateLimited' | 'WriteDisabled'

export class GatewayError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code)
    this.name = 'GatewayError'
  }
}
