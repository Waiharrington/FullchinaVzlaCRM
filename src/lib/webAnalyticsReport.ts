import { supabase } from './supabase'

export type CountRow = { label: string; count: number; orders?: number; visits?: number }

export type WebAnalyticsReport = {
  trackingSince: string | null
  totals: {
    visits: number; visitors: number; returningVisitors: number; orderingVisits: number
    bounces: number; avgSeconds: number; installedVisits: number
  }
  orders: {
    total: number; confirmed: number; pending: number; rejected: number; expired: number
    delivery: number; takeaway: number; confirmedAmount: number
  }
  stages: Array<{ stage: number; visits: number }>
  daily: Array<{ date: string; visits: number; orders: number }>
  hours: Array<{ label: number; count: number }>
  weekdays: Array<{ label: number; count: number }>
  breakdowns: Record<string, CountRow[] | undefined>
  events: Record<string, CountRow[] | undefined>
  recent: Array<{
    id: string; startedAt: string; device: string | null; os: string | null; browser: string | null
    source: string | null; returning: boolean; seconds: number; stage: number; lastError: string | null
  }>
}

export const STAGE_LABELS = [
  'Entraron a la página', 'Abrieron un plato', 'Agregaron al pedido', 'Abrieron el carrito',
  'Eligieron entrega o retiro', 'Llegaron a sus datos', 'Llegaron a revisar el pedido', 'Enviaron el pedido',
]

/** Embudo acumulado: cada paso cuenta las visitas que llegaron al menos hasta ahí. */
export function buildFunnel(stages: WebAnalyticsReport['stages']) {
  const reached = STAGE_LABELS.map((label, index) => ({
    label,
    visits: stages.filter(row => row.stage >= index).reduce((sum, row) => sum + row.visits, 0),
    stoppedHere: stages.filter(row => row.stage === index).reduce((sum, row) => sum + row.visits, 0),
  }))
  const total = reached[0].visits
  return reached.map(step => ({ ...step, percent: total ? Math.round((step.visits / total) * 100) : 0 }))
}

export async function getWebAnalyticsReport(from: string, to: string): Promise<WebAnalyticsReport> {
  if (!supabase) throw new Error('La base de datos no está configurada.')
  const { data, error } = await supabase.rpc('fn_admin_get_web_analytics', { p_from: from, p_to: to })
  if (error) {
    throw new Error(error.code === 'PGRST202'
      ? 'Falta activar el registro de visitas en la base de datos (migración 20261129000000_web_analytics).'
      : error.message)
  }
  return data as WebAnalyticsReport
}
