import { isCreditAuthorizedOrder, isPersonalAccountOrder, type Credit, type FullOrder, type Ingredient } from './data/types'

/*
 * Alertas que se calculan en el dispositivo al abrir Inicio. No se envían al
 * historial del servidor, que solo acepta sus propios tipos de alerta.
 */
export const WEB_ORDER_WAIT_MINUTES = 10
export const LOW_STOCK_LIMIT = 10
export const IDLE_CREDIT_DAYS = 15
/** Comandas sin cobrar que se revisan hacia atrás. */
export const UNPAID_LOOKBACK_DAYS = 30
export const UNPAID_STATUSES = ['open', 'confirmed', 'preparing', 'ready']

export type LocalAlertKey = 'web_orders' | 'low_stock' | 'unpaid_orders' | 'idle_credits'

export interface LocalAlert {
  id: string
  key: LocalAlertKey
  title: string
  detail: string
  path: string
  tone: 'critical' | 'warning'
}

/** Un dato ausente significa "todavía no se sabe", no "no hay nada". */
export interface LocalAlertData {
  webOrders?: Array<{ id: string; createdAt: string }>
  ingredients?: Ingredient[]
  unpaidOrders?: FullOrder[]
  /** Créditos y los que recibieron algún abono dentro del plazo. */
  idleCredits?: { credits: Credit[]; recentlyPaidIds: string[] }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** El id cambia cuando cambian los afectados: así una alerta borrada vuelve si aparece algo nuevo. */
function alertId(key: LocalAlertKey, ids: string[]) {
  let hash = 5381
  for (const char of [...ids].sort().join('|')) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0
  return `local:${key}:${ids.length}-${hash.toString(36)}`
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** `null`: se revisó y no hay nada. Clave ausente: no se pudo revisar. */
export function buildLocalAlerts(data: LocalAlertData, now: Date, todayDate: string) {
  const result: Partial<Record<LocalAlertKey, LocalAlert | null>> = {}
  const add = (key: LocalAlertKey, ids: string[], rest: Pick<LocalAlert, 'title' | 'path' | 'tone'>, detail: string) => {
    result[key] = ids.length ? { id: alertId(key, ids), key, detail, ...rest } : null
  }

  if (data.webOrders) {
    const waiting = data.webOrders.filter(order => now.getTime() - new Date(order.createdAt).getTime() >= WEB_ORDER_WAIT_MINUTES * 60 * 1000)
    add('web_orders', waiting.map(order => order.id), { title: 'Pedido web sin confirmar', path: '/comandas', tone: 'critical' },
      `${plural(waiting.length, 'pedido espera', 'pedidos esperan')} hace ${WEB_ORDER_WAIT_MINUTES} min o más`)
  }

  if (data.ingredients) {
    const low = data.ingredients
      .filter(item => item.isActive && item.inventoryClass !== 'non_inventory' && item.currentStock > 0 && item.currentStock <= LOW_STOCK_LIMIT)
      .sort((a, b) => a.currentStock - b.currentStock)
    const names = low.slice(0, 3).map(item => `${item.name} (${Number(item.currentStock.toFixed(2))} ${item.unitSymbol})`).join(', ')
    add('low_stock', low.map(item => item.id), { title: 'Productos por agotarse', path: '/inventario', tone: 'warning' },
      `${names}${low.length > 3 ? ` y ${low.length - 3} más` : ''}`)
  }

  if (data.unpaidOrders) {
    const unpaid = data.unpaidOrders.filter(order => order.status !== 'paid' && order.status !== 'cancelled'
      && (order.fulfillmentStatus === 'ready' || order.fulfillmentStatus === 'delivered')
      && order.totalAmount > 0 && !isCreditAuthorizedOrder(order) && !isPersonalAccountOrder(order))
    add('unpaid_orders', unpaid.map(order => order.id), { title: 'Comandas sin cobrar', path: '/comandas', tone: 'warning' },
      `${plural(unpaid.length, 'comanda lista o entregada', 'comandas listas o entregadas')} sin cobrar`)
  }

  if (data.idleCredits) {
    const paid = new Set(data.idleCredits.recentlyPaidIds)
    const limit = now.getTime() - IDLE_CREDIT_DAYS * DAY_MS
    // Los vencidos ya tienen su propia alerta.
    const idle = data.idleCredits.credits.filter(credit => credit.status !== 'paid' && credit.balancePending > 0
      && new Date(credit.createdAt).getTime() < limit && !paid.has(credit.id)
      && !(credit.dueDate && credit.dueDate < todayDate))
    add('idle_credits', idle.map(credit => credit.id), { title: 'Créditos sin abonos', path: '/clientes', tone: 'warning' },
      `${plural(idle.length, 'crédito', 'créditos')} sin abonos hace más de ${IDLE_CREDIT_DAYS} días`)
  }

  return result
}
