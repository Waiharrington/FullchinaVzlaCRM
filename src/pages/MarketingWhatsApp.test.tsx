import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MarketingWhatsApp } from './MarketingWhatsApp'
import { dateKeyInTimeZone } from '../lib/money'

const mocks = vi.hoisted(() => ({
  getCustomers: vi.fn(), getWhatsAppMessages: vi.fn(), getWhatsAppSegments: vi.fn(), getWhatsAppTemplates: vi.fn(),
  getActivePromotionsForWhatsApp: vi.fn(), queueWhatsAppMessages: vi.fn(), cancelQueuedWhatsAppMessages: vi.fn(),
  deleteWhatsAppSegment: vi.fn(), deleteWhatsAppTemplate: vi.fn(), saveWhatsAppSegment: vi.fn(), saveWhatsAppTemplate: vi.fn(),
}))

vi.mock('../lib/dataService', () => ({ ...mocks }))
vi.mock('../context/auth-context', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }))
vi.mock('../lib/liveDataRefresh', () => ({ useLiveDataRefresh: () => {} }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) } }))

const media = vi.hoisted(() => ({
  uploadWhatsAppMedia: vi.fn(async (file: File) => ({ path: `campaigns/x/${file.name}`, mimeType: file.type, fileName: file.name })),
  removeWhatsAppMedia: vi.fn(async () => {}),
}))
vi.mock('../lib/whatsappMedia', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/whatsappMedia')>()), ...media }))
if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:preview'
if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {}

const customer = { id: 'c1', name: 'Ana Pérez', phone: '04141234567', totalVisits: 12, lastVisit: null, birthday: dateKeyInTimeZone() }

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

  it('adjunta una foto, la sube al confirmar y la encola con cada mensaje', async () => {
    render(<MarketingWhatsApp />)
    await screen.findByRole('button', { name: 'Elegir promoción…' })
    const photo = new File(['abc'], 'promo.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('wa-attachment-input'), { target: { files: [photo] } })
    expect(await screen.findByText('promo.jpg')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Enviar ahora/ }))
    expect(await screen.findByText(/Cada mensaje lleva el adjunto/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, enviar ahora' }))

    await vi.waitFor(() => expect(mocks.queueWhatsAppMessages).toHaveBeenCalled())
    expect(media.uploadWhatsAppMedia).toHaveBeenCalledWith(photo)
    expect(mocks.queueWhatsAppMessages.mock.calls[0][0].media).toEqual({ path: 'campaigns/x/promo.jpg', mimeType: 'image/jpeg', fileName: 'promo.jpg' })
  })

  it('rechaza archivos que no son foto, video o PDF', async () => {
    render(<MarketingWhatsApp />)
    await screen.findByRole('button', { name: 'Elegir promoción…' })
    fireEvent.change(screen.getByTestId('wa-attachment-input'), { target: { files: [new File(['x'], 'datos.zip', { type: 'application/zip' })] } })
    expect(await screen.findByText(/Solo se pueden adjuntar/)).toBeInTheDocument()
    expect(screen.queryByText('datos.zip')).not.toBeInTheDocument()
  })
})
