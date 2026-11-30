import { describe, expect, it } from 'vitest'
import { describeLog, groupActivity, isImportant } from './activityHistory'
import type { SystemActivityLog } from './dataService'

let sequence = 0
const log = (entityTable: string, data: Partial<SystemActivityLog> = {}): SystemActivityLog => ({
  id: `log-${sequence += 1}`,
  occurredAt: '2026-01-10T15:00:00.000Z',
  actorName: 'Usuario de prueba',
  module: 'Ventas y comandas',
  action: 'INSERT',
  entityTable,
  entityId: 'registro-de-prueba',
  entityLabel: null,
  changedFields: [],
  changes: {},
  context: {},
  ...data,
})

describe('describeLog', () => {
  it('muestra el antes y el después de un precio', () => {
    const change = log('sellable_products', { action: 'UPDATE', entityLabel: 'Plato demo', changes: { price: { before: 1.5, after: 2 } } })
    expect(describeLog(change)).toBe('Cambió el precio de Plato demo: $1,50 → $2,00')
  })

  it('usa bolívares cuando el registro está en bolívares', () => {
    expect(describeLog(log('expense_payments', { context: { amount: 10, currency: 'VES' } }))).toContain('Bs. 10,00')
  })

  it('no muestra códigos internos ni nombres técnicos', () => {
    const change = log('customers', { action: 'UPDATE', entityLabel: '11111111-2222-3333-4444-555555555555', changedFields: ['loyalty_cycle_visits', 'campo_nuevo'] })
    expect(describeLog(change)).toBe('Editó cliente · Cambió: visitas para el premio')
  })
})

describe('isImportant', () => {
  it('marca borrados y ajustes manuales, no las ventas normales', () => {
    expect(isImportant(log('orders', { action: 'DELETE' }))).toBe(true)
    expect(isImportant(log('stock_movements', { context: { movement_type: 'adjustment' } }))).toBe(true)
    expect(isImportant(log('stock_movements', { context: { movement_type: 'consumption' } }))).toBe(false)
  })
})

describe('groupActivity', () => {
  it('junta el cobro con su comanda', () => {
    const [operation, ...rest] = groupActivity([
      log('payments', { entityLabel: 'Comanda #10', context: { amount: 5, method: 'mobile' } }),
      log('orders', { action: 'UPDATE', entityLabel: '10', context: { order_number: 10 } }),
    ])
    expect(rest).toHaveLength(0)
    expect(operation.title).toBe('Cobró la comanda #10 · $5,00 · Pago móvil')
    expect(operation.link).toEqual({ to: '/comandas', label: 'Ver la comanda', state: { openOrderId: 'registro-de-prueba' } })
  })

  it('separa por persona, por tiempo y por comanda', () => {
    expect(groupActivity([
      log('orders', { context: { order_number: 3 } }),
      log('orders', { context: { order_number: 2 } }),
      log('expenses', { actorName: 'Otra persona de prueba' }),
      log('customers', { actorName: 'Otra persona de prueba', occurredAt: '2026-01-10T14:00:00.000Z' }),
    ])).toHaveLength(4)
  })
})
