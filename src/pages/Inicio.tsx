import { useMemo, useEffect, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useRates } from '../context/rates-context'
import { useAuth } from '../context/auth-context'
import { MoneyWithBcv } from '../components/MoneyWithBcv'
import { CalendarPicker } from '../components/CalendarPicker'
import { DashboardPushSettings } from '../components/DashboardPushSettings'
import { useSearch } from '../context/search-context'
import { StyledSelect } from '../components/StyledSelect'
import { DashboardQuickAccess, type QuickAccessTarget } from '../components/DashboardQuickAccess'
import { LoadingSkeleton } from '../components/LoadingSkeleton'
import { canAccessModule } from '../components/navItems'
import { dateKeyInTimeZone, formatRateDate, formatVes } from '../lib/money'
import { formatProductTitle, formatSpanishText } from '../lib/textFormat'
import { getTodayStats, getOrdersWithItems, getDailySales, getDailySalesFromOrders, getProductRanking, getCredits, getPaymentMethodSales, getRecentProductionBatches, getIngredients, getPersonalAccountOptions, getActiveCashSession, getRecentCashSessionDiscrepancy, getTodayProductionYieldAlerts, syncDashboardAlertEvents, getCreditIdsPaidSince, isCreditAuthorizedOrder, isPersonalAccountOrder, type TodayStats, type FullOrder, type DailySales, type ProductRanking, type Credit, type PaymentMethodSales, type RecentProductionBatch, type Ingredient, type PersonalAccountOption, type DashboardAlertEvent, type DashboardAlertInput } from '../lib/dataService'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { getPendingWebOrders } from '../lib/publicOrders'
import { AlertDetail } from '../components/AlertDetail'
import { buildAlertDetail, delayedActiveOrders, overdueCreditList, type AlertDetailSources } from '../lib/alertDetails'
import { buildLocalAlerts, outOfStockIngredients, lowStockIngredients, IDLE_CREDIT_DAYS, UNPAID_LOOKBACK_DAYS, UNPAID_STATUSES, type LocalAlertData, type LocalAlertKey } from '../lib/dashboardAlerts'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Title, Tooltip, Legend, Filler } from 'chart.js'
import { Line, Doughnut } from 'react-chartjs-2'
import {
  ArrowLeft,
  Flame,
  Bell,
  Search,
  RefreshCw,
  TrendingUp,
  DollarSign,
  ClipboardList,
  CreditCard,
  AlertTriangle,
  UtensilsCrossed,
  X,
  CheckCheck,
  Trash2,
  ExternalLink,
} from 'lucide-react'
import Toast from '../components/Toast'
import { PageSkeleton } from '../components/PageSkeleton'
import { TruckScene } from '../pedir-v2/TruckScene'
import '../pedir-v2/street.css'
import './InicioBase.css'
import './InicioV2.css'
import '../styles/fcModal.css'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Title, Tooltip, Legend, Filler)

// Cache a nivel de módulo: al volver al Dashboard se muestran los datos de
// la última visita al instante, sin el parpadeo de "Cargando...", mientras
// se refrescan en segundo plano.
type DashboardCache = {
  stats: TodayStats | null
  dailySales: DailySales[]
  productRanking: ProductRanking[]
  credits: Credit[]
  paymentMethods: PaymentMethodSales[]
  ingredients: Ingredient[]
  personalAccounts: PersonalAccountOption[]
  recentProductionBatches: RecentProductionBatch[]
}
let inicioCache: DashboardCache | null = null
let inicioCacheOwner: string | null = null
let inicioCacheReady = false
const DASHBOARD_CACHE_KEY = 'fullchina-dashboard-cache-v2'
const DASHBOARD_CACHE_MAX_AGE_MS = 5 * 60 * 1000
const ALERTS_EXIT_ANIMATION_MS = 180

function readDashboardCache(ownerId: string | undefined) {
  const owner = ownerId ?? 'anonymous'
  if (inicioCacheOwner && inicioCacheOwner !== owner) {
    inicioCache = null
    inicioCacheReady = false
  }
  inicioCacheOwner = owner
  if (inicioCache && inicioCacheReady) return inicioCache
  try {
    const stored = localStorage.getItem(DASHBOARD_CACHE_KEY)
    if (!stored) return null
    const parsed = JSON.parse(stored) as { owner?: string; savedAt?: number; data?: DashboardCache }
    if (parsed.owner !== owner || !parsed.data || !parsed.savedAt || Date.now() - parsed.savedAt > DASHBOARD_CACHE_MAX_AGE_MS) return null
    inicioCache = parsed.data
    inicioCacheReady = true
    return inicioCache
  } catch {
    return null
  }
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Efectivo', card: 'Tarjeta / Punto', mobile: 'Pago móvil',
  transfer: 'Transferencia', binance: 'Binance', zelle: 'Zelle', other: 'Otro',
}
const DISHES = '/optimized/pedir-v2/platos'
const PAYMENT_COLORS = ['#ef4444', '#f59e0b', '#fbbf24', '#3b82f6', '#a855f7', '#10b981', '#8b5cf6']

function formatAlertDateTime(value: string) {
  return new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit', hour12: true
  }).format(new Date(value))
}

function formatCompactAlertDateTime(value: string) {
  return new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit', hour12: true
  }).format(new Date(value))
}

const RESOLVED_ALERTS_PER_PAGE = 5
const MAX_SAVED_ALERT_IDS = 200
const alertStateKey = (userId: string) => `fullchina:alerts:${userId}`

/** Alertas leídas y borradas en este dispositivo. */
function readSavedAlertState(userId: string, field: 'read' | 'dismissed'): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(alertStateKey(userId)) ?? '{}') as Record<string, unknown>
    return new Set(Array.isArray(saved[field]) ? saved[field].map(String) : [])
  } catch {
    return new Set()
  }
}

/** `ids`: una fila puede reunir dos avisos del mismo tema, como los de inventario. */
type DashboardNotification = Omit<DashboardAlertEvent, 'key'> & { key: DashboardAlertEvent['key'] | LocalAlertKey; ids?: string[] }
const notificationIds = (notification: DashboardNotification) => notification.ids ?? [notification.id]

function compactAlertDetail(notification: DashboardNotification) {
  const count = Number(notification.detail.match(/^\s*(\d+)/)?.[1] ?? 0)
  switch (notification.key) {
    case 'inventory': return `${count} producto${count === 1 ? '' : 's'} por reponer`
    case 'credits': return `${count} crédito${count === 1 ? '' : 's'} vencido${count === 1 ? '' : 's'}`
    case 'orders_delayed': return `${count} comanda${count === 1 ? '' : 's'} demorada${count === 1 ? '' : 's'}`
    case 'cash_open': return 'Caja abierta desde ayer'
    case 'production_yield': return `${count} lote${count === 1 ? '' : 's'} con merma alta`
    default: return notification.detail
  }
}

function paymentMethodLabel(method: string | null | undefined): string {
  const raw = method?.trim() ?? ''
  const normalized = raw.toLocaleLowerCase('es-VE').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const aliases: Record<string, string> = {
    efectivo: 'Efectivo', 'pago movil': 'Pago móvil', 'pago móvil': 'Pago móvil',
    'tarjeta / punto': 'Tarjeta / Punto', tarjeta: 'Tarjeta / Punto', 'punto de venta': 'Tarjeta / Punto',
    transferencia: 'Transferencia', binance: 'Binance', 'binance pay': 'Binance Pay',
    zelle: 'Zelle', otro: 'Otro', other: 'Otro', cash: 'Efectivo', card: 'Tarjeta / Punto',
    mobile: 'Pago móvil', transfer: 'Transferencia',
  }
  return PAYMENT_METHOD_LABELS[normalized] ?? aliases[normalized] ?? (raw || 'Otro método')
}

function paymentMethodsFromOrders(orders: FullOrder[]): PaymentMethodSales[] {
  const totals = new Map<string, { total: number; orderIds: Set<string> }>()
  for (const order of orders) {
    if (order.status !== 'paid') continue
    for (const payment of order.payments) {
      if (payment.method === 'personal_account') continue
      const method = String(payment.method || 'other')
      const entry = totals.get(method) ?? { total: 0, orderIds: new Set<string>() }
      entry.total += payment.amount
      entry.orderIds.add(order.id)
      totals.set(method, entry)
    }
  }
  return [...totals].map(([method, entry]) => ({ method, total: entry.total, count: entry.orderIds.size }))
    .sort((a, b) => b.total - a.total)
}

function offsetDateKey(dateKey: string, offset: number) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
}

function weekStartDateKey(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`)
  const daysSinceMonday = (date.getDay() + 6) % 7
  return offsetDateKey(dateKey, -daysSinceMonday)
}

function chartEndDateKey(selectedDate: string, days: number) {
  return days === 7 ? offsetDateKey(weekStartDateKey(selectedDate), 6) : selectedDate
}

function formatDashboardDate(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString('es-VE', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}

function dashboardDayName(dateKey: string, todayKey: string) {
  if (dateKey === todayKey) return 'hoy'
  if (dateKey === offsetDateKey(todayKey, -1)) return 'ayer'
  return formatDashboardDate(dateKey)
}

function rankProductsForOrders(orders: FullOrder[], imageRanking: ProductRanking[]): ProductRanking[] {
  const imagesByName = new Map(imageRanking.map(item => [item.name, item.imageUrl]))
  const totals = new Map<string, ProductRanking>()
  for (const order of orders) {
    if (order.status !== 'paid' || isPersonalAccountOrder(order)) continue
    for (const item of order.items ?? []) {
      const current = totals.get(item.productName) ?? {
        name: item.productName, emoji: item.emoji, imageUrl: imagesByName.get(item.productName) ?? null, count: 0, revenue: 0,
      }
      current.count += item.quantity
      current.revenue += item.quantity * item.unitPrice
      totals.set(item.productName, current)
    }
  }
  return [...totals.values()].sort((a, b) => b.revenue - a.revenue)
}

function optimizedDashboardProductImage(imageUrl: string | null) {
  if (!imageUrl) return null
  const match = imageUrl.match(/^\/productos\/([^/?#]+)\.(?:png|jpe?g|webp)([?#].*)?$/i)
  return match ? `/optimized/productos/${match[1]}.webp${match[2] || ''}` : imageUrl
}

export function Inicio() {
  const { user } = useAuth()
  const initialCache = readDashboardCache(user?.id)
  const { open: openSearch } = useSearch()
  const { bcvRate, nextBcvRate, nextBcvUpdatedAt, updatedAt: bcvUpdatedAt, stale: bcvStale, loading: bcvLoading, refresh: refreshBcv } = useRates()
  const bcvRateDate = bcvUpdatedAt ? dateKeyInTimeZone(new Date(bcvUpdatedAt)) : null
  const isNextBcvRate = Boolean(bcvRateDate && bcvRateDate > dateKeyInTimeZone())
  const nextBcvRateLabel = nextBcvRate && nextBcvUpdatedAt
    ? `Próxima disponible: $1 = ${formatVes(nextBcvRate)} desde ${formatRateDate(nextBcvUpdatedAt)}.`
    : null
  const bcvRateHelp = isNextBcvRate
    ? `Tasa próxima: $1 = ${formatVes(bcvRate ?? 0)} desde ${formatRateDate(bcvUpdatedAt)}.`
    : nextBcvRateLabel
      ?? `Próxima tasa pendiente de publicación. Última tasa disponible: ${formatRateDate(bcvUpdatedAt)}.`
  // La píldora muestra solo la tasa; el detalle queda en el globo de ayuda.
  const bcvShortNote = bcvRate && bcvStale ? 'guardada' : null
  const [selectedDate, setSelectedDate] = useState(() => dateKeyInTimeZone())
  const selectedDateRef = useRef(selectedDate)
  const changeSelectedDate = (date: string) => {
    selectedDateRef.current = date
    setSelectedDate(date)
  }
  const [selectedDayOrders, setSelectedDayOrders] = useState<FullOrder[]>([])
  const [liveRefreshVersion, setLiveRefreshVersion] = useState(0)
  const [selectedDayLoading, setSelectedDayLoading] = useState(true)
  const [selectedDayError, setSelectedDayError] = useState('')
  const [dailySales, setDailySales] = useState<DailySales[]>(initialCache?.dailySales ?? [])
  const [productRanking, setProductRanking] = useState<ProductRanking[]>(initialCache?.productRanking ?? [])
  const [credits, setCredits] = useState<Credit[]>(initialCache?.credits ?? [])
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSales[]>(initialCache?.paymentMethods ?? [])
  const [personalAccounts, setPersonalAccounts] = useState<PersonalAccountOption[]>(initialCache?.personalAccounts ?? [])
  const [recentProductionBatches, setRecentProductionBatches] = useState<RecentProductionBatch[]>(initialCache?.recentProductionBatches ?? [])
  const [recentProductionLoadState, setRecentProductionLoadState] = useState<'loading' | 'ready' | 'error'>(initialCache?.recentProductionBatches ? 'ready' : 'loading')
  const [ingredients, setIngredients] = useState<Ingredient[]>(initialCache?.ingredients ?? [])
  const [loading, setLoading] = useState(!initialCache)
  const [sectionLoading, setSectionLoading] = useState({ sales: !initialCache, payments: !initialCache, ranking: !initialCache, inventory: !initialCache?.ingredients, credits: !initialCache })
  const [inventorySectionError, setInventorySectionError] = useState(false)
  const [chartLoading, setChartLoading] = useState(false)
  const [salesRange, setSalesRange] = useState(7)
  const selectedDateToday = dateKeyInTimeZone()
  const selectedDayLabel = dashboardDayName(selectedDate, selectedDateToday)
  const selectedDayDisplay = selectedDate === selectedDateToday || selectedDate === offsetDateKey(selectedDateToday, -1)
    ? `${selectedDayLabel[0].toUpperCase()}${selectedDayLabel.slice(1)}`
    : formatDashboardDate(selectedDate)
  const selectedWeekStart = weekStartDateKey(selectedDate)
  const selectedWeekEnd = offsetDateKey(selectedWeekStart, 6)
  const selectedWeekDates = Array.from({ length: 7 }, (_, index) => offsetDateKey(selectedWeekStart, index))
  const selectedWeekStartDate = new Date(`${selectedWeekStart}T12:00:00`)
  const selectedWeekEndDate = new Date(`${selectedWeekEnd}T12:00:00`)
  const selectedWeekLabel = `Esta semana · ${selectedWeekStartDate.toLocaleDateString('es-VE', { day: 'numeric' })}–${selectedWeekEndDate.toLocaleDateString('es-VE', { day: 'numeric', month: 'short' }).replace('.', '')}`
  const isSelectedToday = selectedDate === selectedDateToday
  const [activeQuickAccess, setActiveQuickAccess] = useState<QuickAccessTarget | null>(null)
  const [dashboardError, setDashboardError] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsClosing, setNotificationsClosing] = useState(false)
  const [mobileNotifications, setMobileNotifications] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const notificationsCloseTimer = useRef<number | null>(null)
  const [notificationEvents, setNotificationEvents] = useState<DashboardAlertEvent[] | null>(null)
  const [localNotificationDetectedAt, setLocalNotificationDetectedAt] = useState<Record<string, string>>({})
  const [notificationFallbackTimestamp] = useState(() => new Date().toISOString())
  const [readNotificationIds, setReadNotificationIds] = useState<Set<string>>(() => readSavedAlertState(user?.id ?? 'anonymous', 'read'))
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<Set<string>>(() => readSavedAlertState(user?.id ?? 'anonymous', 'dismissed'))
  const [showResolvedAlerts, setShowResolvedAlerts] = useState(false)
  const [openAlert, setOpenAlert] = useState<DashboardNotification | null>(null)
  const [loadedAlertSources, setLoadedAlertSources] = useState<Pick<AlertDetailSources, 'delayedOrders' | 'yieldBatches'>>({ delayedOrders: [], yieldBatches: [] })
  const [resolvedAlertsPage, setResolvedAlertsPage] = useState(0)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string | null>(null)
  const [todayOrdersOpen, setTodayOrdersOpen] = useState(false)
  const [expandedPaymentOrderId, setExpandedPaymentOrderId] = useState<string | null>(null)

  const openNotifications = useCallback(() => {
    if (notificationsCloseTimer.current !== null) {
      window.clearTimeout(notificationsCloseTimer.current)
      notificationsCloseTimer.current = null
    }
    setNotificationsClosing(false)
    setShowResolvedAlerts(false)
    setResolvedAlertsPage(0)
    setOpenAlert(null)
    setNotificationsOpen(true)
  }, [])

  const closeNotifications = useCallback(() => {
    if (!notificationsOpen || notificationsClosing) return
    setNotificationsClosing(true)
    notificationsCloseTimer.current = window.setTimeout(() => {
      setNotificationsOpen(false)
      setNotificationsClosing(false)
      notificationsCloseTimer.current = null
    }, ALERTS_EXIT_ANIMATION_MS)
  }, [notificationsClosing, notificationsOpen])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const syncViewport = (event: MediaQueryListEvent) => setMobileNotifications(event.matches)
    setMobileNotifications(media.matches)
    media.addEventListener('change', syncViewport)
    return () => media.removeEventListener('change', syncViewport)
  }, [])

  useEffect(() => {
    if (!notificationsOpen || !mobileNotifications) return
    const main = document.querySelector<HTMLElement>('.app-main')
    const previousMainOverflow = main?.style.overflowY ?? ''
    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    if (main) main.style.overflowY = 'hidden'
    document.body.style.overflow = 'hidden'
    document.body.classList.add('db-alerts-open')
    document.documentElement.style.overflow = 'hidden'
    return () => {
      if (main) main.style.overflowY = previousMainOverflow
      document.body.style.overflow = previousBodyOverflow
      document.body.classList.remove('db-alerts-open')
      document.documentElement.style.overflow = previousRootOverflow
    }
  }, [mobileNotifications, notificationsOpen])

  useEffect(() => () => {
    if (notificationsCloseTimer.current !== null) window.clearTimeout(notificationsCloseTimer.current)
  }, [])

  const fetchData = useCallback(async (days: number = 7, silent = false) => {
    inicioCache ??= { stats: null, dailySales: [], productRanking: [], credits: [], paymentMethods: [], ingredients: [], personalAccounts: [], recentProductionBatches: [] }
    if (!silent) {
      setLoading(true)
      setSectionLoading(previous => ({ ...previous, sales: true, payments: true, inventory: true, credits: true }))
    }
    setDashboardError('')
    try {
      // El KPI/modal de comandas representa todas las órdenes creadas en el
      // día de Caracas, incluidas las que siguen pendientes de pago.
      const todayKey = dateKeyInTimeZone()
      const dayStart = new Date(`${todayKey}T00:00:00-04:00`)
      const dayEnd = new Date(dayStart)
      dayEnd.setDate(dayEnd.getDate() + 1)
      // Only the two values used by the first dashboard summary gate the
      // initial screen. Start the rest at the same time, but let them hydrate
      // their own sections once the headline figures are ready.
      const loadSection = <T,>(promise: Promise<T>, section: 'sales' | 'payments' | 'inventory' | 'credits') => promise.then(value => {
        if (section === 'sales' && selectedDateRef.current === dateKeyInTimeZone()) setDailySales(value as DailySales[])
        if (section === 'credits') setCredits(value as Credit[])
        if (section === 'inventory') {
          setIngredients(value as Ingredient[])
          setInventorySectionError(false)
        }
        if (section === 'payments') setPaymentMethods(value as PaymentMethodSales[])
        setSectionLoading(previous => ({ ...previous, [section]: false }))
        return value
      }, error => {
        setSectionLoading(previous => ({ ...previous, [section]: false }))
        if (section === 'inventory') setInventorySectionError(true)
        throw error
      })
      const secondaryDataPromise = Promise.allSettled([
        loadSection(getDailySales(days), 'sales'),
        loadSection(getCredits(true), 'credits'),
        loadSection(getPaymentMethodSales(), 'payments'),
        loadSection(getIngredients(), 'inventory'),
        getPersonalAccountOptions(),
        getActiveCashSession(),
        getRecentCashSessionDiscrepancy(),
        getTodayProductionYieldAlerts(),
      ])
      const [statsResult, ordersResult] = await Promise.allSettled([
        getTodayStats(),
        getOrdersWithItems(dayStart.toISOString(), dayEnd.toISOString(), true),
      ])

      inicioCache = {
        stats: statsResult.status === 'fulfilled' ? statsResult.value : inicioCache?.stats ?? null,
        dailySales: inicioCache?.dailySales ?? [],
        productRanking: inicioCache?.productRanking ?? [],
        credits: inicioCache?.credits ?? [],
        paymentMethods: inicioCache?.paymentMethods ?? [],
        ingredients: inicioCache?.ingredients ?? [],
        personalAccounts: inicioCache?.personalAccounts ?? [],
        recentProductionBatches: inicioCache?.recentProductionBatches ?? [],
      }
      const persistDashboardCache = () => {
        try {
          localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({ owner: user?.id ?? 'anonymous', savedAt: Date.now(), data: inicioCache }))
        } catch { /* El dashboard sigue funcionando si el almacenamiento está lleno o deshabilitado. */ }
      }

      // Remove the full-page skeleton as soon as the essential summary data
      // has arrived; charts and secondary panels continue loading in parallel.
      if (!silent) setLoading(false)

      const [salesResult, creditsResult, paymentResult, ingredientsResult, personalAccountsResult, activeCashResult, cashDiscrepancyResult, productionAlertsResult] = await secondaryDataPromise
      let resolvedDailySales = salesResult.status === 'fulfilled' ? salesResult.value : inicioCache!.dailySales
      const todaySalesInChart = resolvedDailySales.find(day => day.date === todayKey)?.total ?? 0
      // Si el resumen (RPC) sí encontró ventas de hoy pero el gráfico las
      // presenta en cero, recompón la serie desde pagos de órdenes; así no
      // dependemos de una función SQL remota posiblemente desactualizada.
      if (selectedDateRef.current === todayKey && statsResult.status === 'fulfilled' && statsResult.value.totalSales > 0 && Math.abs(todaySalesInChart - statsResult.value.totalSales) > 0.01) {
        try {
          resolvedDailySales = await getDailySalesFromOrders(days)
        } catch (fallbackError) {
          console.error('No se pudo recomponer la serie diaria desde las órdenes:', fallbackError)
        }
      }
      if (selectedDateRef.current === todayKey && (salesResult.status === 'fulfilled' || resolvedDailySales !== inicioCache!.dailySales)) setDailySales(resolvedDailySales)
      if (creditsResult.status === 'fulfilled') setCredits(creditsResult.value)
      const orderPaymentMethods = ordersResult.status === 'fulfilled' ? paymentMethodsFromOrders(ordersResult.value) : []
      const rpcPayments = paymentResult.status === 'fulfilled' ? paymentResult.value : []
      const rpcPaymentTotal = rpcPayments.reduce((sum, payment) => sum + payment.total, 0)
      const orderPaymentTotal = orderPaymentMethods.reduce((sum, payment) => sum + payment.total, 0)
      const rpcPaymentsDisagree = statsResult.status === 'fulfilled'
        && Math.abs(rpcPaymentTotal - statsResult.value.totalSales) > 0.01
      const useOrderPaymentFallback = orderPaymentMethods.length > 0
        && (rpcPayments.length === 0 || (rpcPaymentsDisagree && Math.abs(orderPaymentTotal - statsResult.value.totalSales) <= 0.01))
      const resolvedPaymentMethods = useOrderPaymentFallback ? orderPaymentMethods : rpcPayments
      setPaymentMethods(resolvedPaymentMethods)
      if (ingredientsResult.status === 'fulfilled') setIngredients(ingredientsResult.value)
      if (personalAccountsResult.status === 'fulfilled') setPersonalAccounts(personalAccountsResult.value)

      {
        const observedKeys: DashboardAlertInput['key'][] = []
        const alertInputs: DashboardAlertInput[] = []
        const todayDate = dateKeyInTimeZone()
        if (ingredientsResult.status === 'fulfilled') {
          observedKeys.push('inventory')
          const unavailableIngredients = outOfStockIngredients(ingredientsResult.value)
          if (unavailableIngredients.length) alertInputs.push({ key: 'inventory', title: 'Inventario requiere atención', detail: `${unavailableIngredients.length} producto${unavailableIngredients.length === 1 ? '' : 's'} agotado${unavailableIngredients.length === 1 ? '' : 's'} o con saldo negativo`, path: '/inventario', tone: 'critical' })
        }
        if (creditsResult.status === 'fulfilled') {
          observedKeys.push('credits')
          const overdueCredits = overdueCreditList(creditsResult.value, todayDate)
          if (overdueCredits.length) alertInputs.push({ key: 'credits', title: 'Créditos vencidos', detail: `${overdueCredits.length} crédito${overdueCredits.length === 1 ? '' : 's'} con saldo pendiente y fecha vencida`, path: '/clientes', tone: 'warning' })
        }
        if (ordersResult.status === 'fulfilled') {
          observedKeys.push('orders_delayed')
          const delayedOrders = delayedActiveOrders(ordersResult.value, Date.now())
          setLoadedAlertSources(previous => ({ ...previous, delayedOrders: ordersResult.value }))
          if (delayedOrders.length) alertInputs.push({ key: 'orders_delayed', title: 'Comandas demoradas', detail: `${delayedOrders.length} comanda${delayedOrders.length === 1 ? '' : 's'} activa${delayedOrders.length === 1 ? '' : 's'} sin avanzar por 20 minutos o más`, path: '/comandas', tone: 'warning' })
        }
        if (activeCashResult.status === 'fulfilled') {
          observedKeys.push('cash_open')
          const activeCashSession = activeCashResult.value
          const cashSessionFromPriorDay = activeCashSession && dateKeyInTimeZone(new Date(activeCashSession.openedAt)) < todayDate
          if (cashSessionFromPriorDay) alertInputs.push({ key: 'cash_open', title: 'Caja sin cerrar desde ayer', detail: `La caja permanece abierta desde ${formatAlertDateTime(activeCashSession.openedAt)}`, path: '/caja-operativa', tone: 'warning' })
        }
        if (cashDiscrepancyResult.status === 'fulfilled') {
          observedKeys.push('cash_discrepancy')
          const cashDiscrepancy = cashDiscrepancyResult.value
          if (cashDiscrepancy) alertInputs.push({ key: 'cash_discrepancy', title: 'Diferencia en el último cierre', detail: `Sesión #${cashDiscrepancy.sessionNumber}: $${Math.abs(cashDiscrepancy.differenceUsd ?? 0).toFixed(2)} USD · Bs. ${formatVes(Math.abs(cashDiscrepancy.differenceVes ?? 0))}`, path: '/caja-operativa', tone: 'critical' })
        }
        if (productionAlertsResult.status === 'fulfilled') {
          observedKeys.push('production_yield')
          const highWasteBatches = productionAlertsResult.value
          setLoadedAlertSources(previous => ({ ...previous, yieldBatches: highWasteBatches }))
          if (highWasteBatches.length) alertInputs.push({ key: 'production_yield', title: 'Merma de producción elevada', detail: `${highWasteBatches.length} lote${highWasteBatches.length === 1 ? '' : 's'} de hoy ${highWasteBatches.length === 1 ? 'superó' : 'superaron'} el 10% de merma`, path: '/produccion', tone: 'warning' })
        }
        setLocalNotificationDetectedAt(previous => {
          const next = { ...previous }
          const activeKeys = new Set(alertInputs.map(alert => alert.key))
          for (const key of observedKeys) {
            if (activeKeys.has(key)) next[key] ??= new Date().toISOString()
            else delete next[key]
          }
          return next
        })
        try {
          if (observedKeys.length) setNotificationEvents(await syncDashboardAlertEvents(alertInputs, observedKeys))
        } catch (alertError) {
          // The local dashboard remains useful while the database migration is pending.
          setNotificationEvents(null)
          console.error('No se pudo guardar el historial de alertas:', alertError)
        }
      }

      inicioCache = {
        ...inicioCache!,
        dailySales: resolvedDailySales,
        credits: creditsResult.status === 'fulfilled' ? creditsResult.value : inicioCache!.credits,
        paymentMethods: resolvedPaymentMethods.length > 0 || paymentResult.status === 'fulfilled' ? resolvedPaymentMethods : inicioCache!.paymentMethods,
        ingredients: ingredientsResult.status === 'fulfilled' ? ingredientsResult.value : inicioCache!.ingredients,
        personalAccounts: personalAccountsResult.status === 'fulfilled' ? personalAccountsResult.value : inicioCache!.personalAccounts,
      }
      inicioCacheReady = true
      persistDashboardCache()

      const failedResults = [statsResult, ordersResult, salesResult, creditsResult, paymentResult, ingredientsResult, personalAccountsResult]
        .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failedResults.length > 0) {
        console.error('Errores parciales del dashboard:', failedResults.map(result => result.reason))
        setDashboardError(`${failedResults.length} sección${failedResults.length === 1 ? '' : 'es'} no ${failedResults.length === 1 ? 'pudo' : 'pudieron'} actualizarse. El resto de la información sigue disponible.`)
      }
    } catch (e) {
      console.error('Error:', e)
      setDashboardError('No pudimos actualizar todos los datos del dashboard. Puedes reintentar sin perder la información visible.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [user?.id])

  const retryInventorySection = useCallback(async () => {
    setInventorySectionError(false)
    setSectionLoading(previous => ({ ...previous, inventory: true }))
    try {
      const data = await getIngredients()
      setIngredients(data)
      if (inicioCache) {
        inicioCache = { ...inicioCache, ingredients: data }
        try { localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({ owner: user?.id ?? 'anonymous', savedAt: Date.now(), data: inicioCache })) } catch { /* cache opcional */ }
      }
    } catch (error) {
      console.error('No se pudieron cargar las alertas de inventario:', error)
      setInventorySectionError(true)
    } finally {
      setSectionLoading(previous => ({ ...previous, inventory: false }))
    }
  }, [user?.id])

  const handleSalesRangeChange = useCallback(async (days: number) => {
    setSalesRange(days)
    setChartLoading(true)
    setDashboardError('')
    try {
      const salesData = selectedDate === selectedDateToday
        ? await getDailySales(days)
        : await getDailySalesFromOrders(days, chartEndDateKey(selectedDate, days))
      setDailySales(salesData)
      if (days === 7 && inicioCache) {
        inicioCache = { ...inicioCache, dailySales: salesData }
        try { localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({ owner: user?.id ?? 'anonymous', savedAt: Date.now(), data: inicioCache })) } catch { /* opcional */ }
      }
    } catch (e) {
      console.error('Error actualizando el rango de ventas:', e)
      setDashboardError('No pudimos actualizar el período de ventas. Intenta nuevamente.')
    } finally {
      setChartLoading(false)
    }
  }, [selectedDate, selectedDateToday, user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])
  useLiveDataRefresh('dashboard', async () => {
    await fetchData(salesRange, true)
    setLiveRefreshVersion(version => version + 1)
  })

  useEffect(() => {
    let cancelled = false
    setSelectedDayLoading(true)
    setSelectedDayError('')
    setChartLoading(true)
    const start = new Date(`${selectedDate}T00:00:00-04:00`)
    const end = new Date(`${offsetDateKey(selectedDate, 1)}T00:00:00-04:00`)
    void Promise.allSettled([
      getOrdersWithItems(start.toISOString(), end.toISOString(), true),
      getDailySalesFromOrders(salesRange, chartEndDateKey(selectedDate, salesRange)),
    ]).then(([ordersResult, salesResult]) => {
      if (cancelled) return
      if (ordersResult.status === 'fulfilled') setSelectedDayOrders(ordersResult.value)
      else {
        setSelectedDayOrders([])
        setSelectedDayError('No se pudieron cargar las comandas de esa fecha. Intenta actualizar.')
      }
      if (salesResult.status === 'fulfilled') setDailySales(salesResult.value)
      else setSelectedDayError(current => current || 'No se pudo cargar el gráfico para esa fecha.')
      setSelectedDayLoading(false)
      setChartLoading(false)
    })
    return () => { cancelled = true }
  }, [selectedDate, salesRange, liveRefreshVersion])

  // Secciones que aparecen más abajo no bloquean el primer render del tablero.
  useEffect(() => {
    let cancelled = false
    void Promise.allSettled([getProductRanking(), getRecentProductionBatches(3)]).then(([ranking, recentProduction]) => {
      if (cancelled) return
      if (ranking.status === 'fulfilled') setProductRanking(ranking.value)
      if (recentProduction.status === 'fulfilled') {
        setRecentProductionBatches(recentProduction.value)
        setRecentProductionLoadState('ready')
      } else {
        setRecentProductionLoadState('error')
        console.error('No se pudieron cargar las últimas producciones:', recentProduction.reason)
      }
      if (inicioCache) {
        inicioCache = {
          ...inicioCache,
          productRanking: ranking.status === 'fulfilled' ? ranking.value : inicioCache.productRanking,
          recentProductionBatches: recentProduction.status === 'fulfilled' ? recentProduction.value : inicioCache.recentProductionBatches,
        }
        setSectionLoading(previous => ({ ...previous, ranking: false }))
        if (inicioCacheReady) {
          try { localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({ owner: user?.id ?? 'anonymous', savedAt: Date.now(), data: inicioCache })) } catch { /* caché opcional */ }
        }
      }
      else setSectionLoading(previous => ({ ...previous, ranking: false }))
    })
    return () => { cancelled = true }
  }, [liveRefreshVersion, user?.id])

  const ordersOnSelectedDay = useMemo(() =>
    selectedDayOrders.filter(order => dateKeyInTimeZone(new Date(order.createdAt)) === selectedDate),
    [selectedDate, selectedDayOrders]
  )
  const paidOrdersOnSelectedDay = useMemo(() => ordersOnSelectedDay.filter(order => order.status === 'paid' && !isPersonalAccountOrder(order)), [ordersOnSelectedDay])
  const creditOrdersOnSelectedDay = useMemo(() => ordersOnSelectedDay.filter(order => isCreditAuthorizedOrder(order) && !isPersonalAccountOrder(order)), [ordersOnSelectedDay])
  const totalSales = useMemo(() => paidOrdersOnSelectedDay.reduce((sum, order) => sum + order.payments.reduce((paymentSum, payment) => paymentSum + (payment.method === 'personal_account' ? 0 : payment.amount), 0), 0), [paidOrdersOnSelectedDay])
  const ordersCount = ordersOnSelectedDay.length
  const averageTicket = paidOrdersOnSelectedDay.length > 0 ? totalSales / paidOrdersOnSelectedDay.length : 0
  const selectedPaymentMethods = useMemo(() => paymentMethodsFromOrders(ordersOnSelectedDay), [ordersOnSelectedDay])
  const selectedProductRanking = useMemo(() => rankProductsForOrders(ordersOnSelectedDay, productRanking), [ordersOnSelectedDay, productRanking])
  const pendingCredits = useMemo(
    () => credits.filter(c => c.status !== 'paid').sort((a, b) => b.balancePending - a.balancePending),
    [credits]
  )
  const totalPendingCredits = pendingCredits.reduce((s, c) => s + c.balancePending, 0)
  const todayReceivableCredits = useMemo(() => {
    const todayCreditOrderIds = new Set(creditOrdersOnSelectedDay.map(order => order.id))
    return pendingCredits.filter(credit => credit.balancePending > 0 && credit.orderId && todayCreditOrderIds.has(credit.orderId))
  }, [creditOrdersOnSelectedDay, pendingCredits])
  const todayReceivables = todayReceivableCredits.reduce((sum, credit) => sum + credit.balancePending, 0)
  const todayReceivableOrderCount = new Set(todayReceivableCredits.map(credit => credit.orderId)).size
  const personalAccountTotals = useMemo(() => {
    const accountNames = new Map(personalAccounts.map(account => [account.id, account.name]))
    const totals = new Map<string, { name: string; total: number }>()
    for (const order of ordersOnSelectedDay) {
      for (const payment of order.payments) {
        if (payment.method !== 'personal_account') continue
        const id = payment.personalAccountId ?? 'unassigned'
        const current = totals.get(id)
        totals.set(id, {
          name: id === 'unassigned' ? 'Cuenta personal sin asignar' : accountNames.get(id) ?? 'Cuenta personal',
          total: (current?.total ?? 0) + payment.amount,
        })
      }
    }
    return [...totals.entries()].map(([id, account]) => ({ id, ...account })).filter(account => account.total > 0)
  }, [ordersOnSelectedDay, personalAccounts])
  const lowStockItems = useMemo(() => [...ingredients].sort((a, b) => a.currentStock - b.currentStock).slice(0, 5), [ingredients])
  const dashboardPaymentMethods = selectedDate === selectedDateToday && paymentMethods.length > 0
    ? paymentMethods
    : selectedPaymentMethods
  const paymentTotal = useMemo(() => dashboardPaymentMethods.reduce((s, m) => s + m.total, 0), [dashboardPaymentMethods])
  const hasAccess = useCallback((path: string) => canAccessModule(path, user?.role, user?.allowedModules), [user?.role, user?.allowedModules])
  const openQuickAccess = (path: string, state?: unknown) => setActiveQuickAccess({ path, state })
  const closeQuickAccess = useCallback(() => setActiveQuickAccess(null), [])
  const currentNotifications = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; path: string; tone: 'critical' | 'warning' }> = []
    const unavailableItems = outOfStockIngredients(ingredients)
    if (unavailableItems.length > 0 && hasAccess('/inventario')) {
      items.push({
        id: 'inventory',
        title: 'Inventario requiere atención',
        detail: `${unavailableItems.length} producto${unavailableItems.length === 1 ? '' : 's'} agotado${unavailableItems.length === 1 ? '' : 's'} o con saldo negativo`,
        path: '/inventario',
        tone: 'critical',
      })
    }
    const todayDate = dateKeyInTimeZone()
    const overdueCredits = pendingCredits.filter(credit => credit.balancePending > 0 && credit.dueDate && credit.dueDate < todayDate)
    if (overdueCredits.length > 0 && hasAccess('/clientes')) {
      items.push({
        id: 'credits',
        title: 'Créditos vencidos',
        detail: `${overdueCredits.length} crédito${overdueCredits.length === 1 ? '' : 's'} con saldo pendiente y fecha vencida`,
        path: '/clientes',
        tone: 'warning',
      })
    }
    return items
  }, [hasAccess, ingredients, pendingCredits])
  const [localAlertSources, setLocalAlertSources] = useState<{ webOrders?: LocalAlertData['webOrders']; unpaidOrders?: FullOrder[]; recentlyPaidIds?: string[] }>({})
  const [alertClock, setAlertClock] = useState(() => Date.now())
  useEffect(() => {
    // Los plazos se cumplen aunque no cambie ningún dato.
    const timer = window.setInterval(() => setAlertClock(Date.now()), 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    let cancelled = false
    const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    void Promise.allSettled([
      getPendingWebOrders(),
      getOrdersWithItems(daysAgo(UNPAID_LOOKBACK_DAYS), undefined, true, UNPAID_STATUSES),
      getCreditIdsPaidSince(daysAgo(IDLE_CREDIT_DAYS)),
    ]).then(([web, unpaid, paid]) => {
      if (cancelled) return
      setAlertClock(Date.now())
      setLocalAlertSources({
        webOrders: web.status === 'fulfilled' ? web.value : undefined,
        unpaidOrders: unpaid.status === 'fulfilled' ? unpaid.value : undefined,
        recentlyPaidIds: paid.status === 'fulfilled' ? paid.value : undefined,
      })
      for (const result of [web, unpaid, paid]) {
        if (result.status === 'rejected') console.error('No se pudo revisar una alerta:', result.reason)
      }
    })
    return () => { cancelled = true }
  }, [liveRefreshVersion])
  const localAlerts = useMemo(() => buildLocalAlerts({
    webOrders: localAlertSources.webOrders,
    unpaidOrders: localAlertSources.unpaidOrders,
    ingredients: ingredients.length ? ingredients : undefined,
    idleCredits: localAlertSources.recentlyPaidIds && credits.length ? { credits, recentlyPaidIds: localAlertSources.recentlyPaidIds } : undefined,
  }, new Date(alertClock), dateKeyInTimeZone(new Date(alertClock))), [alertClock, credits, ingredients, localAlertSources])
  const notifications = useMemo(() => {
    const addLocalDetectionTime = (notification: DashboardAlertEvent) => {
      const localTimestamp = localNotificationDetectedAt[notification.key] ?? notificationFallbackTimestamp
      return {
        ...notification,
        detectedAt: notification.detectedAt || localTimestamp,
        lastDetectedAt: notification.lastDetectedAt || localTimestamp,
      }
    }
    const recorded: DashboardNotification[] = notificationEvents
      ? notificationEvents.map(addLocalDetectionTime)
      : currentNotifications.map(notification => addLocalDetectionTime({
          ...notification,
          key: notification.id as DashboardAlertEvent['key'],
          detectedAt: '',
          lastDetectedAt: '',
          resolvedAt: null,
        }))
    // Sin historial no se sabe desde cuándo: no se muestra hora.
    const computed: DashboardNotification[] = Object.values(localAlerts)
      .flatMap(alert => alert ? [{ ...alert, detectedAt: '', lastDetectedAt: '', resolvedAt: null }] : [])
    return [...computed, ...recorded]
  }, [currentNotifications, localAlerts, localNotificationDetectedAt, notificationEvents, notificationFallbackTimestamp])
  const visibleNotifications = useMemo(
    () => notifications.filter(notification => hasAccess(notification.path) && !dismissedNotificationIds.has(notification.id)),
    [hasAccess, notifications, dismissedNotificationIds]
  )
  /* Agotados y "quedan pocos" son un solo tema: se muestran como una sola alerta. */
  const pendingNotifications = useMemo(() => {
    const pending = visibleNotifications.filter(notification => !notification.resolvedAt)
    const stock = pending.filter(notification => notification.key === 'inventory' || notification.key === 'low_stock')
    if (!stock.length) return pending
    const out = outOfStockIngredients(ingredients).length
    const low = lowStockIngredients(ingredients).length
    const main = stock.find(notification => notification.key === 'inventory') ?? stock[0]
    const merged: DashboardNotification = {
      ...main,
      ids: stock.map(notification => notification.id),
      title: 'Inventario',
      detail: [out ? `${out} agotado${out === 1 ? '' : 's'}` : '', low ? `${low} con poca existencia` : ''].filter(Boolean).join(' · ') || main.detail,
    }
    return pending.flatMap(notification => notification === main ? [merged] : stock.includes(notification) ? [] : [notification])
  }, [visibleNotifications, ingredients])
  const resolvedNotifications = visibleNotifications.filter(notification => notification.resolvedAt)
  const resolvedPageCount = Math.max(1, Math.ceil(resolvedNotifications.length / RESOLVED_ALERTS_PER_PAGE))
  const resolvedPage = Math.min(resolvedAlertsPage, resolvedPageCount - 1)
  const viewingResolved = showResolvedAlerts && resolvedNotifications.length > 0
  const listedNotifications = viewingResolved
    ? resolvedNotifications.slice(resolvedPage * RESOLVED_ALERTS_PER_PAGE, (resolvedPage + 1) * RESOLVED_ALERTS_PER_PAGE)
    : pendingNotifications
  const activeNotificationCount = pendingNotifications.length
  const unreadNotificationCount = pendingNotifications.filter(notification => !notificationIds(notification).every(id => readNotificationIds.has(id))).length

  // Se guardan los avisos del historial y los "local:", cuyo id cambia con los
  // afectados. Los de respaldo usan siempre el mismo id y, si se guardaran, no
  // volverían a aparecer nunca. Lo que aún no se ha revisado se conserva.
  useEffect(() => {
    const userId = user?.id ?? 'anonymous'
    const known = notificationEvents && new Set(notificationEvents.map(notification => notification.id))
    const keep = (ids: Set<string>, field: 'read' | 'dismissed') => {
      const saved = readSavedAlertState(userId, field)
      return [...ids].filter(id => {
        if (id.startsWith('local:')) {
          const current = localAlerts[id.split(':')[1] as LocalAlertKey]
          return current === undefined || current?.id === id
        }
        return known ? known.has(id) : saved.has(id)
      }).slice(-MAX_SAVED_ALERT_IDS)
    }
    const next = JSON.stringify({ read: keep(readNotificationIds, 'read'), dismissed: keep(dismissedNotificationIds, 'dismissed') })
    try {
      localStorage.setItem(alertStateKey(userId), next)
    } catch { /* Sin almacenamiento, se recuerda solo mientras la pantalla siga abierta. */ }
  }, [notificationEvents, localAlerts, readNotificationIds, dismissedNotificationIds, user?.id])

  const markNotificationsAsRead = () => {
    setReadNotificationIds(previous => new Set([...previous, ...visibleNotifications.map(notification => notification.id)]))
  }

  const markNotificationAsRead = (notification: DashboardNotification) => {
    setReadNotificationIds(previous => new Set([...previous, ...notificationIds(notification)]))
  }

  const dismissNotification = (notification: DashboardNotification) => {
    setDismissedNotificationIds(previous => new Set([...previous, ...notificationIds(notification)]))
  }

  const dismissAllNotifications = () => {
    const shown = viewingResolved ? resolvedNotifications : pendingNotifications
    setDismissedNotificationIds(previous => new Set([...previous, ...shown.flatMap(notificationIds)]))
  }

  const paymentMethodDetails = useMemo(() => {
    if (!selectedPaymentMethod) return []
    return paidOrdersOnSelectedDay.flatMap(order => order.payments
      .filter(payment => payment.method === selectedPaymentMethod)
      .map(payment => ({ order, payment })))
  }, [paidOrdersOnSelectedDay, selectedPaymentMethod])

  useEffect(() => {
    const modalOpen = Boolean(selectedPaymentMethod || todayOrdersOpen)
    if (!modalOpen) return
    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedPaymentMethod(null)
        setTodayOrdersOpen(false)
      }
    }
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedPaymentMethod, todayOrdersOpen])

  const recentOrders = useMemo(() => {
    return paidOrdersOnSelectedDay.slice(0, 5)
  }, [paidOrdersOnSelectedDay])

  const chartData = useMemo(() => {
    const labels = dailySales.map(day => new Date(day.date + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' }))
    const data = dailySales.map(day => day.total)

    return {
      labels,
      datasets: [{
        label: 'Ventas ($)',
        data,
        borderColor: '#ef4444',
        backgroundColor: (context: { chart: { ctx: CanvasRenderingContext2D } }) => {
          const ctx = context.chart.ctx
          const gradient = ctx.createLinearGradient(0, 0, 0, 200)
          gradient.addColorStop(0, 'rgba(239, 68, 68, 0.3)')
          gradient.addColorStop(1, 'rgba(239, 68, 68, 0.0)')
          return gradient
        },
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: dailySales.map(day => day.date === selectedDate ? 5 : 3),
        pointBackgroundColor: dailySales.map(day => day.date === selectedDate ? '#fbbf24' : '#ef4444'),
        pointBorderColor: '#18181b',
        pointBorderWidth: 2,
        pointHoverRadius: 6,
      }]
    }
  }, [dailySales, selectedDate])

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1c1c1e',
        titleColor: '#71717a',
        bodyColor: '#ffffff',
        borderColor: '#333',
        borderWidth: 1,
        padding: 8,
        displayColors: false,
        callbacks: {
          label: (ctx: { parsed: { y: number | null } }) => {
            const usd = ctx.parsed.y ?? 0
            const reference = bcvRate ? `Ref. ${formatVes(usd * bcvRate)}` : 'Ref. BCV no disponible'
            return [`$${usd.toLocaleString('es-VE')}`, reference]
          }
        }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#8b8b95', font: { size: 10 } } },
      y: {
        grid: { color: 'rgba(255,255,255,0.055)' },
        ticks: { color: '#8b8b95', font: { size: 10 }, callback: (v: number | string) => `$${Number(v) >= 1000 ? (Number(v)/1000)+'K' : v}` },
        beginAtZero: true
      }
    }
  }

  const paymentData = useMemo(() => {
    return {
      labels: dashboardPaymentMethods.map(item => paymentMethodLabel(item.method)),
      datasets: [{ data: dashboardPaymentMethods.map(item => item.total), backgroundColor: PAYMENT_COLORS, borderWidth: 0 }]
    }
  }, [dashboardPaymentMethods])

  const paymentDoughnutOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, cutout: '72%' }

  const renderAlertRow = (notification: DashboardNotification) => {
    const isRead = Boolean(notification.resolvedAt) || notificationIds(notification).every(id => readNotificationIds.has(id))
    return (
      <div key={notification.id} className="db-notification-row">
        <button type="button" className={`db-notification-item ${notification.tone}${isRead ? ' is-read' : ''}`} aria-label={`Abrir alerta: ${notification.title}`} onClick={() => { if (!notification.resolvedAt) markNotificationAsRead(notification); setOpenAlert(notification) }}>
          <span className="db-notification-dot" />
          <span className="db-notification-copy">
            <span className="db-notification-heading">
              <strong>{notification.title}</strong>
              {notification.resolvedAt && <em className="db-notification-status resolved">Resuelta</em>}
            </span>
            <span className="db-notification-meta">
              <small>{notification.ids ? notification.detail : compactAlertDetail(notification)}</small>
              {notification.detectedAt && <time dateTime={notification.detectedAt}>{formatCompactAlertDateTime(notification.detectedAt)}</time>}
            </span>
            {notification.resolvedAt && <time className="db-notification-resolved-time" dateTime={notification.resolvedAt}>Cerrada {formatCompactAlertDateTime(notification.resolvedAt)}</time>}
          </span>
        </button>
        <button type="button" className="db-notification-dismiss" onClick={() => dismissNotification(notification)} aria-label={`Borrar alerta: ${notification.title}`} title="Borrar alerta"><X size={14} /></button>
      </div>
    )
  }
  const alertGroups = [
    { title: 'Urgente', items: listedNotifications.filter(notification => notification.tone === 'critical') },
    { title: 'Por revisar', items: listedNotifications.filter(notification => notification.tone !== 'critical') },
  ].filter(group => group.items.length > 0)
  const openAlertDetail = openAlert ? buildAlertDetail(openAlert.key, {
    ...loadedAlertSources,
    ingredients,
    credits,
    recentlyPaidIds: localAlertSources.recentlyPaidIds,
    webOrders: localAlertSources.webOrders,
    unpaidOrders: localAlertSources.unpaidOrders,
  }, alertClock, dateKeyInTimeZone(new Date(alertClock))) : null

  const notificationsPanel = notificationsOpen ? (
    <div className={`db-notifications${notificationsClosing ? ' closing' : ''}${openAlert ? ' has-detail' : ''}`} id="dashboard-notifications" role="region" aria-label="Alertas operativas" aria-hidden={notificationsClosing}>
      <div className="db-notifications-head">
        <button className="db-notifications-back" type="button" onClick={openAlert ? () => setOpenAlert(null) : closeNotifications} aria-label={openAlert ? 'Volver a las alertas' : 'Volver al inicio'}><ArrowLeft size={20} /></button>
        <strong>{openAlert ? openAlert.title : 'Alertas operativas'}</strong>
        {!openAlert && <div className="db-notifications-tools">
          <span aria-label={`${unreadNotificationCount} sin leer`}>{unreadNotificationCount}</span>
          {unreadNotificationCount > 0 ? (
            <button type="button" onClick={markNotificationsAsRead} aria-label="Marcar todas como leídas" title="Marcar todas como leídas"><CheckCheck size={14} /></button>
          ) : null}
          {listedNotifications.length > 0 ? (
            <button type="button" onClick={dismissAllNotifications} aria-label="Borrar todas las notificaciones" title="Borrar todas"><Trash2 size={14} /></button>
          ) : null}
        </div>}
      </div>
      {openAlert && openAlertDetail ? (
        <AlertDetail
          key={openAlert.id}
          summary={openAlert.ids ? openAlert.detail : compactAlertDetail(openAlert)}
          detail={openAlertDetail}
          resolved={Boolean(openAlert.resolvedAt)}
          canOpen={hasAccess}
          onOpen={(path, state) => { setNotificationsOpen(false); openQuickAccess(path, state) }}
        />
      ) : <>
      {user ? <DashboardPushSettings role={user.role} isDrawerOpen /> : null}
      {viewingResolved && <h3 className="db-notifications-section">Alertas resueltas</h3>}
      {listedNotifications.length === 0 ? (
        <div className="db-notifications-empty"><Bell size={22} /><span>No hay alertas pendientes</span></div>
      ) : viewingResolved ? listedNotifications.map(renderAlertRow) : alertGroups.map(group => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="db-alert-group">{group.title}</h3>
          {group.items.map(renderAlertRow)}
        </section>
      ))}
      {viewingResolved && resolvedPageCount > 1 && (
        <nav className="db-notifications-pager" aria-label="Páginas de alertas resueltas">
          <button type="button" onClick={() => setResolvedAlertsPage(resolvedPage - 1)} disabled={resolvedPage === 0}>Anterior</button>
          <span aria-live="polite">{resolvedPage + 1} de {resolvedPageCount}</span>
          <button type="button" onClick={() => setResolvedAlertsPage(resolvedPage + 1)} disabled={resolvedPage >= resolvedPageCount - 1}>Siguiente</button>
        </nav>
      )}
      {resolvedNotifications.length > 0 && (
        <button type="button" className="db-notifications-switch" onClick={() => { setShowResolvedAlerts(!viewingResolved); setResolvedAlertsPage(0) }}>
          {viewingResolved ? 'Volver a pendientes' : `Ver resueltas (${resolvedNotifications.length})`}
        </button>
      )}
      </>}
    </div>
  ) : null

  if (loading && !initialCache) return <PageSkeleton screen="inicio" />

  return (
    <div className={`db-page animate-fade-in${notificationsOpen ? ' notifications-open' : ''}`}>
      <header className="db-header">
        <div className="dv-awning" aria-hidden="true">
          <span className="dv-roof" />
          <span className="dv-bulbs">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</span>
        </div>
        <div className="dv-street"><TruckScene drivable /></div>
        <div className="db-header-copy">
          <h1 className="page-title"><Flame size={22} className="page-title-icon" /> ¡Buen día, Chef!</h1>
          <p className="db-greeting-sub">Así marcha Full China hoy.</p>
        </div>

        <div className="db-date-filter" role="group" aria-label="Consultar resumen por fecha">
          {selectedWeekDates.map((date, index) => {
            const dayIsFuture = date > selectedDateToday
            const label = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'][index]
            return <button key={date} type="button" className={selectedDate === date ? 'is-active' : ''} aria-pressed={selectedDate === date} disabled={dayIsFuture} onClick={() => changeSelectedDate(date)} aria-label={`${label} ${formatDashboardDate(date)}`}>{label}</button>
          })}
          <CalendarPicker
            value={selectedDate}
            onChange={changeSelectedDate}
            placeholder="Elegir fecha"
            trigger="icon"
            className="db-date-calendar"
            disableFuture
          />
        </div>

        <div className="db-header-tools">
          <div className="db-header-search-row">
            <button className="db-header-icon-btn db-header-search-btn" type="button" onClick={openSearch} aria-label="Buscar">
              <Search size={18} />
            </button>
            <button className="db-header-icon-btn" type="button" onClick={() => notificationsOpen && !notificationsClosing ? closeNotifications() : openNotifications()} aria-expanded={notificationsOpen && !notificationsClosing} aria-controls="dashboard-notifications" aria-label={`Notificaciones: ${activeNotificationCount} pendiente${activeNotificationCount === 1 ? '' : 's'}, ${unreadNotificationCount} sin leer`}>
              <Bell size={18} />
              {unreadNotificationCount > 0 ? <span className="db-bell-dot">{unreadNotificationCount}</span> : null}
            </button>
          </div>

          <div className="db-header-meta-row">
              <button className={`db-greeting-rates ${bcvStale ? 'stale' : ''}`} type="button" onClick={() => void refreshBcv()} disabled={bcvLoading} title={`${bcvRateHelp} Pulsa para actualizar.`}>
                <DollarSign size={12} />
                <span>BCV</span>
                <strong>{bcvRate ? `$1 = ${formatVes(bcvRate)}` : bcvLoading ? 'Consultando…' : 'No disponible'}</strong>
                {bcvShortNote && <span className="db-rate-date">{bcvShortNote}</span>}
              </button>
          </div>

        </div>
      </header>

      {mobileNotifications ? notificationsPanel && createPortal(notificationsPanel, document.body) : notificationsPanel}

      {dashboardError && (
        <Toast
          type="error"
          message={dashboardError}
          duration={0}
          onClose={() => setDashboardError('')}
          actionLabel="Reintentar"
          onAction={() => void fetchData(salesRange)}
        />
      )}

      {selectedDayError && <div className="db-date-error" role="alert">{selectedDayError}</div>}

      {activeQuickAccess ? <DashboardQuickAccess target={activeQuickAccess} onClose={closeQuickAccess} /> : null}

      <div className="kpi-banner">
        <div className="kpi-banner-content">
          <div className="db-section-label">
            <span>Resumen del día</span><span aria-label={`Fecha seleccionada: ${selectedDayDisplay}`}> · {selectedDayDisplay}</span>
          </div>
          <div className="kpi-row">
            <div className="kpi-card red dv-sales">
              <img className="dv-sales-dish" src={`${DISHES}/41db2c04.webp`} alt="" />
              <div className="kpi-icon-circle red"><DollarSign size={20} /></div>
              <div className="kpi-data">
                <span className="kpi-label">VENTAS · {selectedDayDisplay.toLocaleUpperCase('es-VE')}</span>
                <MoneyWithBcv usd={totalSales} className="kpi-value" align="start" />
              </div>
            </div>
            <button className="kpi-card red kpi-card-button" type="button" onClick={() => setTodayOrdersOpen(true)} aria-label={`Ver ${ordersCount} comandas de ${selectedDayLabel}`}>
              <div className="kpi-icon-circle red"><ClipboardList size={20} /></div>
              <div className="kpi-data">
                <span className="kpi-label">COMANDAS</span>
                <span className="kpi-value">{ordersCount}</span>
              </div>
            </button>
            <div className="kpi-card green">
              <div className="kpi-icon-circle green"><TrendingUp size={20} /></div>
              <div className="kpi-data">
                <span className="kpi-label"><span className="kpi-lbl-full">TICKET PROMEDIO</span><span className="kpi-lbl-short">TICKET PROM.</span></span>
                <MoneyWithBcv usd={averageTicket} className="kpi-value" align="start" />
              </div>
            </div>
            <button className="kpi-card red kpi-card-button" type="button" onClick={() => hasAccess('/clientes') && openQuickAccess('/clientes')} aria-label={`Abrir cuentas por cobrar por ${totalPendingCredits.toLocaleString('es-VE', { style: 'currency', currency: 'USD' })}; saldo pendiente de créditos registrados`} title="Saldo pendiente de créditos autorizados y créditos manuales. Una comanda sin cobrar solo cuenta como deuda al autorizarla con el método Crédito." disabled={!hasAccess('/clientes')}>
              <div className="kpi-icon-circle red"><CreditCard size={20} /></div>
              <div className="kpi-data">
                <span className="kpi-label"><span className="kpi-lbl-full">CUENTAS POR COBRAR</span><span className="kpi-lbl-short">POR COBRAR</span></span>
                <MoneyWithBcv usd={totalPendingCredits} className="kpi-value" align="start" />
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="db-grid-4">
        <div className="db-card">
          <div className="db-card-head">
            <div className="db-chart-heading-group">
              <div><h3>Resumen de ventas</h3>{salesRange === 7 ? <span className="db-card-support">{selectedWeekLabel}</span> : null}</div>
              <label className="db-period-control">
                <span className="sr-only">Período de ventas</span>
                <StyledSelect menuClassName="db-period-options-menu" aria-label="Período de ventas" value={salesRange} disabled={chartLoading} onChange={(event) => void handleSalesRangeChange(Number(event.target.value))}>
                  <option value={7}>Semana del día (lun–dom)</option>
                  <option value={14}>Últimos 14 días</option>
                  <option value={30}>Últimos 30 días</option>
                </StyledSelect>
                {chartLoading ? <RefreshCw size={12} className="is-spinning" /> : null}
              </label>
            </div>
            <button className="db-link-btn" type="button" onClick={() => void handleSalesRangeChange(salesRange)} disabled={loading || chartLoading} aria-label={selectedDate === selectedDateToday ? 'Actualizar datos de hoy' : 'Actualizar resumen de ventas'} title={selectedDate === selectedDateToday ? 'Actualizar datos de hoy' : 'Actualizar resumen de ventas'}>
              <RefreshCw size={14} className={loading ? 'is-spinning' : ''} />
            </button>
          </div>
          {sectionLoading.sales || chartLoading ? <div className="db-section-skeleton db-chart-skeleton" role="status" aria-label="Cargando resumen de ventas"><i /><i /><i /><i /><i /></div> : <div className="db-chart-box"><Line data={chartData} options={chartOptions} /></div>}
        </div>

        <div className="db-card db-payment-card">
          <div className="db-card-head db-payment-head">
            <div>
              <h3>Método de pago</h3>
                <span className="db-card-support">Cobros del {selectedDayLabel}</span>
            </div>
            <span className="db-payment-count">{selectedDayLoading ? <LoadingSkeleton label="Cargando medios de pago" variant="inline" /> : `${dashboardPaymentMethods.length} medio${dashboardPaymentMethods.length === 1 ? '' : 's'}`}</span>
          </div>
          {selectedDayLoading ? <div className="db-section-skeleton db-payment-skeleton" role="status" aria-label="Cargando métodos de pago"><i /><i /><i /></div> : <div className={`db-pago-layout${dashboardPaymentMethods.length === 0 ? ' is-empty' : ''}`}>
            {dashboardPaymentMethods.length > 0 && (
              <div className="db-pago-chart" aria-label={`Total cobrado el ${selectedDayLabel}: ${paymentTotal.toLocaleString('es-VE', { style: 'currency', currency: 'USD' })}`}>
                <div className="db-donut-wrap">
                  <Doughnut data={paymentData} options={paymentDoughnutOptions} />
                  <div className="db-donut-center" aria-hidden="true">
                    <strong>${paymentTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                    <span>cobrado ese día</span>
                  </div>
                </div>
              </div>
            )}
            <div className="db-pago-legend">
              {dashboardPaymentMethods.length === 0 ? (
                <div className="db-pago-empty" role="status">
                  <CreditCard size={22} />
                  <span>{isSelectedToday ? 'Aún no hay cobros hoy' : 'No hay cobros ese día'}</span>
                  <small>Aparece con el primer pago.</small>
                </div>
              ) : dashboardPaymentMethods.map((m, i) => {
                const share = paymentTotal > 0 ? Math.round((m.total / paymentTotal) * 100) : 0
                const color = PAYMENT_COLORS[i % PAYMENT_COLORS.length]
                return (
                  <button key={m.method || `unknown-${i}`} type="button" className="pago-legend-row pago-legend-button" onClick={() => setSelectedPaymentMethod(m.method)} aria-label={`Ver cobros de ${paymentMethodLabel(m.method)}`}>
                    <div className="pago-method">
                      <span className="pago-dot" style={{ background: color }} />
                      <span className="pago-name">{paymentMethodLabel(m.method)}</span>
                    </div>
                    <span className="pago-pct">{share}%</span>
                    <MoneyWithBcv usd={m.total} className="pago-amount" compact />
                    <span className="pago-progress" aria-hidden="true">
                      <span style={{ width: `${share}%`, background: color }} />
                    </span>
                  </button>
                )
              })}
              {personalAccountTotals.length > 0 && (
              <div className="db-payment-special-group" aria-label={`Consumos de cuentas personales del ${selectedDayLabel}`}>
                  <span className="db-payment-special-title">Cuentas personales · consumo interno</span>
                  {personalAccountTotals.map(account => (
                    <div className="db-payment-special-row" key={account.id}>
                      <span className="pago-method"><span className="pago-dot" style={{ background: '#a855f7' }} /><span className="pago-name">{account.name}</span></span>
                      <span className="db-payment-special-note">Interno</span>
                      <MoneyWithBcv usd={account.total} className="pago-amount" compact />
                    </div>
                  ))}
                </div>
              )}
              <div className="db-payment-special-group" aria-label={`Comandas con crédito pendiente del ${selectedDayLabel}`}>
                <span className="db-payment-special-title">Crédito · comandas autorizadas del día</span>
                <button type="button" className="db-payment-special-row db-payment-receivables" onClick={() => hasAccess('/comandas') && openQuickAccess('/comandas')} disabled={!hasAccess('/comandas')} title="Saldo restante de comandas autorizadas hoy con el método Crédito">
                  <span className="pago-method"><span className="pago-dot" style={{ background: '#ef4444' }} /><span className="pago-name">Saldo a crédito</span></span>
                  <span className="db-payment-special-note">{todayReceivableOrderCount} comanda{todayReceivableOrderCount === 1 ? '' : 's'}</span>
                  <MoneyWithBcv usd={todayReceivables} className="pago-amount" compact />
                </button>
              </div>
            </div>
          </div>}
        </div>

        <div className="db-card db-orders-card">
          <div className="db-card-head">
            <div><h3>Últimas comandas</h3><span className="db-card-support">Del {selectedDayLabel}</span></div>
            {hasAccess('/comandas') ? <button className="db-link-btn" onClick={() => openQuickAccess('/comandas')}>Ver todas</button> : null}
          </div>
          <div className="db-orders-list">
            {selectedDayLoading ? <div className="db-section-skeleton db-list-skeleton" role="status" aria-label="Cargando comandas"><i /><i /><i /></div> : recentOrders.length === 0 ? (
              <div className="db-empty-state"><ClipboardList size={20} /><span>Sin comandas pagadas ese día</span></div>
            ) : recentOrders.map((o) => (
              <div key={o.id} className="db-order-row">
                <span className="ord-time">{new Date(o.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                <span className="ord-folio">#{String(o.orderNumber).padStart(4, '0')}</span>
                <span className="ord-badge paid">Pagada</span>
                <MoneyWithBcv usd={o.totalAmount || 0} rate={'bcvRate' in o ? o.bcvRate : bcvRate} className="ord-total" compact />
              </div>
            ))}
          </div>
        </div>

        <div className="db-card">
          <div className="db-card-head">
            <h3><span>Platos más vendidos</span><span aria-label={` · ${selectedDayLabel}`}> · {selectedDayLabel}</span></h3>
          </div>
          {selectedDayLoading ? <div className="db-section-skeleton db-list-skeleton" role="status" aria-label="Cargando platos más vendidos"><i /><i /><i /><i /></div> : selectedProductRanking.length === 0 ? (
            <div className="db-empty-state"><UtensilsCrossed size={20} /><span>Aún no hay platos vendidos</span></div>
          ) : (
            <div className="db-sellers-table">
              <div className="st-header">
                <span>#</span>
                <span>Plato</span>
                <span>Uds</span>
                <span>Total</span>
              </div>
              {selectedProductRanking.slice(0, 5).map((d, i) => (
                <div key={d.name} className="st-row">
                  <span className={`st-idx${i < 3 ? ' top' : ''}`}>{i + 1}</span>
                  <span className="st-product-cell">
                    <span className="st-thumb" aria-hidden="true">
                      <span className="st-thumb-fallback">{d.emoji}</span>
                      {optimizedDashboardProductImage(d.imageUrl) && (
                        <img
                          src={optimizedDashboardProductImage(d.imageUrl) ?? undefined}
                          alt=""
                          loading="lazy"
                          onError={event => { event.currentTarget.hidden = true }}
                        />
                      )}
                    </span>
                    <span className="st-product-copy">
                      <span className="st-name">{formatProductTitle(d.name)}</span>
                      <span className="st-qty"><strong>{d.count}</strong><span>unidades</span></span>
                    </span>
                  </span>
                  <MoneyWithBcv usd={d.revenue} className="st-rev" compact />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="db-card db-quick-card">
          <div className="db-card-head"><h3>Acciones rápidas</h3></div>
          <div className="db-quick-grid">
            {hasAccess('/comandas') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/comandas')}><img src={`${DISHES}/b65fdd1e.webp`} alt="" loading="lazy" /><ClipboardList size={20} /><span>Comandas</span></button>}
            {hasAccess('/caja') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/caja')}><img src={`${DISHES}/a6d1d84a.webp`} alt="" loading="lazy" /><TrendingUp size={20} /><span>Ventas</span></button>}
            {hasAccess('/menu') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/menu')}><img src={`${DISHES}/41db2c04.webp`} alt="" loading="lazy" /><UtensilsCrossed size={20} /><span>Menú</span></button>}
            {hasAccess('/mesas') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/mesas')}><img src={`${DISHES}/b8e60734.webp`} alt="" loading="lazy" /><CreditCard size={20} /><span>Mesas</span></button>}
            {hasAccess('/inventario') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/inventario')}><img src={`${DISHES}/a79e9da6.webp`} alt="" loading="lazy" /><AlertTriangle size={20} /><span>Inventario</span></button>}
            {hasAccess('/clientes') && <button className="db-qa-btn" type="button" onClick={() => openQuickAccess('/clientes')}><img src={`${DISHES}/d82a1cdc.webp`} alt="" loading="lazy" /><DollarSign size={20} /><span>Clientes</span></button>}
          </div>
        </div>

      </div>

      <div className="db-grid-3">
        <div className="db-card">
          <div className="db-card-head">
            <h3>Alertas de inventario</h3>
          </div>
          <div className="db-inv-alerts">
            {sectionLoading.inventory ? <div className="db-section-skeleton db-list-skeleton" role="status" aria-label="Cargando alertas de inventario"><i /><i /><i /></div> : inventorySectionError ? (
              <div className="inv-row" role="alert">
                <span className="inv-row-name">No se pudieron cargar los datos de inventario.</span>
                <button className="db-link-btn" type="button" onClick={() => void retryInventorySection()}>Reintentar</button>
              </div>
            ) : lowStockItems.length === 0 ? (
              <div className="inv-row"><span className="inv-row-name">No hay insumos activos registrados.</span></div>
            ) : lowStockItems.map((it) => {
              const level = it.currentStock <= 0 ? 'Agotado' : 'Disponible'
              return (
                <div key={it.id} className="inv-row">
                  <div className="inv-row-icon">
                    <AlertTriangle size={14} />
                  </div>
                  <span className="inv-row-name">{formatSpanishText(it.name)}</span>
                  <span className="inv-row-qty">{it.currentStock.toLocaleString('es-VE', { maximumFractionDigits: 2 })} {it.unitSymbol}</span>
                  <span className={`inv-badge ${it.currentStock <= 0 ? 'inv-crítico' : 'inv-ok'}`}>{level}</span>
                </div>
              )
            })}
          </div>
          {hasAccess('/inventario') ? <button className="db-link-btn full-w mt" onClick={() => openQuickAccess('/inventario')}>Ir a inventario</button> : null}
        </div>

        <section className="db-card db-production-history" aria-label="Últimas producciones">
          <div className="db-card-head db-production-history-head">
            <h3>Últimas producciones</h3>
            {hasAccess('/produccion') && <button className="db-link-btn" type="button" onClick={() => openQuickAccess('/produccion')}>Ver historial</button>}
          </div>
          <div className="db-prod-recent">
            {recentProductionLoadState === 'loading' ? (
              <span className="db-prod-recent-note"><LoadingSkeleton label="Cargando producciones recientes" variant="inline" /></span>
            ) : recentProductionLoadState === 'error' ? (
              <span className="db-prod-recent-note" role="status">No se pudieron cargar las producciones recientes.</span>
            ) : recentProductionBatches.length === 0 ? (
              <span className="db-prod-recent-note">Todavía no hay producciones registradas.</span>
            ) : recentProductionBatches.map(batch => (
              <div className="db-prod-recent-row" key={batch.id}>
                <span className="db-prod-recent-name" title={batch.name}>{batch.name}</span>
                <span className="db-prod-recent-meta">
                  {new Date(`${batch.productionDate}T12:00:00`).toLocaleDateString('es-VE', { day: '2-digit', month: 'short' })}
                  {' · '}{batch.quantityProduced.toLocaleString('es-VE', { maximumFractionDigits: 2 })} producidas
                </span>
              </div>
            ))}
          </div>
        </section>

        <div className="db-card db-credit-card">
          <div className="db-card-head db-credit-head">
            <div>
              <h3>Clientes con saldo pendiente</h3>
              <span className="db-card-support">Da seguimiento a los cobros</span>
            </div>
            <span className="db-credit-count">{sectionLoading.credits ? '…' : pendingCredits.length}</span>
          </div>
          <div className="db-cobrar-list">
            {sectionLoading.credits ? <div className="db-section-skeleton db-list-skeleton" role="status" aria-label="Cargando saldos pendientes"><i /><i /><i /></div> : pendingCredits.length === 0 ? (
              <div className="db-credit-empty">
                <CreditCard size={20} />
                <span>Todos los saldos están al día</span>
              </div>
            ) : pendingCredits.slice(0, 3).map((c) => {
              const createdAtTime = new Date(c.createdAt).getTime()
              const ageInDays = Number.isNaN(createdAtTime) ? 0 : Math.max(0, Math.floor((Date.now() - createdAtTime) / 86_400_000))
              return (
                <div key={c.id} className="cobrar-row">
                  <span className="cobrar-avatar" aria-hidden="true">{c.customerName.trim().charAt(0).toUpperCase() || '?'}</span>
                  <span className="cobrar-customer">
                    <strong>{c.customerName}</strong>
                    <small>{ageInDays === 0 ? 'Crédito de hoy' : `${ageInDays} día${ageInDays === 1 ? '' : 's'} pendiente`}</small>
                  </span>
                  <MoneyWithBcv usd={c.balancePending} className="cobrar-row-val" compact />
                </div>
              )
            })}
          </div>
          {hasAccess('/clientes') ? <button className="db-link-btn full-w mt" onClick={() => openQuickAccess('/clientes')}>Ver todas las cuentas</button> : null}
        </div>
      </div>

      {selectedPaymentMethod && createPortal(
        <div className="db-modal-backdrop fc-modal-backdrop" role="presentation" onClick={() => setSelectedPaymentMethod(null)}>
          <section className="fc-modal db-payment-detail-modal" role="dialog" aria-modal="true" aria-labelledby="payment-detail-title" onClick={event => event.stopPropagation()}>
            <header className="fc-modal-head">
              <img className="fc-modal-art" src="/optimized/pedir-v2/caja.webp" alt="" />
              <div className="fc-modal-title">
                <span className="fc-modal-eyebrow">Cobros del día</span>
                <h2 id="payment-detail-title">{paymentMethodLabel(selectedPaymentMethod)}</h2>
                <p>Comandas cobradas con este método de pago.</p>
              </div>
              <button type="button" className="fc-modal-close" aria-label="Cerrar detalle de pago" onClick={() => setSelectedPaymentMethod(null)}><X size={18} /></button>
            </header>
            <div className="fc-modal-summary">
              <div><span>Total cobrado</span><MoneyWithBcv usd={paymentMethodDetails.reduce((sum, row) => sum + row.payment.amount, 0)} /></div>
              <div><span>Movimientos</span><strong>{paymentMethodDetails.length}</strong></div>
            </div>
            <div className="fc-modal-body">
              {paymentMethodDetails.length === 0 ? <div className="fc-modal-empty"><img src="/optimized/pedir-v2/wok-mark.webp" alt="" /><span>No hay cobros registrados con este método ese día.</span></div> : paymentMethodDetails.map(({ order, payment }) => (
                <button className={`fc-ticket ${expandedPaymentOrderId === order.id ? 'is-expanded' : ''}`} type="button" key={payment.id} onClick={() => setExpandedPaymentOrderId(current => current === order.id ? null : order.id)} aria-expanded={expandedPaymentOrderId === order.id}>
                  <div><strong>Comanda #{String(order.orderNumber).padStart(4, '0')}</strong><small>{new Date(payment.createdAt || order.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true })} · {order.customerName}</small>{expandedPaymentOrderId === order.id && <div className="db-order-items-detail"><span className="db-order-items-title">Detalle de la orden</span>{order.items.map(item => <span key={item.id}>{item.quantity} × {formatProductTitle(item.productName)}</span>)}</div>}</div>
                  <MoneyWithBcv usd={payment.amount} className="db-payment-detail-amount" compact />
                </button>
              ))}
            </div>
          </section>
        </div>, document.body
      )}

      {todayOrdersOpen && createPortal(
        <div className="db-modal-backdrop fc-modal-backdrop" role="presentation" onClick={() => setTodayOrdersOpen(false)}>
          <section className="fc-modal db-orders-detail-modal" role="dialog" aria-modal="true" aria-labelledby="today-orders-title" onClick={event => event.stopPropagation()}>
            <header className="fc-modal-head">
              <img className="fc-modal-art" src="/optimized/pedir-v2/caja.webp" alt="" />
              <div className="fc-modal-title">
                <span className="fc-modal-eyebrow">Resumen · {selectedDayDisplay}</span>
                <h2 id="today-orders-title">{isSelectedToday ? 'Comandas de hoy' : 'Comandas del día'}</h2>
                <p>{ordersOnSelectedDay.length} comandas registradas · desglose por orden.</p>
              </div>
              <button type="button" className="fc-modal-close" aria-label="Cerrar comandas de hoy" onClick={() => setTodayOrdersOpen(false)}><X size={18} /></button>
            </header>
            <div className="fc-modal-body db-orders-detail-list">
              {ordersOnSelectedDay.length === 0 ? <div className="fc-modal-empty"><img src="/optimized/pedir-v2/wok-mark.webp" alt="" /><span>No hay comandas registradas ese día.</span></div> : ordersOnSelectedDay.map(order => (
                <button
                  type="button"
                  className="fc-ticket"
                  key={order.id}
                  aria-label={`Abrir comanda #${String(order.orderNumber).padStart(4, '0')}`}
                  onClick={() => {
                    setTodayOrdersOpen(false)
                    openQuickAccess('/comandas', { openOrderId: order.id })
                  }}
                >
                  <div><strong>#{String(order.orderNumber).padStart(4, '0')}</strong><span className={`ord-badge ${order.status === 'paid' ? 'paid' : 'pending'}`}>{order.status === 'paid' ? 'Pagada' : isCreditAuthorizedOrder(order) ? 'Crédito autorizado' : 'Pendiente'}</span><small>{new Date(order.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true })} · {order.customerName}</small></div>
                  <MoneyWithBcv usd={order.totalAmount} className="db-payment-detail-amount" compact />
                </button>
              ))}
            </div>
            <footer className="fc-modal-foot"><button type="button" className="fc-modal-action" onClick={() => { setTodayOrdersOpen(false); openQuickAccess('/comandas') }}><ExternalLink size={14} /> Ver todas las comandas</button></footer>
          </section>
        </div>, document.body
      )}

    </div>
  )
}
