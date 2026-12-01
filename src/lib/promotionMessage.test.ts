import { describe, expect, it } from 'vitest'
import { buildPromotionWhatsAppMessage } from './promotionMessage'

describe('buildPromotionWhatsAppMessage', () => {
  it('arma el mensaje con precio, precio anterior y nota, conservando [Nombre]', () => {
    const message = buildPromotionWhatsAppMessage({
      tag: 'Combo', title: 'Arroz + Lumpia', subtitle: 'Para compartir', price: '8', oldPrice: '10', note: 'Solo viernes', icon: '🍚',
    })
    expect(message).toContain('¡Hola [Nombre]!')
    expect(message).toContain('🍚 *COMBO*')
    expect(message).toContain('*Arroz + Lumpia*')
    expect(message).toContain('Para compartir')
    expect(message).toContain('Ahora *$8* (antes ~$10~)')
    expect(message).toContain('📝 Solo viernes')
  })

  it('omite las líneas vacías y respeta precios escritos como texto', () => {
    const message = buildPromotionWhatsAppMessage({ title: 'Delivery gratis', price: 'Bs 200', subtitle: '', note: '', icon: '' })
    expect(message).toContain('💰 Precio: *Bs 200*')
    expect(message).not.toContain('📝')
    expect(message).not.toMatch(/\n{3,}/)
  })
})
