import { client } from './client'

/*
 * Las fotos de los platos están guardadas como texto dentro de sellable_products
 * y pesan varios MB. Las listas se piden sin ellas; cada foto se guarda en el
 * dispositivo y solo se vuelve a bajar cuando cambia updated_at del plato.
 */
export type ProductImageStamp = { id: string; updated_at?: string | null }

const STORE_NAME = 'fullchina-product-images-v1'
const memory = new Map<string, { version: string; url: string | null }>()

const storeKey = (id: string) => `/__product-image/${encodeURIComponent(id)}`

async function openStore(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(STORE_NAME)
  } catch {
    return null // Navegación privada o almacenamiento bloqueado.
  }
}

async function readStored(store: Cache, id: string) {
  try {
    const response = await store.match(storeKey(id))
    return response ? await response.json() as { version: string; url: string | null } : null
  } catch {
    return null
  }
}

/** Foto de cada plato, siempre completa: lo que no está guardado se descarga. */
export async function getProductImages(stamps: ProductImageStamp[]): Promise<Map<string, string | null>> {
  const images = new Map<string, string | null>()
  if (stamps.length === 0) return images
  const store = await openStore()
  const missing: ProductImageStamp[] = []

  await Promise.all(stamps.map(async stamp => {
    const version = stamp.updated_at ?? ''
    let saved = memory.get(stamp.id) ?? null
    if ((!saved || saved.version !== version) && store) saved = await readStored(store, stamp.id)
    // Sin fecha de cambio no hay forma de saber si la foto guardada sigue vigente.
    if (version && saved && saved.version === version) {
      memory.set(stamp.id, saved)
      images.set(stamp.id, saved.url)
    } else {
      missing.push(stamp)
    }
  }))

  if (missing.length === 0) return images

  // Pocas fotos: se piden por id. Casi todas: una sola consulta sin filtro.
  const query = client().from('sellable_products').select('id,image_url')
  const { data, error } = await (missing.length <= 40 ? query.in('id', missing.map(stamp => stamp.id)) : query)
  if (error) throw error
  const downloaded = new Map(((data ?? []) as Array<{ id: string; image_url: string | null }>).map(row => [row.id, row.image_url ?? null]))

  for (const stamp of missing) {
    const url = downloaded.get(stamp.id) ?? null
    const entry = { version: stamp.updated_at ?? '', url }
    images.set(stamp.id, url)
    if (!entry.version || !downloaded.has(stamp.id)) continue
    memory.set(stamp.id, entry)
    // Guardar no debe retrasar la pantalla ni romperla si no hay espacio.
    void store?.put(storeKey(stamp.id), new Response(JSON.stringify(entry))).catch(() => undefined)
  }
  return images
}
