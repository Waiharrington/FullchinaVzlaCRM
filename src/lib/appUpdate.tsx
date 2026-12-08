// La app se actualiza sola y siempre lo avisa arriba antes de recargar.
import { createRoot, type Root } from 'react-dom/client'
import Toast from '../components/Toast'

const DONE_KEY = 'fc-app-updated'
const NOTICE_MS = 2200
const CHECK_MS = 30_000

let root: Root | null = null
let pending = false
let applying = false
let toldWaiting = false

function notify(type: 'success' | 'info', title: string, message: string, duration: number) {
  root ??= createRoot(document.createElement('div'))
  const close = () => root?.render(null)
  root.render(<Toast key={title} type={type} title={title} message={message} duration={duration} onClose={close} />)
}

const isVisible = (element: Element) => {
  const box = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.opacity !== '0'
}

// No se interrumpe a quien está escribiendo o tiene una ventana abierta.
export function isUserBusy() {
  const dialogOpen = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].some(isVisible)
  const typed = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea')]
    .some(field => field.value !== field.defaultValue && field.type !== 'search' && isVisible(field))
  return dialogOpen || typed
}

function tryApply() {
  if (!pending || applying) return
  if (isUserBusy()) {
    if (!toldWaiting) notify('info', 'Hay una versión nueva', 'Se actualiza sola apenas termines lo que estás haciendo.', 5000)
    toldWaiting = true
    return
  }
  applying = true
  notify('info', 'Actualizando la app…', 'Estamos poniendo la nueva versión. Tarda un momentico.', 0)
  window.setTimeout(() => {
    sessionStorage.setItem(DONE_KEY, '1')
    window.dispatchEvent(new Event('fullchina:pwa-apply-update'))
  }, NOTICE_MS)
}

async function checkVersion() {
  if (!navigator.onLine || document.visibilityState !== 'visible') return
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    const { version } = await response.json() as { version?: string }
    if (version && version !== __APP_VERSION__) pending = true
  } catch {
    // Se intenta de nuevo en la próxima revisión.
  }
  tryApply()
}

export function startAppUpdates() {
  if (sessionStorage.getItem(DONE_KEY)) {
    sessionStorage.removeItem(DONE_KEY)
    notify('success', '¡App actualizada!', 'Ya tienes la versión más nueva.', 4000)
  }
  window.addEventListener('fullchina:new-version', () => { pending = true; tryApply() })
  window.addEventListener('fullchina:pwa-update-apply-failed', () => {
    applying = false
    notify('info', 'No se pudo actualizar', 'Lo intentamos de nuevo en un momento.', 5000)
  })
  if (import.meta.env.DEV) return
  window.addEventListener('online', () => { void checkVersion() })
  document.addEventListener('visibilitychange', () => { void checkVersion() })
  window.setInterval(() => { void checkVersion() }, CHECK_MS)
  window.setInterval(tryApply, 3000)
  void checkVersion()
}
