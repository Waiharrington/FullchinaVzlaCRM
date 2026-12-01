import { describe, expect, it } from 'vitest'
import { resolveProductionOutput } from './productionOutput'

describe('resolveProductionOutput', () => {
  it('sends agridulce portion recipes to Pollo Agridulce regardless of protein chip', () => {
    expect(resolveProductionOutput('otro', 'P Agridulce porción')).toEqual({ name: 'pollo agridulce', label: 'Pollo Agridulce' })
    expect(resolveProductionOutput('pollo', 'P AGRIDULCE porcion')).toEqual({ name: 'pollo agridulce', label: 'Pollo Agridulce' })
  })

  it('keeps the protein-based outputs', () => {
    expect(resolveProductionOutput('pollo', 'Pollo porción')?.label).toBe('Pollo')
    expect(resolveProductionOutput('cerdo', null)?.label).toBe('Chuleta')
    expect(resolveProductionOutput('carne', 'Porcion de carne')?.label).toBe('Carne')
  })

  it('returns null when there is no known output', () => {
    expect(resolveProductionOutput('otro', null)).toBeNull()
    expect(resolveProductionOutput('jamon', 'Porción jamón')).toBeNull()
  })
})
