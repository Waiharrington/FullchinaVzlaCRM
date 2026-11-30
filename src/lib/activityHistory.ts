/** Convierte los registros técnicos del historial en operaciones que se entienden. */
import type { SystemActivityLog } from './dataService'

export interface ActivityOperation {
  id: string
  occurredAt: string
  actorName: string
  module: string
  action: SystemActivityLog['action']
  title: string
  summary: string
  important: boolean
  logs: SystemActivityLog[]
  link: { to: string; label: string; state?: { openOrderId: string } } | null
}

/** Cambios que ocurren con pocos segundos de diferencia y los hizo la misma persona. */
const SAME_OPERATION_MS = 3000

const ENTITY_NAMES: Record<string, string> = {
  orders: 'comanda', order_items: 'producto de comanda', order_item_modifiers: 'extra de comanda', payments: 'cobro',
  purchases: 'compra', purchase_items: 'producto de compra', purchase_payments: 'pago de compra',
  expenses: 'gasto', expense_payments: 'pago de gasto', customers: 'cliente', suppliers: 'proveedor',
  stock_movements: 'movimiento de inventario', ingredients: 'insumo', ingredient_costs: 'costo de insumo',
  sellable_products: 'producto del menú', sellable_product_categories: 'categoría de un producto',
  sellable_product_modifiers: 'opciones de un producto', menu_categories: 'categoría del menú',
  modifiers: 'grupo de opciones', modifier_options: 'opción de producto', modifier_option_ingredients: 'insumo de una opción',
  promotions: 'promoción', whatsapp_messages: 'mensaje de WhatsApp', whatsapp_templates: 'plantilla de WhatsApp',
  whatsapp_segments: 'lista de difusión', whatsapp_segment_members: 'cliente de una lista',
  profiles: 'usuario', employees: 'empleado', cash_sessions: 'turno de caja', cash_movements: 'movimiento de caja',
  financial_accounts: 'cuenta', financial_operations: 'operación de dinero', credits: 'crédito', credit_payments: 'abono de crédito',
  advances: 'adelanto', payroll_adjustments: 'ajuste de nómina', payroll_payments: 'pago de nómina',
  payroll_periods: 'período de nómina', payroll_entries: 'registro de nómina', daily_closes: 'cierre del día',
  delivery_assignments: 'delivery asignado', delivery_config: 'configuración de delivery', delivery_zones: 'zona de delivery',
  app_settings: 'ajuste del sistema', floor_tables: 'mesa', preparation_batches: 'lote de producción',
  preparation_batch_items: 'insumo de un lote', preparation_batch_costs: 'costo de un lote',
  recipe_components: 'ingrediente de receta', portion_recipes: 'receta de porción',
  web_order_requests: 'pedido web', web_order_items: 'producto de pedido web', pin_login: 'ingreso',
}

const FIELD_NAMES: Record<string, string> = {
  amount: 'Monto', amount_usd: 'Monto en dólares', total_amount: 'Total', price: 'Precio', unit_price: 'Precio unitario', unit_cost: 'Costo unitario',
  price_per_unit: 'Costo por unidad', sale_price: 'Precio de venta', quantity: 'Cantidad', order_number: 'N.º de comanda', status: 'Estado',
  fulfillment_status: 'Preparación', provider_id: 'Código de envío', sent_at: 'Enviado el', claimed_at: 'Tomado para envío',
  error_message: 'Error de envío', web_order_request_id: 'Pedido web', concept: 'Concepto', method: 'Método', movement_type: 'Tipo de movimiento',
  order_type: 'Tipo de pedido', table_number: 'Mesa', product_name: 'Producto', related_item: 'Producto o ingrediente', name: 'Nombre',
  full_name: 'Nombre', code: 'Código', currency: 'Moneda', purchase_date: 'Fecha de compra', is_paid: 'Pagada', is_active: 'Activo',
  customer_id: 'Cliente', customer_name: 'Nombre del cliente', customer_identification: 'Identificación del cliente',
  credit_authorized: 'Crédito autorizado', menu_label: 'Etiqueta del menú', description: 'Descripción', image_url: 'Foto',
  pos_x: 'Posición en el mapa', pos_y: 'Posición en el mapa', closed_at: 'Hora de cierre', closed_by: 'Cerrado por',
  counted_cash_usd: 'Efectivo contado ($)', counted_cash_ves: 'Efectivo contado (Bs)', difference_usd: 'Diferencia ($)',
  difference_ves: 'Diferencia (Bs)', expected_cash_usd: 'Efectivo esperado ($)', expected_cash_ves: 'Efectivo esperado (Bs)',
  payment_breakdown: 'Detalle de cobros', account_id: 'Cuenta', exchange_rate: 'Tasa de cambio', payment_currency: 'Moneda del pago',
  payment_method: 'Método de pago', bank_fee_amount: 'Comisión del banco', financial_operation_id: 'Operación de dinero',
  loyalty_cycle_visits: 'Visitas para el premio', last_updated: 'Actualizado el', last_used_at: 'Último ingreso',
}

const VALUE_NAMES: Record<string, string> = {
  sending: 'Enviando', sent: 'Enviado', queued: 'En espera', failed: 'Falló', pending: 'Pendiente', paid: 'Pagado', cancelled: 'Anulado',
  open: 'Abierto', closed: 'Cerrado', new: 'Nueva', preparing: 'En preparación', ready: 'Lista', delivered: 'Entregada',
  confirmed: 'Confirmado', rejected: 'Rechazado', pending_confirmation: 'Por confirmar',
  takeaway: 'Para llevar', delivery: 'Delivery', 'dine-in': 'Mesa',
  consumption: 'Consumo por venta', adjustment: 'Ajuste manual', purchase: 'Entrada por compra',
  mobile: 'Pago móvil', pago_movil: 'Pago móvil', transferencia: 'Transferencia', card: 'Punto de venta', cash: 'Efectivo',
  personal_account: 'Cuenta personal', VES: 'Bs', USD: 'USD',
}

export function fieldLabel(key: string) {
  return FIELD_NAMES[key] ?? 'Otro dato'
}

export function displayValue(value: unknown) {
  if (value == null || value === 'null' || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return VALUE_NAMES[String(value)] ?? String(value)
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const text = (value: unknown) => (value == null ? '' : String(value))
const decimals = (value: unknown, digits = 2) => Number(value).toLocaleString('es-VE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const plain = (value: unknown) => Number(value).toLocaleString('es-VE', { maximumFractionDigits: 3 })

function money(value: unknown, currency?: unknown) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  return currency === 'VES' || currency === 'Bs' ? `Bs. ${decimals(value)}` : `$${decimals(value)}`
}

/** Nombre del registro; un código interno no le dice nada a nadie. */
function nameOf(log: SystemActivityLog) {
  const name = text(log.context.product_name ?? log.context.name ?? log.context.concept ?? log.context.related_item) || text(log.entityLabel)
  return UUID_PATTERN.test(name) ? '' : name
}

function orderNumber(log: SystemActivityLog) {
  if (log.context.order_number != null) return text(log.context.order_number)
  if (log.entityTable === 'orders') return text(log.entityLabel).replace(/^Comanda #/, '')
  return text(log.entityLabel).match(/Comanda #(.+)$/)?.[1] ?? ''
}

const comanda = (log: SystemActivityLog) => (orderNumber(log) ? `comanda #${orderNumber(log)}` : 'comanda')
const verb = (action: SystemActivityLog['action']) => (action === 'INSERT' ? 'Creó' : action === 'DELETE' ? 'Eliminó' : 'Editó')
const join = (...parts: string[]) => parts.filter(Boolean).join(' · ')
const sentence = (value: string) => value.charAt(0).toLocaleUpperCase('es') + value.slice(1)

function changeText(log: SystemActivityLog) {
  return Object.entries(log.changes)
    .map(([key, { before, after }]) => {
      const isMoney = /price|cost|amount/.test(key)
      const show = (value: unknown) => (isMoney && value != null ? money(value, log.context.currency) : displayValue(value))
      return `${fieldLabel(key)}: ${show(before)} → ${show(after)}`
    })
    .join(' · ')
}

function changedNames(log: SystemActivityLog) {
  const names = [...new Set(log.changedFields.map(fieldLabel))].filter(name => name !== 'Otro dato')
  return names.length ? `Cambió: ${names.join(', ').toLocaleLowerCase('es')}` : ''
}

/** Una frase por registro. */
export function describeLog(log: SystemActivityLog): string {
  const { action, context, changes, entityTable } = log
  const name = nameOf(log)

  if (entityTable === 'pin_login') return join('Entró al sistema con PIN', name)
  if (entityTable === 'stock_movements') {
    const quantity = Number(context.quantity)
    const amount = Number.isFinite(quantity) ? `${quantity > 0 ? '+' : ''}${plain(quantity)}` : ''
    return join(`${text(context.related_item) || 'Insumo'} ${amount}`.trim(), context.movement_type ? displayValue(context.movement_type) : '')
  }
  if (entityTable === 'orders') {
    if (action === 'INSERT') return join(`Nueva ${comanda(log)}`, context.table_number ? `Mesa ${context.table_number}` : context.order_type ? displayValue(context.order_type) : '')
    if (action === 'DELETE') return join(`Eliminó la ${comanda(log)}`, money(context.total_amount))
    return join(sentence(comanda(log)), changeText(log) || changedNames(log))
  }
  if (['order_items', 'web_order_items', 'purchase_items'].includes(entityTable)) {
    const item = text(context.related_item ?? context.product_name) || name || 'Producto'
    const each = money(context.unit_price ?? context.unit_cost)
    const line = `${context.quantity != null ? `${plain(context.quantity)} × ` : ''}${item}${each ? ` (${each} c/u)` : ''}`
    if (action === 'DELETE') return `Quitó ${line}`
    return action === 'UPDATE' ? join(line, changeText(log)) : line
  }
  if (entityTable === 'order_item_modifiers') return join('Extra del producto', context.unit_price ? money(context.unit_price) : '')
  if (entityTable === 'payments') return join(`${action === 'DELETE' ? 'Eliminó el cobro de' : 'Cobró'} ${money(context.amount)}`, context.method ? displayValue(context.method) : '', orderNumber(log) ? sentence(comanda(log)) : '')
  if (entityTable === 'sellable_products' && changes.price) return `Cambió el precio de ${name || 'un producto'}: ${money(changes.price.before)} → ${money(changes.price.after)}`
  if ((entityTable === 'sellable_products' || entityTable === 'promotions') && changes.is_active) {
    return `${changes.is_active.after === true || changes.is_active.after === 'true' ? 'Activó' : 'Desactivó'} ${name || `una ${ENTITY_NAMES[entityTable]}`}`
  }
  if (entityTable === 'ingredient_costs' && action === 'UPDATE') return `Actualizó el costo de ${text(context.related_item) || 'un insumo'}`
  if (entityTable === 'cash_sessions') {
    if (action === 'INSERT') return 'Abrió un turno de caja'
    if (changes.status?.after === 'closed') return 'Cerró el turno de caja'
  }
  if (entityTable === 'whatsapp_messages') return context.status === 'failed' ? 'Falló un mensaje de WhatsApp' : join('Mensaje de WhatsApp', context.status ? displayValue(context.status) : '')

  const subject = `${verb(action)} ${ENTITY_NAMES[entityTable] ?? 'un registro'}`
  return join(
    subject,
    name,
    money(context.total_amount ?? context.amount ?? context.price, context.currency),
    action === 'UPDATE' ? changeText(log) || changedNames(log) : '',
  )
}

/** Lo que la dueña querría revisar: borrados, anulaciones, precios, dinero y ajustes a mano. */
export function isImportant(log: SystemActivityLog) {
  const { action, context, changes, entityTable } = log
  if (action === 'DELETE') return !['sellable_product_categories', 'sellable_product_modifiers', 'whatsapp_segment_members', 'web_order_items'].includes(entityTable)
  if (changes.status?.after === 'cancelled' && entityTable !== 'whatsapp_messages') return true
  if (action === 'UPDATE' && ['price', 'unit_price', 'unit_cost', 'sale_price'].some(key => changes[key])) return true
  if (action === 'UPDATE' && log.changedFields.some(field => field === 'sale_price' || field === 'price_per_unit')) return true
  if (['cash_sessions', 'cash_movements', 'daily_closes', 'financial_operations', 'advances'].includes(entityTable)) return true
  return entityTable === 'stock_movements' && context.movement_type === 'adjustment'
}

/** El registro que da nombre a la operación: el primero de esta lista que aparezca. */
const MAIN_TABLES = [
  'orders', 'payments', 'purchases', 'expenses', 'credits', 'credit_payments', 'cash_sessions', 'cash_movements', 'financial_operations',
  'payroll_payments', 'advances', 'preparation_batches', 'web_order_requests', 'sellable_products', 'customers', 'suppliers', 'employees',
  'ingredients', 'stock_movements', 'ingredient_costs', 'promotions', 'purchase_items', 'order_items', 'web_order_items',
]

function rank(log: SystemActivityLog) {
  const index = MAIN_TABLES.indexOf(log.entityTable)
  return (index < 0 ? MAIN_TABLES.length : index) * 3 + (log.action === 'DELETE' ? 0 : log.action === 'INSERT' ? 1 : 2)
}

const PAGES: Record<string, [string, string]> = {
  orders: ['/comandas', 'Ir a Comandas'], payments: ['/comandas', 'Ir a Comandas'], order_items: ['/comandas', 'Ir a Comandas'],
  web_order_requests: ['/comandas', 'Ir a Comandas'], purchases: ['/compras', 'Ir a Compras'], purchase_items: ['/compras', 'Ir a Compras'],
  purchase_payments: ['/compras', 'Ir a Compras'], suppliers: ['/proveedores', 'Ir a Proveedores'], expenses: ['/gastos', 'Ir a Gastos'],
  expense_payments: ['/gastos', 'Ir a Gastos'], customers: ['/clientes', 'Ir a Clientes'], credits: ['/creditos', 'Ir a Créditos'],
  credit_payments: ['/creditos', 'Ir a Créditos'], stock_movements: ['/inventario', 'Ir a Inventario'], ingredients: ['/inventario', 'Ir a Inventario'],
  ingredient_costs: ['/inventario', 'Ir a Inventario'], sellable_products: ['/menu', 'Ir a Menú'], menu_categories: ['/menu', 'Ir a Menú'],
  modifiers: ['/menu', 'Ir a Menú'], modifier_options: ['/menu', 'Ir a Menú'], promotions: ['/promociones', 'Ir a Promociones'],
  cash_sessions: ['/caja-operativa', 'Ir a Control de caja'], cash_movements: ['/caja-operativa', 'Ir a Control de caja'],
  financial_operations: ['/finanzas', 'Ir a Finanzas'], financial_accounts: ['/finanzas', 'Ir a Finanzas'],
  employees: ['/equipo', 'Ir a Equipo'], profiles: ['/equipo', 'Ir a Equipo'], payroll_payments: ['/nomina', 'Ir a Nómina'],
  payroll_adjustments: ['/nomina', 'Ir a Nómina'], advances: ['/nomina', 'Ir a Nómina'], preparation_batches: ['/produccion', 'Ir a Producción'],
  recipe_components: ['/recetas', 'Ir a Recetas'], floor_tables: ['/mesas', 'Ir a Mesas'], whatsapp_messages: ['/marketing', 'Ir a Marketing'],
}

function linkFor(main: SystemActivityLog): ActivityOperation['link'] {
  if (main.entityTable === 'orders' && main.action !== 'DELETE' && main.entityId) {
    return { to: '/comandas', label: 'Ver la comanda', state: { openOrderId: main.entityId } }
  }
  const page = PAGES[main.entityTable]
  return page ? { to: page[0], label: page[1] } : null
}

function count(amount: number, one: string, many: string) {
  return amount ? `${amount} ${amount === 1 ? one : many}` : ''
}

function buildOperation(logs: SystemActivityLog[]): ActivityOperation {
  const main = logs.reduce((best, log) => (rank(log) < rank(best) ? log : best))
  const payment = logs.find(log => log.entityTable === 'payments' && log.action === 'INSERT')
  const others = logs.filter(log => log !== main && log !== payment && log.entityTable !== 'order_item_modifiers')

  let title = describeLog(main)
  if (payment && main.entityTable === 'orders' && main.action !== 'DELETE') {
    const number = orderNumber(main) || orderNumber(payment)
    title = join(`Cobró la comanda${number ? ` #${number}` : ''}`, money(payment.context.amount), payment.context.method ? displayValue(payment.context.method) : '')
  }

  const items = others.filter(log => ['order_items', 'web_order_items', 'purchase_items'].includes(log.entityTable))
  const stock = others.filter(log => log.entityTable === 'stock_movements')
  const rest = others.filter(log => !items.includes(log) && !stock.includes(log))
  const itemText = items.slice(0, 3).map(describeLog).join(', ') + (items.length > 3 ? ` y ${items.length - 3} más` : '')
  const stockText = stock.length === 1 ? `Inventario: ${describeLog(stock[0])}` : count(stock.length, 'movimiento de inventario', 'movimientos de inventario')

  return {
    id: main.id,
    occurredAt: logs[0].occurredAt,
    actorName: logs[0].actorName,
    module: main.module,
    action: main.action,
    title,
    summary: join(itemText, stockText, count(rest.length, 'cambio más', 'cambios más')),
    important: logs.some(isImportant),
    logs: [main, ...logs.filter(log => log !== main)],
    link: linkFor(main),
  }
}

/** Recibe los registros del más reciente al más antiguo. */
export function groupActivity(logs: SystemActivityLog[]): ActivityOperation[] {
  const groups: SystemActivityLog[][] = []
  for (const log of logs) {
    const current = groups[groups.length - 1]
    const previous = current?.[current.length - 1]
    const together = previous
      && previous.actorName === log.actorName
      && Math.abs(Date.parse(previous.occurredAt) - Date.parse(log.occurredAt)) <= SAME_OPERATION_MS
      // Dos comandas distintas nunca son la misma operación.
      && !current.some(item => orderNumber(item) && orderNumber(log) && orderNumber(item) !== orderNumber(log))
    if (together) current.push(log)
    else groups.push([log])
  }
  return groups.map(buildOperation)
}
