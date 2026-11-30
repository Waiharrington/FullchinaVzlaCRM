import { describe, expect, it } from 'vitest'
import { buildLocalAlerts } from './dashboardAlerts'

const now = new Date('2026-11-30T16:00:00Z')
const today = '2026-11-30'
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()

describe('alertas calculadas en el dispositivo', () => {
  it('avisa del pedido web solo desde los 10 minutos', () => {
    expect(buildLocalAlerts({ webOrders: [{ id: 'a', createdAt: minutesAgo(9) }] }, now, today).web_orders).toBeNull()
    expect(buildLocalAlerts({ webOrders: [{ id: 'a', createdAt: minutesAgo(10) }] }, now, today).web_orders?.detail).toBe('1 pedido espera hace 10 min o más')
  })

  it('nombra los productos con 10 o menos, sin agotados, inactivos ni no inventariables', () => {
    const item = (id: string, currentStock: number, extra = {}) => ({ id, name: id, currentStock, unitSymbol: 'kg', isActive: true, inventoryClass: 'raw_material', ...extra })
    const ingredients = [item('Diez', 10), item('Once', 11), item('Cero', 0), item('Off', 2, { isActive: false }), item('Gas', 2, { inventoryClass: 'non_inventory' }), item('Uno', 1), item('Dos', 2), item('Tres', 3)]
    expect(buildLocalAlerts({ ingredients: ingredients as never }, now, today).low_stock?.detail).toBe('Uno (1 kg), Dos (2 kg), Tres (3 kg) y 1 más')
  })

  it('cuenta lo listo o entregado sin cobrar, sin créditos ni cuentas personales', () => {
    const order = (id: string, extra = {}) => ({ id, status: 'open', fulfillmentStatus: 'ready', totalAmount: 5, payments: [], ...extra })
    const unpaidOrders = [order('a'), order('b', { fulfillmentStatus: 'delivered' }), order('c', { fulfillmentStatus: 'preparing' }), order('d', { status: 'paid' }), order('e', { creditAuthorized: true }), order('f', { payments: [{ method: 'personal_account' }] }), order('g', { status: 'cancelled' })]
    expect(buildLocalAlerts({ unpaidOrders: unpaidOrders as never }, now, today).unpaid_orders?.detail).toBe('2 comandas listas o entregadas sin cobrar')
  })

  it('cuenta créditos viejos sin abonos y no repite los vencidos', () => {
    const credit = (id: string, extra = {}) => ({ id, status: 'pending', balancePending: 5, createdAt: '2026-10-01T12:00:00Z', ...extra })
    const credits = [credit('viejo'), credit('abonado'), credit('nuevo', { createdAt: '2026-11-25T12:00:00Z' }), credit('vencido', { dueDate: '2026-11-01' }), credit('saldado', { balancePending: 0 })]
    expect(buildLocalAlerts({ idleCredits: { credits: credits as never, recentlyPaidIds: ['abonado'] } }, now, today).idle_credits?.detail).toBe('1 crédito sin abonos hace más de 15 días')
  })

  it('cambia el id cuando aparece un afectado nuevo y distingue lo no revisado', () => {
    const one = buildLocalAlerts({ webOrders: [{ id: 'a', createdAt: minutesAgo(30) }] }, now, today)
    const two = buildLocalAlerts({ webOrders: [{ id: 'a', createdAt: minutesAgo(30) }, { id: 'b', createdAt: minutesAgo(30) }] }, now, today)
    expect(one.web_orders?.id).not.toBe(two.web_orders?.id)
    expect('low_stock' in one).toBe(false)
  })
})
