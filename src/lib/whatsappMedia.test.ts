import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: null }))

import { WHATSAPP_MEDIA_MAX_BYTES, safeMediaFileName, validateWhatsAppMedia, whatsappMediaKind } from './whatsappMedia'

describe('adjuntos de WhatsApp', () => {
  it('reconoce fotos, videos y PDF', () => {
    expect(whatsappMediaKind('image/jpeg')).toBe('image')
    expect(whatsappMediaKind('video/mp4')).toBe('video')
    expect(whatsappMediaKind('application/pdf')).toBe('document')
    expect(whatsappMediaKind('application/zip')).toBeNull()
  })

  it('rechaza tipos no permitidos, archivos vacíos y los de más de 16 MB', () => {
    expect(validateWhatsAppMedia({ type: 'image/png', size: 1000 })).toBeNull()
    expect(validateWhatsAppMedia({ type: 'application/zip', size: 1000 })).toMatch(/Solo se pueden adjuntar/)
    expect(validateWhatsAppMedia({ type: 'video/mp4', size: WHATSAPP_MEDIA_MAX_BYTES + 1 })).toMatch(/16 MB/)
    expect(validateWhatsAppMedia({ type: 'video/mp4', size: 0 })).toMatch(/vacío/)
  })

  it('limpia el nombre del archivo para la ruta', () => {
    expect(safeMediaFileName('Promoción del día (1).jpg')).toBe('Promocion-del-dia-1-.jpg')
    expect(safeMediaFileName('../../x/y.png')).toBe('..-..-x-y.png')
    expect(safeMediaFileName('???')).toBe('adjunto')
  })
})
