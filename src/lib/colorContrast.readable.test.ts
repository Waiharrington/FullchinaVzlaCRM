import { describe, expect, it } from 'vitest'
import { readableTextOn } from './colorContrast'

describe('readableTextOn', () => {
  it('pone tinta sobre amarillo y naranja claros, y blanco sobre rojo oscuro', () => {
    expect(readableTextOn('#FFC83D')).toBe('#17100E')
    expect(readableTextOn('#FF9E1B')).toBe('#17100E')
    expect(readableTextOn('#b91c1c')).toBe('#FFFFFF')
  })

  it('evalúa todos los colores de un degradado', () => {
    expect(readableTextOn('linear-gradient(135deg, #e11d2a, #7f1d1d)')).toBe('#FFFFFF')
    expect(readableTextOn('no-es-color')).toBe('#FFFFFF')
  })
})
