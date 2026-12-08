export interface PromotionForMessage {
  tag?: string | null
  title: string
  subtitle?: string | null
  price?: string | null
  oldPrice?: string | null
  note?: string | null
  icon?: string | null
}

/** Los precios de Promociones son texto libre: "5" → "$5", "$5" o "Bs 200" quedan igual. */
function formatPromoPrice(value?: string | null): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return /^\d+([.,]\d+)?$/.test(text) ? `$${text}` : text
}

/**
 * Arma el mensaje de WhatsApp de una promoción creada en /promociones.
 * Conserva [Nombre] para que la cola lo personalice por cliente.
 */
export function buildPromotionWhatsAppMessage(promo: PromotionForMessage): string {
  const icon = String(promo.icon ?? '').trim()
  const tag = String(promo.tag ?? '').trim()
  const title = promo.title.trim()
  const subtitle = String(promo.subtitle ?? '').trim()
  const note = String(promo.note ?? '').trim()
  const price = formatPromoPrice(promo.price)
  const oldPrice = formatPromoPrice(promo.oldPrice)

  const heading = [icon, tag ? `*${tag.toUpperCase()}*` : null].filter(Boolean).join(' ')
  const priceLine = price
    ? oldPrice && oldPrice !== price ? `💰 Ahora *${price}* (antes ~${oldPrice}~)` : `💰 Precio: *${price}*`
    : null

  return [
    '¡Hola [Nombre]! 👋🏻',
    '',
    heading || null,
    `*${title}*`,
    subtitle || null,
    priceLine,
    note ? `📝 ${note}` : null,
    '',
    'Haz tu pedido en Full China. ¡Te esperamos! 🥢',
  ].filter((line): line is string => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
}
