import { describe, expect, it, vi } from 'vitest'
import { resolveEmailImage } from './dailySalesImages'

const site = 'https://example.test'
const reply = (type: string, status = 200) => new Response(null, { status, headers: { 'content-type': type } })

describe('fotos del reporte diario', () => {
  it('adjunta la foto guardada en la base, aunque el producto sea nuevo', async () => {
    const image = await resolveEmailImage('abc', 'data:image/jpeg;base64,/9j/4AAQ', site)
    expect(image.src).toBe('cid:producto-abc')
    expect(image.attachment).toEqual({ filename: 'producto-abc.jpg', content: '/9j/4AAQ', content_id: 'producto-abc' })
  })

  it('usa la foto original si no existe la optimizada', async () => {
    const request = vi.fn(async (url: RequestInfo | URL) => String(url).includes('/optimized/') ? reply('text/html') : reply('image/png'))
    expect((await resolveEmailImage('abc', '/productos/nuevo.png', site, request)).src).toBe(`${site}/productos/nuevo.png`)
  })

  it('deja sin foto lo que se vería roto', async () => {
    const request = vi.fn(async () => reply('text/html', 404))
    expect((await resolveEmailImage('abc', 'https://example.test/no.jpg', site, request)).src).toBeNull()
    expect((await resolveEmailImage('abc', 'data:text/html;base64,AAAA', site, request)).src).toBeNull()
    expect((await resolveEmailImage('abc', null, site, request)).src).toBeNull()
  })
})
