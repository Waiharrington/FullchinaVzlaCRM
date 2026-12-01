import { supabase } from './supabase'

export const WHATSAPP_MEDIA_BUCKET = 'fullchina-whatsapp-media'
/** WhatsApp acepta hasta ~16 MB en fotos y videos. */
export const WHATSAPP_MEDIA_MAX_BYTES = 16 * 1024 * 1024

const ALLOWED_TYPES: Record<string, 'image' | 'video' | 'document'> = {
  'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/gif': 'image',
  'video/mp4': 'video', 'video/3gpp': 'video', 'video/quicktime': 'video',
  'application/pdf': 'document',
}

export const WHATSAPP_MEDIA_ACCEPT = Object.keys(ALLOWED_TYPES).join(',')

export interface WhatsAppMediaAttachment {
  path: string
  mimeType: string
  fileName: string
}

export type WhatsAppMediaKind = 'image' | 'video' | 'document'

export function whatsappMediaKind(mimeType: string): WhatsAppMediaKind | null {
  return ALLOWED_TYPES[mimeType.toLowerCase()] ?? null
}

/** Devuelve un mensaje de error en español, o null si el archivo sirve. */
export function validateWhatsAppMedia(file: Pick<File, 'type' | 'size'>): string | null {
  if (!whatsappMediaKind(file.type)) return 'Solo se pueden adjuntar fotos (JPG, PNG, WEBP, GIF), videos (MP4, MOV, 3GP) o PDF.'
  if (file.size > WHATSAPP_MEDIA_MAX_BYTES) return 'El archivo supera los 16 MB que permite WhatsApp. Elige uno más liviano.'
  if (file.size === 0) return 'El archivo está vacío.'
  return null
}

/** Nombre seguro para la ruta: sin acentos, espacios ni barras. */
export function safeMediaFileName(name: string): string {
  const cleaned = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return (cleaned || 'adjunto').slice(-80)
}

export async function uploadWhatsAppMedia(file: File): Promise<WhatsAppMediaAttachment> {
  if (!supabase) throw new Error('No hay conexión con el almacenamiento de archivos')
  const problem = validateWhatsAppMedia(file)
  if (problem) throw new Error(problem)
  const path = `campaigns/${crypto.randomUUID()}/${safeMediaFileName(file.name)}`
  const { error } = await supabase.storage.from(WHATSAPP_MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw new Error(`No se pudo subir el adjunto: ${error.message}`)
  return { path, mimeType: file.type, fileName: file.name }
}

export async function removeWhatsAppMedia(path: string): Promise<void> {
  if (!supabase) return
  await supabase.storage.from(WHATSAPP_MEDIA_BUCKET).remove([path])
}
