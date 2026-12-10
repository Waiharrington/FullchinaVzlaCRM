import { describe, expect, it } from 'vitest'
import { blockedSplitMethod, isSplitCurrencyTaken, splitConflictMessage, splitMethodsConflict } from './splitPayment'

const leg = (method: 'cash' | 'mobile' | 'card', cashCurrency: 'USD' | 'VES') => ({ method, cashCurrency })

describe('pago combinado', () => {
  it('permite efectivo en dólares y efectivo en bolívares a la vez', () => {
    expect(splitMethodsConflict(leg('cash', 'USD'), leg('cash', 'VES'))).toBe(false)
    expect(splitMethodsConflict(leg('cash', 'VES'), leg('cash', 'USD'))).toBe(false)
  })

  it('no permite efectivo en la misma moneda de los dos lados', () => {
    expect(splitMethodsConflict(leg('cash', 'USD'), leg('cash', 'USD'))).toBe(true)
    expect(splitMethodsConflict(leg('cash', 'VES'), leg('cash', 'VES'))).toBe(true)
  })

  it('sigue sin permitir el mismo método que no es efectivo', () => {
    expect(splitMethodsConflict(leg('mobile', 'USD'), leg('mobile', 'VES'))).toBe(true)
    expect(splitMethodsConflict(leg('cash', 'USD'), leg('mobile', 'USD'))).toBe(false)
  })

  it('el selector nunca bloquea el efectivo', () => {
    expect(blockedSplitMethod('cash')).toBeUndefined()
    expect(blockedSplitMethod('mobile')).toBe('mobile')
  })

  it('bloquea el botón de la moneda que ya usa el otro lado en efectivo', () => {
    expect(isSplitCurrencyTaken('cash', 'USD', 'VES', 'USD')).toBe(true)
    expect(isSplitCurrencyTaken('cash', 'USD', 'USD', 'USD')).toBe(false)
    expect(isSplitCurrencyTaken('cash', 'USD', 'VES', 'VES')).toBe(false)
    expect(isSplitCurrencyTaken('mobile', 'USD', 'VES', 'USD')).toBe(false)
  })

  it('explica qué corregir según el caso', () => {
    expect(splitConflictMessage('cash')).toContain('dólares')
    expect(splitConflictMessage('mobile')).toBe('Selecciona dos métodos de pago diferentes')
  })
})
