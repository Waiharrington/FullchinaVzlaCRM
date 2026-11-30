// Registro anónimo de visitas de /pedir. Nunca debe afectar la compra: todo
// fallo se ignora y, si el servidor no tiene la función, se deja de intentar.
import { isLocalOrderTestMode } from './localOrderTestMode'

export type WebAnalyticsEvent =
  | 'tab' | 'product_view' | 'add_to_cart' | 'step' | 'order_sent' | 'error' | 'search_empty' | 'store_closed'

const VISITOR_KEY = 'fullchina:analytics:visitor'
const SESSION_KEY = 'fullchina:analytics:session'
const SESSION_IDLE_MS = 30 * 60 * 1000
const FLUSH_DELAY_MS = 3000
const BATCH_SIZE = 40

type StoredSession = { id: string; visitorId: string; returning: boolean; activeSeconds: number; lastSeen: number }

let queue: Array<{ event: WebAnalyticsEvent; detail: string }> = []
let session: StoredSession | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let visibleSince: number | null = null
let unavailable = false

export function describeDevice(userAgent: string, touchPoints = 0) {
  const ipad = /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
  const os = /iPhone|iPod/.test(userAgent) || ipad ? 'iOS'
    : /Android/.test(userAgent) ? 'Android'
      : /Windows/.test(userAgent) ? 'Windows'
        : /Mac OS X/.test(userAgent) ? 'macOS'
          : /Linux/.test(userAgent) ? 'Linux' : 'Otro'
  const device = ipad || (os === 'Android' && !/Mobile/.test(userAgent)) ? 'Tablet'
    : os === 'iOS' || os === 'Android' ? 'Teléfono' : 'Computadora'
  const browser = /Instagram/.test(userAgent) ? 'Instagram'
    : /FBAN|FBAV/.test(userAgent) ? 'Facebook'
      : /SamsungBrowser/.test(userAgent) ? 'Samsung Internet'
        : /Edg(e|A|iOS)?\//.test(userAgent) ? 'Edge'
          : /OPR\//.test(userAgent) ? 'Opera'
            : /Firefox|FxiOS/.test(userAgent) ? 'Firefox'
              : /Chrome|CriOS/.test(userAgent) ? 'Chrome'
                : /Safari/.test(userAgent) ? 'Safari' : 'Otro'
  return { device, os, browser }
}

export function describeSource(search: string, referrer: string, ownHost: string) {
  const params = new URLSearchParams(search)
  const campaign = params.get('utm_campaign') ?? ''
  const tagged = params.get('utm_source')
  if (tagged) return { source: tagged, campaign }
  let host = ''
  try { host = referrer ? new URL(referrer).hostname.replace(/^(www|l|m)\./, '') : '' } catch { /* referrer inválido */ }
  return { source: !host || host === ownHost.replace(/^www\./, '') ? 'Directo' : host, campaign }
}

function isEnabled() {
  return !unavailable && !import.meta.env.DEV && !navigator.webdriver && !isLocalOrderTestMode()
    && Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
}

function readSession(): StoredSession {
  const now = Date.now()
  if (!session) {
    try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') as StoredSession | null } catch { session = null }
  }
  if (session && now - session.lastSeen < SESSION_IDLE_MS) return session

  let visitorId: string | null = null
  try { visitorId = localStorage.getItem(VISITOR_KEY) } catch { /* sin almacenamiento */ }
  const returning = Boolean(visitorId)
  if (!visitorId) {
    visitorId = crypto.randomUUID()
    try { localStorage.setItem(VISITOR_KEY, visitorId) } catch { /* sin almacenamiento */ }
  }
  session = { id: crypto.randomUUID(), visitorId, returning, activeSeconds: 0, lastSeen: now }
  return session
}

function flush() {
  if (timer) clearTimeout(timer)
  timer = null
  if (!isEnabled()) return
  const current = readSession()
  const now = Date.now()
  if (visibleSince !== null) {
    current.activeSeconds += Math.round((now - visibleSince) / 1000)
    visibleSince = document.visibilityState === 'hidden' ? null : now
  }
  current.lastSeen = now
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(current)) } catch { /* sin almacenamiento */ }

  const events = queue.slice(0, BATCH_SIZE)
  queue = queue.slice(BATCH_SIZE)
  const connection = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
  // fetch directo (no el cliente de Supabase) para usar keepalive al salir de la
  // página y no invalidar la caché de datos de la carta.
  void fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/fn_track_web_analytics`, {
    method: 'POST',
    keepalive: true,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Content-Profile': 'fullchinavzla' },
    body: JSON.stringify({
      p_session: {
        id: current.id,
        visitorId: current.visitorId,
        returning: current.returning,
        activeSeconds: current.activeSeconds,
        ...describeDevice(navigator.userAgent, navigator.maxTouchPoints),
        ...describeSource(window.location.search, document.referrer, window.location.hostname),
        screen: `${window.screen.width}×${window.screen.height}`,
        language: navigator.language,
        connection: connection ?? null,
        installed: window.matchMedia?.('(display-mode: standalone)').matches ?? false,
      },
      p_events: events,
    }),
  }).then(response => { if (response.status === 404) unavailable = true }).catch(() => { /* sin conexión */ })
  if (queue.length > 0) scheduleFlush()
}

function scheduleFlush() {
  if (!timer) timer = setTimeout(flush, FLUSH_DELAY_MS)
}

export function trackWebEvent(event: WebAnalyticsEvent, detail = '') {
  if (!isEnabled()) return
  queue.push({ event, detail: detail.slice(0, 160) })
  scheduleFlush()
}

export function startWebAnalytics() {
  if (!isEnabled()) return () => {}
  visibleSince = document.visibilityState === 'hidden' ? null : Date.now()
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flush()
    else { visibleSince = Date.now(); scheduleFlush() }
  }
  document.addEventListener('visibilitychange', onVisibility)
  flush()
  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    flush()
  }
}
