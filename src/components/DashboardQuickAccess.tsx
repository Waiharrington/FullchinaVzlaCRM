import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MemoryRouter,
  Route,
  Routes,
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_RouteContext as RouteContext,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { ArrowLeft, X } from 'lucide-react'
import { useAuth } from '../context/auth-context'
import { canAccessModule } from './navItems'
import { QUICK_MODULES } from './quickAccessModules'
import './DashboardQuickAccess.css'

export interface QuickAccessTarget {
  path: string
  state?: unknown
}

interface DashboardQuickAccessProps {
  target: QuickAccessTarget
  onClose: () => void
}

// Capas que las pantallas abren encima: mientras haya una, Escape es para ella.
const INNER_LAYERS = '[aria-modal="true"], [class*="modal-overlay"], [class*="modal-backdrop"], .prv-overlay, .confirm-overlay'

function QuickAccessDialog({ homePath, onClose }: { homePath: string; onClose: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [closing, setClosing] = useState(false)
  const closeTimer = useRef<number | null>(null)
  const dialog = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const current = QUICK_MODULES[location.pathname]
  const title = current?.title ?? 'Acceso directo'

  const requestClose = useCallback(() => {
    if (closeTimer.current !== null) return
    setClosing(true)
    closeTimer.current = window.setTimeout(onClose, 190)
  }, [onClose])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const coveredByInner = Array.from(document.querySelectorAll(INNER_LAYERS))
        .some(layer => layer !== dialog.current && !layer.contains(dialog.current))
      if (!coveredByInner) requestClose()
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [requestClose])

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
  }, [])

  // Volver al Inicio desde una pantalla interna solo cierra la ventana.
  useEffect(() => {
    if (location.pathname === '/inicio' || location.pathname === '/') requestClose()
    else if (body.current) body.current.scrollTop = 0
  }, [location.pathname, requestClose])

  const allowed = Boolean(current && (!user || canAccessModule(location.pathname, user.role, user.allowedModules, current.fallbackRoles)))

  return (
    <div className={`db-quick-access-overlay${closing ? ' closing' : ''}`} onClick={event => { if (event.target === event.currentTarget) requestClose() }}>
      <section ref={dialog} className={`db-quick-access-dialog${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="db-quick-access-title" tabIndex={-1}>
        <header className="db-quick-access-header">
          {location.pathname !== homePath ? (
            <button type="button" className="db-quick-access-back" onClick={() => navigate(homePath, { replace: true })} aria-label={`Volver a ${QUICK_MODULES[homePath]?.title ?? 'la pantalla anterior'}`}>
              <ArrowLeft size={20} />
            </button>
          ) : (
            <img className="db-quick-access-art" src="/optimized/pedir-v2/caja.webp" alt="" aria-hidden="true" />
          )}
          <div>
            <span>Acceso directo</span>
            <h2 id="db-quick-access-title">{title}</h2>
          </div>
          <button type="button" className="db-quick-access-close" autoFocus onClick={requestClose} aria-label={`Cerrar ${title}`}>
            <X size={20} />
          </button>
        </header>
        <div ref={body} className="db-quick-access-body">
          {allowed && current ? (
            <Suspense key={location.pathname} fallback={<div className="db-quick-access-loading" role="status" aria-label={`Preparando ${title}`}>
              <img src="/optimized/pedir-v2/caja.webp" alt="" />
              <strong>Alistando {title}</strong>
              <p>{current.loading}</p>
              <span className="db-quick-access-loading-track" aria-hidden="true"><i /></span>
            </div>}>
              <Routes>
                <Route path={location.pathname} element={current.render(requestClose)} />
              </Routes>
            </Suspense>
          ) : (
            <div className="db-quick-access-loading" role="status">
              <img src="/optimized/pedir-v2/caja.webp" alt="" />
              <strong>No disponible aquí</strong>
              <p>Tu usuario no tiene acceso a esta pantalla.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

/**
 * Abre una pantalla completa de la app como ventana sobre el Inicio.
 * Tiene su propio historial en memoria, así que lo que la pantalla "navegue"
 * ocurre dentro de la ventana y la dirección del navegador no cambia.
 */
export function DashboardQuickAccess({ target, onClose }: DashboardQuickAccessProps) {
  // Dentro de .admin-app para que reciba los mismos estilos que la pantalla normal.
  const host = document.querySelector('.admin-app') ?? document.body

  return createPortal(
    <LocationContext.Provider value={null as never}>
      <RouteContext.Provider value={{ outlet: null, matches: [], isDataRoute: false }}>
        <MemoryRouter initialEntries={[{ pathname: target.path, state: target.state }]}>
          <QuickAccessDialog homePath={target.path} onClose={onClose} />
        </MemoryRouter>
      </RouteContext.Provider>
    </LocationContext.Provider>,
    host,
  )
}
