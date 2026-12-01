export function formatUsd(value: number) {
  return `$${Number(value || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatVes(value: number) {
  return `Bs. ${Number(value || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Convierte lo que escribe el usuario en un monto. Acepta coma o punto como
 * decimal ("25,50", "25.50") y separadores de miles ("1.250,50", "1,250.50",
 * "1.250.000"). Si hay ambos signos, el último es el decimal.
 */
export function parseMoneyInput(value: string): number {
  let normalized = value.trim().replace(/\s/g, '').replace(/[$]|bs\.?/gi, '')
  const lastComma = normalized.lastIndexOf(',')
  const lastDot = normalized.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.'
    const thousands = decimal === ',' ? '.' : ','
    normalized = normalized.split(thousands).join('').replace(decimal, '.')
  } else if (lastComma >= 0) {
    normalized = (normalized.match(/,/g)?.length ?? 0) > 1 ? normalized.replace(/,/g, '') : normalized.replace(',', '.')
  } else if ((normalized.match(/\./g)?.length ?? 0) > 1) {
    normalized = normalized.replace(/\./g, '')
  }
  const amount = Number(normalized)
  return Number.isFinite(amount) ? amount : 0
}

export function calculateCashChange(received: number, amountUsd: number, tenderCurrency: 'USD' | 'VES', rate: number | null | undefined, changeCurrency: 'USD' | 'VES' = tenderCurrency) {
  if (tenderCurrency === 'VES' && (!rate || rate <= 0)) return null
  // La base de datos guarda los montos recibidos en NUMERIC(...,2).
  // Normalizar aquí evita diferencias entre la vista previa y el RPC.
  const receivedRounded = Math.round((received + Number.EPSILON) * 100) / 100
  const receivedUsd = tenderCurrency === 'VES' ? receivedRounded / rate! : receivedRounded
  const changeUsd = Math.round((receivedUsd - amountUsd) * 100) / 100
  if (changeUsd <= 0) return { amount: 0, currency: changeCurrency, amountUsd: 0 }
  if (changeCurrency === 'VES' && (!rate || rate <= 0)) return null
  const amount = changeCurrency === 'VES' ? Math.round(changeUsd * rate! * 100) / 100 : changeUsd
  return { amount, currency: changeCurrency, amountUsd: changeUsd }
}

/**
 * Igual que formatUsd pero muestra hasta `maxDecimals` decimales cuando el
 * valor los tiene (sin rellenar con ceros más allá de 2). Útil para costos
 * unitarios o subtotales que se ingresan con 3-4 decimales para cálculos
 * exactos; los montos "redondos" siguen viéndose con 2 decimales.
 */
export function formatUsdPrecise(value: number, maxDecimals = 4) {
  return `$${Number(value || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  })}`
}

export function usdToVes(usd: number, bcvRate: number | null | undefined) {
  return bcvRate && bcvRate > 0 ? usd * bcvRate : null
}

export function formatRateDate(value: string | null) {
  if (!value) return 'fecha no disponible'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'fecha no disponible'
  return date.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Presenta una fecha DATE sin interpretarla como medianoche UTC. */
export function formatDateOnly(value: string, options?: Intl.DateTimeFormatOptions) {
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('es-VE', options)
}

export function dateKeyInTimeZone(date: Date = new Date(), timeZone = 'America/Caracas') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

/** Rango de instantes para un día calendario en la zona horaria indicada. */
export function dayRangeInTimeZone(date: Date = new Date(), timeZone = 'America/Caracas') {
  const startDate = dateKeyInTimeZone(date, timeZone)
  const [year, month, day] = startDate.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  const endDate = next.toISOString().slice(0, 10)
  // Venezuela mantiene UTC-4; el offset explícito evita que PostgreSQL
  // interprete la fecha como UTC y desplace las órdenes al día anterior.
  return {
    start: `${startDate}T00:00:00-04:00`,
    end: `${endDate}T00:00:00-04:00`,
  }
}
