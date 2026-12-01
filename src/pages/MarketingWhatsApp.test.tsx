import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarketingWhatsApp } from './MarketingWhatsApp'

const mocks = vi.hoisted(() => ({
  getCustomers: vi.fn(), getWhatsAppMessages: vi.fn(), getWhatsAppSegments: vi.fn(), getWhatsAppTemplates: vi.fn(),
  getActivePromotionsForWhatsApp: vi.fn(), queueWhatsAppMessages: vi.fn(), cancelQueuedWhatsAppMessages: vi.fn(),
  deleteWhatsAppSegment: vi.fn(), deleteWhatsAppTemplate: vi.fn(), saveWhatsAppSegment: vi.fn(), saveWhatsAppTemplate: vi.fn(),
}))

vi.mock('../lib/dataService', () => ({ ...mocks }))
vi.mock('../context/auth-context', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }))
vi.mock('../lib/liveDataRefresh', () => ({ useLiveDataRefresh: () => {} }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) } }))

const customer = { id: 'c1', name: 'Ana Pérez', phone: '04141234567', totalVisits: 12, lastVisit: null, birthday: null }

describe('Campañas de WhatsApp con promociones', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCustomers.mockResolvedValue([customer])
    mocks.getWhatsAppMessages.mockResolvedValue([])
    mocks.getWhatsAppSegments.mockResolvedValue([])
    mocks.getWhatsAppTemplates.mockResolvedValue([])
    mocks.getActivePromotionsForWhatsApp.mockResolvedValue([
      { id: 'p1', tag: 'Combo', title: 'Arroz + Lumpia', subtitle: 'Para compartir', price: '8', oldPrice: '10', note: '', icon: '🍚' },
    ])
    mocks.queueWhatsAppMessages.mockResolvedValue({ count: 1, batchId: 'b1' })
  })

  it('llena el mensaje con la promoción elegida listo para enviar', async () => {
    render(<MarketingWhatsApp />)
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir promoción…' }))
    fireEvent.click(await screen.findByRole('option', { name: /Arroz \+ Lumpia/ }))
    const textarea = screen.getByRole('textbox', { name: /Mensaje/ }) as HTMLTextAreaElement
    expect(textarea.value).toContain('*Arroz + Lumpia*')
    expect(textarea.value).toContain('Ahora *$8* (antes ~$10~)')
  })
})
