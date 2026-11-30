import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useLocation, useNavigate, MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardQuickAccess } from './DashboardQuickAccess'

vi.mock('../context/auth-context', () => ({ useAuth: () => ({ user: { role: 'owner', allowedModules: null } }) }))
vi.mock('../pages/Comandas', () => ({ Comandas: () => <div>Vista de comandas {(useLocation().state as { openOrderId?: string } | null)?.openOrderId}</div> }))
vi.mock('../pages/Caja', () => ({ Caja: ({ embedded }: { embedded?: boolean }) => <div>Vista de ventas {embedded ? 'integrada' : ''}</div> }))
vi.mock('../pages/Menu', () => ({ Menu: () => <div>Vista de menú</div> }))
vi.mock('../pages/Mesas', () => ({ Mesas: () => { const navigate = useNavigate(); return <button type="button" onClick={() => navigate('/caja')}>Tomar pedido</button> } }))
vi.mock('../pages/Inventario', () => ({ Inventario: () => <div>Vista de inventario</div> }))
vi.mock('../pages/Clientes', () => ({ Clientes: () => <div>Vista de clientes</div> }))

const shortcutCases: Array<[string, string, string]> = [
  ['/comandas', 'Comandas', 'Vista de comandas'],
  ['/caja', 'Ventas', 'Vista de ventas integrada'],
  ['/menu', 'Menú', 'Vista de menú'],
  ['/inventario', 'Inventario', 'Vista de inventario'],
  ['/clientes', 'Clientes', 'Vista de clientes'],
]

function BrowserPath() {
  return <output data-testid="browser-path">{useLocation().pathname}</output>
}

function open(path: string, state?: unknown) {
  const onClose = vi.fn()
  render(
    <MemoryRouter initialEntries={['/inicio']}>
      <BrowserPath />
      <DashboardQuickAccess target={{ path, state }} onClose={onClose} />
    </MemoryRouter>,
  )
  return onClose
}

describe('DashboardQuickAccess', () => {
  afterEach(() => {
    document.body.style.overflow = ''
  })

  it.each(shortcutCases)('muestra %s dentro de un diálogo superpuesto', async (path, title, view) => {
    const onClose = open(path)

    expect(await screen.findByText(view)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  })

  it('entrega a la pantalla los datos con los que se abrió', async () => {
    open('/comandas', { openOrderId: 'orden-7' })

    expect(await screen.findByText('Vista de comandas orden-7')).toBeInTheDocument()
  })

  it('navega dentro de la ventana sin cambiar la ruta de la app y permite volver', async () => {
    open('/mesas')

    fireEvent.click(await screen.findByRole('button', { name: 'Tomar pedido' }))
    expect(await screen.findByText('Vista de ventas integrada')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Ventas' })).toBeInTheDocument()
    expect(screen.getByTestId('browser-path')).toHaveTextContent('/inicio')

    fireEvent.click(screen.getByRole('button', { name: 'Volver a Mesas' }))
    expect(await screen.findByRole('button', { name: 'Tomar pedido' })).toBeInTheDocument()
  })
})
