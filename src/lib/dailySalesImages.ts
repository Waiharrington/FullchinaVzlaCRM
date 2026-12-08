/** Fotos del reporte por correo: cada una debe verse o quedar sin foto, nunca rota. */
export interface EmailImageAttachment {
  filename: string
  content: string
  content_id: string
}

export interface EmailImage {
  src: string | null
  attachment?: EmailImageAttachment
}

const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,([a-z0-9+/=\s]+)$/i
const MAX_BASE64_LENGTH = 3_000_000

async function isReachableImage(url: string, request: typeof fetch) {
  try {
    const response = await request(url, { method: 'HEAD', signal: AbortSignal.timeout(5_000) })
    return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/')
  } catch {
    return false
  }
}

export async function resolveEmailImage(productId: string, imageUrl: unknown, siteOrigin: string, request: typeof fetch = fetch): Promise<EmailImage> {
  const value = typeof imageUrl === 'string' ? imageUrl.trim() : ''
  if (!value) return { src: null }

  // Las fotos guardadas dentro de la base van adjuntas: el correo no muestra enlaces "data:".
  if (value.startsWith('data:')) {
    const match = value.match(DATA_IMAGE)
    if (!match || match[2].length > MAX_BASE64_LENGTH) return { src: null }
    const type = match[1].toLowerCase()
    const contentId = `producto-${productId}`
    return {
      src: `cid:${contentId}`,
      attachment: { filename: `${contentId}.${type === 'jpeg' ? 'jpg' : type}`, content: match[2].replace(/\s/g, ''), content_id: contentId },
    }
  }

  const absolute = (path: string) => /^https?:\/\//i.test(path) ? path : `${siteOrigin}${path.startsWith('/') ? '' : '/'}${path}`
  const local = value.match(/^\/productos\/([^/?#]+)\.(?:png|jpe?g|webp)([?#].*)?$/i)
  const candidates = local ? [`/optimized/productos/${local[1]}.webp${local[2] || ''}`, value] : [value]
  for (const candidate of candidates) {
    if (await isReachableImage(absolute(candidate), request)) return { src: absolute(candidate) }
  }
  return { src: null }
}
