import { describe, expect, it } from 'vitest'
import { buildAlertDetail, creditReminderLink, type AlertDetailSources } from './alertDetails'

const now = new Date('2026-11-30T16:00:00Z').getTime()
const base: AlertDetailSources = { ingredients: [], credits: [], delayedOrders: [], yieldBatches: [] }
const item = (name: string, currentStock: number, inventoryClass = 'raw_material') => ({ id: name, name, currentStock, unitSymbol: 'kg', isActive: true, inventoryClass })

describe('buildAlertDetail', () => {
  it('junta en inventario los agotados y los que quedan pocos', () => {
    const detail = buildAlertDetail('low_stock', { ...base, ingredients: [item('Poco', 2), item('Cero', 0), item('Menos', -3), item('Sobra', 50), item('Gas', 0, 'non_inventory')] as never }, now, '2026-11-30')
    expect(detail.groups.map(group => group.title)).toEqual(['Agotados o en negativo (2)', 'Quedan 10 o menos (1)'])
    expect(detail.groups[0].rows.map(row => row.title)).toEqual(['Menos', 'Cero'])
  })

  it('muestra quién debe, cuánto y permite abrir su comanda', () => {
    const credits = [{ id: 'c1', customerId: 'cliente-demo', customerName: 'Cliente Demo', balancePending: 12.5, status: 'pending', orderId: 'orden-demo', createdAt: '2026-11-01T12:00:00Z', dueDate: null }]
    const [row] = buildAlertDetail('idle_credits', { ...base, credits: credits as never, recentlyPaidIds: [] }, now, '2026-11-30').groups[0].rows
    expect(row).toMatchObject({ title: 'Cliente Demo', value: '$12,50', orderId: 'orden-demo', meta: 'Debe desde hace 29 días' })
  })

  it('lista solo las comandas que llevan 20 minutos o más sin avanzar', () => {
    const order = (id: string, minutes: number) => ({ id, orderNumber: 1, customerName: '', status: 'open', fulfillmentStatus: 'new', totalAmount: 5, createdAt: new Date(now - minutes * 60000).toISOString() })
    const detail = buildAlertDetail('orders_delayed', { ...base, delayedOrders: [order('a', 5), order('b', 25)] as never }, now, '2026-11-30')
    expect(detail.groups[0].rows.map(row => row.id)).toEqual(['b'])
  })
})

describe('creditReminderLink', () => {
  it('arma el número venezolano y no inventa uno si falta', () => {
    expect(creditReminderLink('0400-000.00.00', 'Cliente Demo', 5)).toContain('https://wa.me/584000000000?text=')
    expect(creditReminderLink('', 'Cliente Demo', 5)).toBeNull()
  })
})
