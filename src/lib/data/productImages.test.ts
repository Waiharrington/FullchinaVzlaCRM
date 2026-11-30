import { beforeEach, describe, expect, it, vi } from 'vitest'

const requested: Array<string[] | 'todas'> = []

vi.mock('./client', () => ({
  client: () => ({
    from: () => ({
      select: () => {
        const answer = (ids: string[]) => ({ data: ids.map(id => ({ id, image_url: `foto-${id}` })), error: null })
        return {
          in: async (_column: string, ids: string[]) => { requested.push(ids); return answer(ids) },
          then: (resolve: (value: unknown) => void) => { requested.push('todas'); resolve(answer(['a', 'b'])) },
        }
      },
    }),
  }),
}))

import { getProductImages } from './productImages'

describe('getProductImages', () => {
  beforeEach(() => { requested.length = 0 })

  it('descarga una foto una sola vez y la vuelve a pedir solo si el plato cambió', async () => {
    const first = await getProductImages([{ id: 'a', updated_at: '1' }, { id: 'b', updated_at: '1' }])
    expect(first.get('a')).toBe('foto-a')
    expect(requested).toEqual([['a', 'b']])

    requested.length = 0
    const again = await getProductImages([{ id: 'a', updated_at: '1' }, { id: 'b', updated_at: '1' }])
    expect(again.get('b')).toBe('foto-b')
    expect(requested).toEqual([])

    await getProductImages([{ id: 'a', updated_at: '2' }, { id: 'b', updated_at: '1' }])
    expect(requested).toEqual([['a']])
  })

  it('sin fecha de cambio no reutiliza la foto guardada', async () => {
    await getProductImages([{ id: 'c' }])
    await getProductImages([{ id: 'c' }])
    expect(requested).toEqual([['c'], ['c']])
  })
})
