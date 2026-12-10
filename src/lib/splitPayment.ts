import type { PaymentMethod } from './dataService'

type CashCurrency = 'USD' | 'VES'

// El efectivo en dólares y el efectivo en bolívares son cajas distintas: en un
// pago combinado pueden usarse a la vez. Cualquier otro método no se repite.
export function splitMethodsConflict(
  primary: { method: PaymentMethod; cashCurrency: CashCurrency },
  secondary: { method: PaymentMethod; cashCurrency: CashCurrency },
): boolean {
  if (primary.method !== secondary.method) return false
  return primary.method !== 'cash' || primary.cashCurrency === secondary.cashCurrency
}

export function splitConflictMessage(method: PaymentMethod): string {
  return method === 'cash'
    ? 'Si cobras en efectivo de los dos lados, uno debe ser en dólares y el otro en bolívares'
    : 'Selecciona dos métodos de pago diferentes'
}

// Método que el selector debe bloquear según lo que eligió el otro lado:
// el efectivo nunca se bloquea porque puede ir en dos monedas.
export function blockedSplitMethod<T extends PaymentMethod>(otherMethod: T): T | undefined {
  return otherMethod === 'cash' ? undefined : otherMethod
}

// Un botón de moneda se bloquea si el otro lado ya cobra efectivo en esa moneda
// (salvo que este lado ya esté en ella, para poder corregir desde ahí).
export function isSplitCurrencyTaken(otherMethod: PaymentMethod, otherCurrency: CashCurrency, thisCurrency: CashCurrency, candidate: CashCurrency): boolean {
  return otherMethod === 'cash' && otherCurrency === candidate && thisCurrency !== candidate
}
