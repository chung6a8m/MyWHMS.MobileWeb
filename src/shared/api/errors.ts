export type BlockedReason =
  | 'NotLoggedIn' | 'AccountChanged' | 'AccountInactive'
  | 'AccessRevoked' | 'WarehouseScopeDenied' | 'ContractMismatch'

export type ErrorCode = BlockedReason | 'BackendContractUnavailable' | 'ValidationError'
  | 'SalesOrderRevisionConflict' | 'NotFound' | 'ReadUnavailable' | 'AntiforgeryRejected'
  | 'OutcomeUnknown' | 'Offline'

export class GatewayError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code)
    this.name = 'GatewayError'
  }
}
