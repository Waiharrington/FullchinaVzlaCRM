import { useState, useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../context/auth-context'
import { Menu, X, LogOut } from 'lucide-react'
import { allNavItems, canAccessModule } from './navItems'
import './BottomNav.css'
import './BottomNavV2.css'

export function BottomNav() {
  const location = useLocation()
  const { user, signOut } = useAuth()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isMenuClosing, setIsMenuClosing] = useState(false)
  const closeTimerRef = useRef<number | null>(null)

  const closeMenu = () => {
    if (!isMenuOpen || isMenuClosing) return
    setIsMenuClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      setIsMenuOpen(false)
      setIsMenuClosing(false)
      closeTimerRef.current = null
    }, 250)
  }

  const toggleMenu = () => {
    if (isMenuOpen) {
      closeMenu()
      return
    }
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
    setIsMenuClosing(false)
    setIsMenuOpen(true)
  }

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
  }, [])

  // Deshabilita el scroll del fondo cuando el menú está abierto
  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isMenuOpen])

  // Filtramos las rutas permitidas para el usuario actual
  const allowedItems = allNavItems.filter(item =>
    canAccessModule(item.path, user?.role, user?.allowedModules)
  )

  // En la barra inferior (BottomNav) mostramos solo los primeros 4 elementos principales
  const bottomItems = allowedItems.slice(0, 4)
  // En el menú "Más" mostramos el RESTO de los elementos (los que no cupieron)
  const menuItems = allowedItems.slice(4)

  return (
    <>
      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {bottomItems.map((item) => {
            const Icon = item.icon
            const isActive = isActiveItem(item.path, location.pathname)
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={closeMenu}
                className={`bottom-nav-item ${isActive ? 'active' : ''}`}
              >
                <div className="bottom-nav-icon-wrap">
                  <Icon size={20} strokeWidth={isActive ? 2.2 : 1.6} />
                  {isActive && <div className="bottom-nav-active-dot" />}
                </div>
                <span className="bottom-nav-label">{item.path === '/' ? 'Inicio' : item.label}</span>
              </NavLink>
            )
          })}

          {/* Botón de Menú (Más) */}
          <button 
            className={`bottom-nav-item ${isMenuOpen ? 'active' : ''}`}
            onClick={toggleMenu}
          >
            <div className="bottom-nav-icon-wrap">
              {isMenuOpen ? <X size={20} strokeWidth={2.2} /> : <Menu size={20} strokeWidth={1.6} />}
              {isMenuOpen && <div className="bottom-nav-active-dot" />}
            </div>
            <span className="bottom-nav-label">Más</span>
          </button>
        </div>
      </nav>

      {/* OVERLAY DEL MENÚ */}
      {isMenuOpen && (
        <div className={`bottom-nav-overlay${isMenuClosing ? ' closing' : ''}`}>
          <div className={`bottom-nav-drawer${isMenuClosing ? ' closing' : ''}`}>
            <div className="bottom-nav-drawer-header">
              <img src="/optimized/pedir-v2/caja.webp" alt="" aria-hidden="true" />
              <div>
                <h2>Menú Principal</h2>
                <p aria-hidden="true">¿Qué se cocina hoy?</p>
              </div>
              <button className="bottom-nav-close" onClick={closeMenu} aria-label="Cerrar menú">
                <X size={24} />
              </button>
            </div>
            
            <div className="bottom-nav-drawer-content">
              {menuItems.map((item, index) => {
                const Icon = item.icon
                const isActive = isActiveItem(item.path, location.pathname)
                const showGroup = index === 0 || item.group !== menuItems[index - 1].group

                return (
                  <div key={item.path}>
                    {showGroup && (
                      <div className="bottom-nav-group" data-group={item.group}>{item.group.toUpperCase()}</div>
                    )}
                    <NavLink
                      to={item.path}
                      onClick={closeMenu}
                      className={`bottom-nav-drawer-item ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={20} className="bottom-nav-drawer-icon" />
                      <span>{item.label}</span>
                    </NavLink>
                  </div>
                )
              })}
            </div>

            <div className="bottom-nav-drawer-footer">
              <button className="bottom-nav-logout" onClick={() => { closeMenu(); signOut(); }}>
                <LogOut size={20} />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function isActiveItem(path: string, pathname: string): boolean {
  if (path === '/') return pathname === '/'
  return pathname === path || pathname.startsWith(path + '/')
}
