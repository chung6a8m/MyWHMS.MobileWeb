import { unsupportedFields } from '../shared/api/contracts'
import type { CustomerOption, MobileBootstrapV1, OrderDetails, OrderLineView, ProductOption } from '../shared/api/contracts'

export const fixtureBackendRevision = '4609ccafcf424718c17a11169769c552f1392ed1'

export const customers: CustomerOption[] = [
  { Id: 1, Name: 'Cửa hàng Minh An' },
  { Id: 2, Name: 'Siêu thị Bình Minh' },
  { Id: 3, Name: 'Thực phẩm Hương Việt' },
  { Id: 4, Name: 'Tạp hóa Mùa Xuân' },
  { Id: 5, Name: 'Đại lý An Phú' },
  { Id: 6, Name: 'Cửa hàng Quỳnh Hoa' },
  { Id: 7, Name: 'Đại lý Bến Thành' },
]

export const products: ProductOption[] = [
  { Id: 1, Name: 'Gạo thơm Jasmine', Physical: true, BaseUnitMeasureId: 1, BaseUnitMeasureName: 'Kg', UnitPriceText: '24500.125' },
  { Id: 2, Name: 'Nước mắm Phú Quốc', Physical: true, BaseUnitMeasureId: 2, BaseUnitMeasureName: 'Chai', UnitPriceText: '52000' },
  { Id: 3, Name: 'Cà phê rang Đà Lạt', Physical: true, BaseUnitMeasureId: 3, BaseUnitMeasureName: 'Gói', UnitPriceText: '98000' },
  { Id: 4, Name: 'Trà sen Tây Hồ', Physical: true, BaseUnitMeasureId: 3, BaseUnitMeasureName: 'Gói', UnitPriceText: '45000' },
  { Id: 5, Name: 'Mật ong hoa nhãn', Physical: true, BaseUnitMeasureId: 2, BaseUnitMeasureName: 'Chai', UnitPriceText: '125000' },
  { Id: 6, Name: 'Tiêu đen Phú Quốc', Physical: true, BaseUnitMeasureId: 3, BaseUnitMeasureName: 'Gói', UnitPriceText: '65000' },
  { Id: 7, Name: 'Bột cacao nguyên chất', Physical: true, BaseUnitMeasureId: 3, BaseUnitMeasureName: 'Gói', UnitPriceText: '142000.000001' },
  { Id: 8, Name: 'Dịch vụ giao hàng', Physical: false, BaseUnitMeasureId: 4, BaseUnitMeasureName: 'Lần', UnitPriceText: '30000' },
]

export const warehouses = [{ Id: 1, Name: 'Kho Bình Tân' }, { Id: 2, Name: 'Kho Thủ Đức' }]

export const accounts: MobileBootstrapV1[] = warehouses.map((warehouse, index) => ({
  SchemaVersion: 1,
  ApiContractVersion: 'mobile-v1',
  UserId: index === 0 ? 'demo-a' : 'demo-b',
  Username: index === 0 ? 'demo-a' : 'demo-b',
  DisplayName: index === 0 ? 'Minh Anh' : 'Gia Hân',
  Permissions: index === 0 ? ['Warehouse:View', 'Warehouse:Create', 'Warehouse:Update', 'MasterData:Read'] : ['Warehouse:View'],
  Capabilities: { CanReadSalesDrafts: true, CanCreateSalesDraft: index === 0, CanUpdateSalesDraft: index === 0 },
  Warehouses: [warehouse],
  IssuedUtc: null,
  ExpiresUtc: null,
}))

export const pendingTotals = { Subtotal: null, TaxAmount: null, Total: null }

function fixtureLine(product: ProductOption, id = '9007199254740993'): OrderLineView {
  return {
    LineId: id, ProductId: product.Id, UnitMeasureId: product.BaseUnitMeasureId, Quantity: '2.500001',
    UnitPrice: product.UnitPriceText, UnitName: product.BaseUnitMeasureName, ProductName: product.Name,
    productFacts: { Physical: product.Physical, BaseUnitMeasureId: product.BaseUnitMeasureId },
  }
}

function order(id: string, number: string, warehouse: number, customer: number,
  lines: OrderLineView[], state: OrderDetails['summary']['State'] = 1, taxId: number | null = null,
): OrderDetails {
  const summary = {
    Id: id, Revision: '1', Number: number, State: state, WarehouseId: warehouses[warehouse].Id,
    WarehouseName: warehouses[warehouse].Name, CustomerId: customers[customer].Id,
    CustomerName: customers[customer].Name, OrderDate: '2026-12-10',
  }
  return { summary, lines, taxId, totals: { ...pendingTotals }, unsupported: unsupportedFields(summary, lines, taxId) }
}

export const orders = [
  order('9007199254740993', 'BH-1042', 0, 1, [fixtureLine(products[0]), fixtureLine(products[6], '9007199254740994')]),
  order('9007199254740994', 'BH-1041', 0, 2, [
    { ...fixtureLine(products[0], '1'), UnitMeasureId: 5, UnitName: 'Bao' },
    fixtureLine(products[7], '2'),
    { ...fixtureLine(products[4], '3'), productFacts: null },
  ], 1, 1),
  order('9007199254740995', 'BH-1040', 0, 3, [fixtureLine(products[3])], 2),
  order('9007199254740996', 'BH-1039', 1, 4, [fixtureLine(products[1])]),
]
