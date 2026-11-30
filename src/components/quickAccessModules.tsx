import { lazy, type ReactElement } from 'react'
import type { Role } from './navItems'

// Cada acceso directo usa la misma pantalla que su ruta: lo que cambie allí se ve aquí.
const Caja = lazy(() => import('../pages/Caja').then(module => ({ default: module.Caja })))
const CajaOperativa = lazy(() => import('../pages/CajaOperativa').then(module => ({ default: module.CajaOperativa })))
const Comandas = lazy(() => import('../pages/Comandas').then(module => ({ default: module.Comandas })))
const Menu = lazy(() => import('../pages/Menu').then(module => ({ default: module.Menu })))
const Mesas = lazy(() => import('../pages/Mesas').then(module => ({ default: module.Mesas })))
const Inventario = lazy(() => import('../pages/Inventario').then(module => ({ default: module.Inventario })))
const Clientes = lazy(() => import('../pages/Clientes').then(module => ({ default: module.Clientes })))
const Compras = lazy(() => import('../pages/ComprasReal').then(module => ({ default: module.ComprasReal })))
const Produccion = lazy(() => import('../pages/ProduccionReal').then(module => ({ default: module.ProduccionReal })))
const Creditos = lazy(() => import('../pages/Mas').then(module => ({ default: module.Mas })))

export interface QuickModule {
  title: string
  loading: string
  render: (close: () => void) => ReactElement
  fallbackRoles?: Role[]
}

export const QUICK_MODULES: Record<string, QuickModule> = {
  '/comandas': { title: 'Comandas', loading: 'Tus pedidos y sus estados están por aparecer.', render: () => <Comandas /> },
  '/caja': { title: 'Ventas', loading: 'Tu resumen de caja estará listo enseguida.', render: close => <Caja embedded onClose={close} /> },
  '/menu': { title: 'Menú', loading: 'Platos y precios, listos para revisar.', render: () => <Menu /> },
  '/mesas': { title: 'Mesas', loading: 'Estamos organizando tus mesas.', render: () => <Mesas /> },
  '/inventario': { title: 'Inventario', loading: 'Existencias y alertas en un instante.', render: () => <Inventario /> },
  '/clientes': { title: 'Clientes', loading: 'Tus clientes estarán aquí enseguida.', render: () => <Clientes /> },
  '/caja-operativa': { title: 'Apertura y cierre', loading: 'La caja del día está por aparecer.', render: () => <CajaOperativa /> },
  '/compras': { title: 'Compras', loading: 'Tus compras están por aparecer.', render: () => <Compras /> },
  '/produccion': { title: 'Producción', loading: 'Los lotes de cocina están por aparecer.', render: () => <Produccion /> },
  '/creditos': { title: 'Créditos', loading: 'Las cuentas están por aparecer.', render: () => <Creditos /> },
}
