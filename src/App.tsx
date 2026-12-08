import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { BrowserRouter, Navigate, useLocation } from 'react-router-dom'

const PublicMenu = lazy(() => import('./pages/PublicMenu').then(module => ({ default: module.PublicMenu })))
const PwaInstallPrompt = lazy(() => import('./components/PwaInstallPrompt').then(module => ({ default: module.PwaInstallPrompt })))
const AdminApp = lazy(() => import('./AdminApp'))

function AppContent() {
  const location = useLocation()
  const isPublicMenu = /^\/pedir\/?$/i.test(location.pathname)
  const isPublicEntry = location.pathname === '/'
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.key])

  useLayoutEffect(() => {
    // If the public route was reached through an SPA transition, the browser
    // still has the admin HTML document and may bind installation to its
    // manifest. Reload once through Vercel's dedicated customer HTML entry.
    if (isPublicMenu && document.documentElement.dataset.pwaEntry !== 'cliente') {
      window.location.replace('/pedir')
    }
  }, [isPublicMenu])

  useEffect(() => {
    const link = document.getElementById('pwa-manifest')
    if (!link) return
    const href = isPublicMenu || isPublicEntry ? '/manifest-cliente.webmanifest' : '/manifest-admin.webmanifest'
    if (link.getAttribute('href') !== href) link.setAttribute('href', href)
  }, [isPublicMenu, isPublicEntry])

  if (isPublicEntry) return <Navigate to="/pedir" replace />
  if (isPublicMenu) return <>
    <Suspense fallback={<div style={{ backgroundColor: '#0A0706', width: '100vw', height: '100dvh' }} />}><PublicMenu /></Suspense>
    <Suspense fallback={null}><PwaInstallPrompt /></Suspense>
  </>
  // El bundle de AdminApp (login + dashboard + AuthProvider, que es quien
  // controla el splash real con barra de progreso) se descarga aquí. Antes
  // de que exista ese AuthProvider no hay forma de mostrar el splash real,
  // así que este fallback debe ser un fondo liso (nunca el ModuleLoader con
  // spinner) para no mostrar una "segunda pantalla de carga" distinta.
  return <Suspense fallback={<div style={{ backgroundColor: '#000', width: '100vw', height: '100dvh' }} />}><AdminApp /></Suspense>
}

export default function App() {
  return <BrowserRouter><AppContent /></BrowserRouter>
}
