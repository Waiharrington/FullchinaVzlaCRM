/** Forma de cada pantalla mientras carga: imita lo que va a aparecer. */
export type SkeletonBlock =
  | { type: 'banner' }
  | { type: 'week' }
  | { type: 'tickets' }
  | { type: 'tiles'; count: number }
  | { type: 'stats'; count: number; tone?: 'paper' }
  | { type: 'tabs'; count: number }
  | { type: 'search'; filters: number }
  | { type: 'photos'; count: number }
  | { type: 'cards'; count: number; shape: 'person' | 'stock' | 'recipe' | 'promo' | 'task' | 'reward' | 'report' }
  | { type: 'rows'; count: number; shape: 'receipt' | 'timeline' | 'staff' | 'task' }
  | { type: 'kanban'; columns: number }
  | { type: 'map'; tables: number }
  | { type: 'chart' }
  | { type: 'hero' }
  | { type: 'form'; fields: number }

export interface SkeletonScreen {
  title: string
  /** Foto del encabezado: distinta en cada pantalla. */
  art?: string
  blocks: SkeletonBlock[]
}

const dish = (id: string) => `/optimized/pedir-v2/platos/${id}.webp`
const BOX = '/optimized/pedir-v2/caja.webp'
const WOK = '/optimized/pedir-v2/wok-mark.webp'

export const SKELETON_SCREENS = {
  general: { title: 'Full China', art: BOX, blocks: [{ type: 'stats', count: 3 }, { type: 'search', filters: 1 }, { type: 'rows', count: 5, shape: 'receipt' }] },
  inicio: { title: 'Inicio', blocks: [{ type: 'banner' }, { type: 'week' }, { type: 'tickets' }, { type: 'tiles', count: 6 }, { type: 'chart' }] },
  caja: { title: 'Nueva venta', art: BOX, blocks: [{ type: 'tabs', count: 6 }, { type: 'search', filters: 1 }, { type: 'photos', count: 8 }] },
  comandas: { title: 'Comandas', art: WOK, blocks: [{ type: 'search', filters: 3 }, { type: 'kanban', columns: 4 }] },
  cocina: { title: 'Cocina', art: WOK, blocks: [{ type: 'kanban', columns: 3 }] },
  menu: { title: 'Menú', art: dish('6472a0b8'), blocks: [{ type: 'stats', count: 4 }, { type: 'search', filters: 2 }, { type: 'photos', count: 8 }] },
  'menu-semanal': { title: 'Menú semanal', art: dish('a6d1d84a'), blocks: [{ type: 'tabs', count: 7 }, { type: 'photos', count: 4 }] },
  'pagina-pedir': { title: 'Página de pedir', art: dish('41db2c04'), blocks: [{ type: 'tabs', count: 4 }, { type: 'cards', count: 4, shape: 'task' }] },
  visitas: { title: 'Visitas', art: dish('d82a1cdc'), blocks: [{ type: 'stats', count: 5, tone: 'paper' }, { type: 'chart' }, { type: 'rows', count: 4, shape: 'timeline' }] },
  mesas: { title: 'Mapa de mesas', art: BOX, blocks: [{ type: 'map', tables: 6 }] },
  clientes: { title: 'Clientes', art: BOX, blocks: [{ type: 'stats', count: 2, tone: 'paper' }, { type: 'search', filters: 2 }, { type: 'cards', count: 6, shape: 'person' }] },
  proveedores: { title: 'Proveedores', art: dish('a79e9da6'), blocks: [{ type: 'stats', count: 3, tone: 'paper' }, { type: 'search', filters: 3 }, { type: 'cards', count: 6, shape: 'person' }] },
  inventario: { title: 'Inventario', art: dish('b65fdd1e'), blocks: [{ type: 'stats', count: 4 }, { type: 'search', filters: 0 }, { type: 'tabs', count: 5 }, { type: 'cards', count: 6, shape: 'stock' }] },
  almacen: { title: 'Almacén', art: dish('b8e60734'), blocks: [{ type: 'tabs', count: 2 }, { type: 'stats', count: 3, tone: 'paper' }, { type: 'tabs', count: 2 }, { type: 'search', filters: 0 }, { type: 'cards', count: 6, shape: 'stock' }] },
  recetas: { title: 'Recetas', art: dish('41db2c04'), blocks: [{ type: 'tabs', count: 3 }, { type: 'search', filters: 2 }, { type: 'cards', count: 6, shape: 'recipe' }] },
  produccion: { title: 'Producción', art: dish('a6d1d84a'), blocks: [{ type: 'stats', count: 4, tone: 'paper' }, { type: 'search', filters: 0 }, { type: 'tabs', count: 4 }, { type: 'cards', count: 6, shape: 'recipe' }] },
  finanzas: { title: 'Finanzas', art: dish('719e1857'), blocks: [{ type: 'tabs', count: 4 }, { type: 'stats', count: 5, tone: 'paper' }, { type: 'cards', count: 4, shape: 'stock' }] },
  'caja-operativa': { title: 'Apertura y cierre', art: dish('d82a1cdc'), blocks: [{ type: 'hero' }, { type: 'stats', count: 2, tone: 'paper' }, { type: 'cards', count: 2, shape: 'task' }, { type: 'rows', count: 4, shape: 'receipt' }] },
  compras: { title: 'Compras', art: dish('a79e9da6'), blocks: [{ type: 'stats', count: 4, tone: 'paper' }, { type: 'search', filters: 2 }, { type: 'cards', count: 6, shape: 'stock' }] },
  nomina: { title: 'Nómina', art: dish('6472a0b8'), blocks: [{ type: 'tabs', count: 1 }, { type: 'cards', count: 4, shape: 'person' }] },
  creditos: { title: 'Créditos', art: dish('d82a1cdc'), blocks: [{ type: 'rows', count: 1, shape: 'task' }, { type: 'cards', count: 6, shape: 'person' }] },
  equipo: { title: 'Equipo', art: WOK, blocks: [{ type: 'stats', count: 3 }, { type: 'search', filters: 1 }, { type: 'rows', count: 5, shape: 'staff' }] },
  fidelizacion: { title: 'Fidelización', art: dish('b65fdd1e'), blocks: [{ type: 'stats', count: 4 }, { type: 'tabs', count: 4 }, { type: 'cards', count: 6, shape: 'reward' }] },
  promociones: { title: 'Promociones', art: dish('6472a0b8'), blocks: [{ type: 'stats', count: 2 }, { type: 'cards', count: 4, shape: 'promo' }] },
  auditoria: { title: 'Historial general', art: WOK, blocks: [{ type: 'search', filters: 2 }, { type: 'rows', count: 7, shape: 'timeline' }] },
  marketing: { title: 'Marketing por WhatsApp', art: dish('719e1857'), blocks: [{ type: 'rows', count: 1, shape: 'timeline' }, { type: 'stats', count: 4, tone: 'paper' }, { type: 'form', fields: 3 }, { type: 'cards', count: 4, shape: 'task' }] },
  gastos: { title: 'Gastos', art: dish('b8e60734'), blocks: [{ type: 'stats', count: 4, tone: 'paper' }, { type: 'search', filters: 2 }, { type: 'rows', count: 5, shape: 'receipt' }] },
  reportes: { title: 'Reportes', art: dish('a6d1d84a'), blocks: [{ type: 'search', filters: 1 }, { type: 'cards', count: 8, shape: 'report' }] },
  mas: { title: 'Configuración', art: WOK, blocks: [{ type: 'cards', count: 4, shape: 'task' }, { type: 'form', fields: 4 }] },
  delivery: { title: 'Delivery', art: BOX, blocks: [{ type: 'form', fields: 4 }] },
} satisfies Record<string, SkeletonScreen>

export type SkeletonScreenId = keyof typeof SKELETON_SCREENS

export function skeletonForPath(pathname: string): SkeletonScreenId {
  const id = pathname.split('/').filter(Boolean)[0] ?? 'inicio'
  return Object.prototype.hasOwnProperty.call(SKELETON_SCREENS, id) ? id as SkeletonScreenId : 'general'
}
