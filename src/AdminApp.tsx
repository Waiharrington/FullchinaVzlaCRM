import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { RatesProvider } from './context/RatesProvider'
import { useAuth } from './context/auth-context'
import { SplashScreen } from './components/SplashScreen'
import { ModuleLoader } from './components/ModuleLoader'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { canAccessModule, type Role } from './components/navItems'
import { DashboardPushSettings } from './components/DashboardPushSettings'
import './styles/managementWorkspace.css'
import './styles/controlSizing.css'
import './styles/financeWorkspace.css'
import './styles/managementGroup.css'
import './styles/mobileExperience.css'
import './styles/mobileSafeArea.css'
import './styles/modalClose.css'

const loadInicioModule = () => import('./pages/Inicio').then(module => ({ default: module.Inicio }))
const Inicio = lazy(loadInicioModule)
const Caja = lazy(() => import('./pages/Caja').then(module => ({ default: module.Caja })))
const CajaOperativa = lazy(() => import('./pages/CajaOperativa').then(module => ({ default: module.CajaOperativa })))
const Comandas = lazy(() => import('./pages/Comandas').then(module => ({ default: module.Comandas })))
const Mesas = lazy(() => import('./pages/Mesas').then(module => ({ default: module.Mesas })))
const Cocina = lazy(() => import('./pages/Cocina').then(module => ({ default: module.Cocina })))
const Clientes = lazy(() => import('./pages/Clientes').then(module => ({ default: module.Clientes })))
const Proveedores = lazy(() => import('./pages/Proveedores').then(module => ({ default: module.Proveedores })))
const Inventario = lazy(() => import('./pages/Inventario').then(module => ({ default: module.Inventario })))
const Produccion = lazy(() => import('./pages/ProduccionReal').then(module => ({ default: module.ProduccionReal })))
const Recetas = lazy(() => import('./pages/RecetasReal').then(module => ({ default: module.RecetasReal })))
const Compras = lazy(() => import('./pages/ComprasReal').then(module => ({ default: module.ComprasReal })))
const Finanzas = lazy(() => import('./pages/Finanzas').then(module => ({ default: module.Finanzas })))
const Nomina = lazy(() => import('./pages/Nomina').then(module => ({ default: module.Nomina })))
const Auditoria = lazy(() => import('./pages/Auditoria').then(module => ({ default: module.Auditoria })))
const Mas = lazy(() => import('./pages/Mas').then(module => ({ default: module.Mas })))
const Reportes = lazy(() => import('./pages/Reportes').then(module => ({ default: module.Reportes })))
const Almacen = lazy(() => import('./pages/Almacen').then(module => ({ default: module.Almacen })))
const MarketingWhatsApp = lazy(() => import('./pages/MarketingWhatsApp').then(module => ({ default: module.MarketingWhatsApp })))
const Fidelizacion = lazy(() => import('./pages/Fidelizacion').then(module => ({ default: module.Fidelizacion })))
const MenuSemanal = lazy(() => import('./pages/MenuSemanal').then(module => ({ default: module.MenuSemanal })))
const Menu = lazy(() => import('./pages/Menu').then(module => ({ default: module.Menu })))
const PaginaPedir = lazy(() => import('./pages/PaginaPedir').then(module => ({ default: module.PaginaPedir })))
const VisitasWeb = lazy(() => import('./pages/VisitasWeb').then(module => ({ default: module.VisitasWeb })))
const Gastos = lazy(() => import('./pages/Gastos').then(module => ({ default: module.Gastos })))
const Equipo = lazy(() => import('./pages/Equipo').then(module => ({ default: module.Equipo })))
const Promociones = lazy(() => import('./pages/Promociones').then(module => ({ default: module.Promociones })))

function ModuleRoute({ path, fallbackRoles, children }: { path: string; fallbackRoles?: Role[]; children: React.ReactNode }) {
  const { user } = useAuth()
  if (!user || !canAccessModule(path, user.role, user.allowedModules, fallbackRoles)) return <Navigate to="/caja" replace />
  return <>{children}</>
}

const forModule = (path: string, element: React.ReactNode, fallbackRoles?: Role[]) => (
  <ModuleRoute path={path} fallbackRoles={fallbackRoles}>{element}</ModuleRoute>
)

function InitialRouteContent({ children, onReady }: { children: React.ReactNode; onReady: () => void }) {
  useEffect(() => { onReady() }, [onReady])
  return <>{children}</>
}

function LoginRoute() {
  const { user, loading, splashDone, setSplashDone } = useAuth()
  const [showInitialSplash, setShowInitialSplash] = useState(() => !splashDone)
  const [initialRouteReady, setInitialRouteReady] = useState(false)
  const handleInitialSplashDone = useCallback(() => {
    setShowInitialSplash(false)
    setSplashDone(true)
  }, [setSplashDone])

  useEffect(() => {
    if (loading || !user) return
    let active = true
    void loadInicioModule().then(() => {
      if (active) setInitialRouteReady(true)
    }).catch(() => {
      if (active) setInitialRouteReady(true)
    })
    return () => { active = false }
  }, [loading, user])

  if (showInitialSplash) {
    return <SplashScreen onDone={handleInitialSplashDone} minDuration={1200} ready={!loading && (!user || initialRouteReady)} />
  }

  return user ? <Navigate to="/inicio" replace /> : <Login />
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, splashDone, setSplashDone } = useAuth()
  const [initialRouteReady, setInitialRouteReady] = useState(false)
  const [initialContentMounted, setInitialContentMounted] = useState(false)
  const handleSplashDone = useCallback(() => setSplashDone(true), [setSplashDone])
  const handleInitialRouteReady = useCallback(() => {
    setInitialRouteReady(true)
    setInitialContentMounted(true)
  }, [])
  const splashReady = !loading && (!user || initialRouteReady)

  return (
    <>
      {!splashDone ? <SplashScreen onDone={handleSplashDone} minDuration={1200} ready={splashReady} /> : null}
      {!loading && user ? (
        <Suspense fallback={initialContentMounted ? <ModuleLoader /> : null}>
          <InitialRouteContent onReady={handleInitialRouteReady}>{children}</InitialRouteContent>
        </Suspense>
      ) : null}
      {!loading && !user && splashDone ? <Navigate to="/login" replace /> : null}
    </>
  )
}

function AdminRoutes() {
  const { user, splashDone } = useAuth()
  const canSeeComandas = Boolean(user && canAccessModule('/comandas', user.role, user.allowedModules))

  // Pide las comandas apenas hay sesión, para que ya estén al abrir el módulo.
  useEffect(() => {
    if (!canSeeComandas) return
    void import('./pages/comandas/boardData')
      .then(board => board.fetchBoardOrders('today'))
      .catch(() => undefined) // Comandas muestra su propio aviso si falla.
  }, [canSeeComandas])
  return (
    <Suspense fallback={null}>
      <>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/inicio" element={forModule('/', <Inicio />)} />
            <Route path="/caja" element={forModule('/caja', <Caja />)} />
            <Route path="/mesas" element={forModule('/mesas', <Mesas />)} />
            <Route path="/caja-operativa" element={forModule('/caja-operativa', <CajaOperativa />)} />
            <Route path="/comandas" element={forModule('/comandas', <Comandas />)} />
            <Route path="/cocina" element={forModule('/cocina', <Cocina />, ['owner', 'manager'])} />
            <Route path="/clientes" element={forModule('/clientes', <Clientes />)} />
            <Route path="/proveedores" element={forModule('/proveedores', <Proveedores />, ['owner', 'manager'])} />
            <Route path="/almacen" element={forModule('/almacen', <Almacen />)} />
            <Route path="/inventario" element={forModule('/inventario', <Inventario />)} />
            <Route path="/produccion" element={forModule('/produccion', <Produccion />)} />
            <Route path="/recetas" element={forModule('/recetas', <Recetas />)} />
            <Route path="/menu" element={forModule('/menu', <Menu />)} />
            <Route path="/pagina-pedir" element={forModule('/pagina-pedir', <PaginaPedir />)} />
            <Route path="/visitas" element={forModule('/visitas', <VisitasWeb />)} />
            <Route path="/menu-semanal" element={forModule('/menu-semanal', <MenuSemanal />)} />
            <Route path="/compras" element={forModule('/compras', <Compras />)} />
            <Route path="/gastos" element={forModule('/gastos', <Gastos />)} />
            <Route path="/finanzas" element={forModule('/finanzas', <Finanzas />)} />
            <Route path="/equipo" element={forModule('/equipo', <Equipo />)} />
            <Route path="/fidelizacion" element={forModule('/fidelizacion', <Fidelizacion />)} />
            <Route path="/marketing" element={forModule('/marketing', <MarketingWhatsApp />)} />
            <Route path="/nomina" element={forModule('/nomina', <Nomina />)} />
            <Route path="/creditos" element={forModule('/creditos', <Mas />)} />
            <Route path="/auditoria" element={forModule('/auditoria', <Auditoria />, ['owner'])} />
            <Route path="/mas" element={forModule('/mas', <Mas />)} />
            <Route path="/promociones" element={forModule('/promociones', <Promociones />)} />
            <Route path="/reportes" element={forModule('/reportes', <Reportes />)} />
          </Route>
          <Route path="/" element={<Navigate to="/pedir" replace />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
        {user && splashDone ? <DashboardPushSettings role={user.role} isDrawerOpen={false} promptOnEntry /> : null}
      </>
    </Suspense>
  )
}

export default function AdminApp() {
  return (
    <div className="admin-app">
      <RatesProvider><AuthProvider><AdminRoutes /></AuthProvider></RatesProvider>
    </div>
  )
}
