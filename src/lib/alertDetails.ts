/** Lo que hay detrás de cada alerta: los afectados y qué se puede hacer. */
import { IDLE_CREDIT_DAYS, LOW_STOCK_LIMIT, idleCredits, lowStockIngredients, outOfStockIngredients, unpaidReadyOrders, waitingWebOrders } from './dashboardAlerts'
import type { Credit, FullOrder, Ingredient, RecentProductionBatch } from './data/types'

export const DELAYED_ORDER_MINUTES = 20

export interface AlertDetailRow {
  id: string
  title: string
  meta: string
  value?: string
  /** Comanda que se puede abrir directamente. */
  orderId?: string
  /** Cliente al que se le puede escribir. */
  customer?: { id: string | null; name: string; balance: number }
}

export interface AlertDetail {
  groups: Array<{ title: string; rows: AlertDetailRow[] }>
  actions: Array<{ label: string; path: string }>
}

export interface AlertDetailSources {
  ingredients: Ingredient[]
  credits: Credit[]
  recentlyPaidIds?: string[]
  webOrders?: Array<{ id: string; createdAt: string; code?: string; customerName?: string; subtotal?: number }>
  delayedOrders: FullOrder[]
  unpaidOrders?: FullOrder[]
  yieldBatches: Array<Pick<RecentProductionBatch, 'id' | 'name' | 'wastePercentage'>>
}

const money = (value: number) => `$${value.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const quantity = (item: Ingredient) => `${Number(item.currentStock.toFixed(2)).toLocaleString('es-VE')} ${item.unitSymbol}`

export function delayedActiveOrders(orders: FullOrder[], now: number) {
  return orders.filter(order => order.status !== 'cancelled' && order.fulfillmentStatus !== 'ready' && order.fulfillmentStatus !== 'delivered'
    && now - new Date(order.createdAt).getTime() >= DELAYED_ORDER_MINUTES * 60 * 1000)
}

export function overdueCreditList(credits: Credit[], todayDate: string) {
  return credits.filter(credit => credit.balancePending > 0 && credit.dueDate && credit.dueDate < todayDate)
}

export function elapsed(from: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - new Date(from).getTime()) / 60000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  return `${days} día${days === 1 ? '' : 's'}`
}

const shortDay = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })

export function buildAlertDetail(key: string, sources: AlertDetailSources, now: number, todayDate: string): AlertDetail {
  const group = (title: string, rows: AlertDetailRow[]) => rows.length ? [{ title: `${title} (${rows.length})`, rows }] : []
  const orderRow = (order: FullOrder, meta: string): AlertDetailRow => ({
    id: order.id, orderId: order.id, title: `#${order.orderNumber} · ${order.customerName || 'Cliente general'}`, meta, value: money(order.totalAmount),
  })
  const creditRow = (credit: Credit, meta: string): AlertDetailRow => ({
    id: credit.id, title: credit.customerName || 'Cliente sin nombre', meta, value: money(credit.balancePending),
    orderId: credit.orderId || undefined,
    customer: { id: credit.customerId, name: credit.customerName, balance: credit.balancePending },
  })
  const goTo = (label: string, path: string) => [{ label, path }]

  switch (key) {
    case 'inventory':
    case 'low_stock': {
      const row = (item: Ingredient): AlertDetailRow => ({ id: item.id, title: item.name, meta: '', value: quantity(item) })
      return {
        groups: [
          ...group('Agotados o en negativo', outOfStockIngredients(sources.ingredients).map(row)),
          ...group(`Quedan ${LOW_STOCK_LIMIT} o menos`, lowStockIngredients(sources.ingredients).map(row)),
        ],
        actions: [{ label: 'Ver inventario', path: '/inventario' }, { label: 'Ir a Compras', path: '/compras' }],
      }
    }
    case 'credits':
      return {
        groups: group('Vencidos', overdueCreditList(sources.credits, todayDate).map(credit => creditRow(credit, `Venció el ${shortDay(credit.dueDate!)}`))),
        actions: goTo('Ir a Clientes', '/clientes'),
      }
    case 'idle_credits':
      return {
        groups: group(`Más de ${IDLE_CREDIT_DAYS} días sin abonar`, sources.recentlyPaidIds
          ? idleCredits({ credits: sources.credits, recentlyPaidIds: sources.recentlyPaidIds }, new Date(now), todayDate)
            .map(credit => creditRow(credit, `Debe desde hace ${elapsed(credit.createdAt, now)}`))
          : []),
        actions: goTo('Ir a Clientes', '/clientes'),
      }
    case 'orders_delayed':
      return {
        groups: group('Sin avanzar', delayedActiveOrders(sources.delayedOrders, now).map(order => orderRow(order, `Esperando hace ${elapsed(order.createdAt, now)}`))),
        actions: goTo('Ir a Comandas', '/comandas'),
      }
    case 'unpaid_orders':
      return {
        groups: group('Sin cobrar', unpaidReadyOrders(sources.unpaidOrders ?? [])
          .map(order => orderRow(order, `${order.fulfillmentStatus === 'delivered' ? 'Entregada' : 'Lista'} · hace ${elapsed(order.createdAt, now)}`))),
        actions: goTo('Ir a Comandas', '/comandas'),
      }
    case 'web_orders':
      return {
        groups: group('Esperando confirmación', waitingWebOrders(sources.webOrders ?? [], new Date(now)).map(order => ({
          id: order.id, title: [order.code, order.customerName].filter(Boolean).join(' · ') || 'Pedido web',
          meta: `Esperando hace ${elapsed(order.createdAt, now)}`,
          value: order.subtotal === undefined ? undefined : money(order.subtotal),
        }))),
        actions: goTo('Ir a Comandas', '/comandas'),
      }
    case 'production_yield':
      return {
        groups: group('Lotes de hoy', sources.yieldBatches.map(batch => ({ id: batch.id, title: batch.name, meta: 'Merma', value: `${Number((batch.wastePercentage ?? 0).toFixed(1))}%` }))),
        actions: goTo('Ir a Producción', '/produccion'),
      }
    default:
      return { groups: [], actions: goTo('Ir a Control de caja', '/caja-operativa') }
  }
}

/** Enlace de WhatsApp con un recordatorio listo para revisar antes de enviarlo. */
export function creditReminderLink(phone: string, name: string, balance: number) {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 7) return null
  const international = digits.startsWith('58') ? digits : `58${digits.replace(/^0/, '')}`
  const text = `Hola ${name.split(' ')[0]}, te escribimos de Full China. Tienes un saldo pendiente de ${money(balance)}. ¿Cuándo podrías abonarlo? Gracias.`
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`
}
