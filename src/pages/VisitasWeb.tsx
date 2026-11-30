import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { ChartLine, Clock, DoorOpen, LogOut, RefreshCw, ShoppingBag, Users, UtensilsCrossed } from 'lucide-react'
import { buildFunnel, getWebAnalyticsReport, STAGE_LABELS, type CountRow, type WebAnalyticsReport } from '../lib/webAnalyticsReport'
import './VisitasWeb.css'

const RANGES = [{ days: 1, label: 'Hoy' }, { days: 7, label: '7 días' }, { days: 30, label: '30 días' }, { days: 90, label: '90 días' }]
const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const STEP_NAMES: Record<string, string> = {
  inicio: 'Inicio', menu: 'Carta', contacto: 'Contacto', perfil: 'Perfil', cart: 'Carrito', delivery: 'Forma de entrega',
  pickup: 'Retiro', address: 'Dirección', details: 'Datos', confirm: 'Revisión', sent: 'Enviado', takeaway: 'Retiro en el local',
}
const BREAKDOWNS = [
  ['device', 'Tipo de dispositivo'], ['os', 'Sistema'], ['browser', 'Navegador'], ['source', 'De dónde llegan'],
  ['campaign', 'Campañas'], ['screen', 'Tamaño de pantalla'], ['connection', 'Conexión'], ['language', 'Idioma'],
] as const

const caracasDay = (daysAgo: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date(Date.now() - daysAgo * 86_400_000))
const duration = (seconds: number) => seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
const percent = (part: number, total: number) => total ? `${Math.round((part / total) * 100)} %` : '0 %'
const readable = (label: string) => {
  const [step, ...rest] = label.split(': ')
  return rest.length ? `${STEP_NAMES[step] ?? step}: ${rest.join(': ')}` : STEP_NAMES[label] ?? label
}

const KPI_ICONS = [DoorOpen, Users, ShoppingBag, UtensilsCrossed, Clock, LogOut]
const ART = '/optimized/pedir-v2/'

function GroupTitle({ dish, children }: { dish: string; children: string }) {
  return <p className="visits-group"><img src={`${ART}platos/${dish}.webp`} alt="" aria-hidden="true" />{children}</p>
}

function Bars({ title, rows, empty = 'Sin datos todavía.', columns = false }: { title: string; rows: Array<{ label: string; value: number; note?: string; short?: string }>; empty?: string; columns?: boolean }) {
  const max = Math.max(1, ...rows.map(row => row.value))
  return <section className="visits-card">
    <h2>{title}</h2>
    {rows.length === 0 ? <p className="visits-empty">{empty}</p> : <ul className={columns ? 'visits-bars is-columns' : 'visits-bars'}>
      {rows.map(row => <li key={row.label} title={`${row.label}: ${row.value}`}>
        <div><span>{row.short ?? row.label}</span><strong>{row.value}{row.note && <small> · {row.note}</small>}</strong></div>
        <i><b style={{ width: `${(row.value / max) * 100}%`, '--v': (row.value / max) * 100 } as CSSProperties} /></i>
      </li>)}
    </ul>}
  </section>
}

const toRows = (rows: CountRow[] | undefined, note?: (row: CountRow) => string) =>
  (rows ?? []).map(row => ({ label: readable(row.label), value: row.count, note: note?.(row) }))

export function VisitasWeb() {
  const [days, setDays] = useState(7)
  const [report, setReport] = useState<WebAnalyticsReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setReport(await getWebAnalyticsReport(caracasDay(days - 1), caracasDay(0)))
    } catch (cause) {
      setReport(null)
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las visitas.')
    } finally { setLoading(false) }
  }, [days])

  useEffect(() => { void load() }, [load])

  const totals = report?.totals
  const funnel = report ? buildFunnel(report.stages) : []
  // El mayor abandono, sin contar el paso opcional de abrir un plato.
  const stall = funnel.slice(0, -1).filter(step => step.stoppedHere > 0).sort((a, b) => b.stoppedHere - a.stoppedHere)[0]

  return <div className="page animate-fade-in visits-page">
    <header className="visits-head">
      <div>
        <h1 className="page-title"><ChartLine size={22} /> Visitas de la página</h1>
        <p className="page-subtitle">Quién entra y hasta dónde llega.</p>
      </div>
      <span className="visits-art" aria-hidden="true"><img src={`${ART}platos/d82a1cdc.webp`} alt="" /><img src={`${ART}caja.webp`} alt="" /></span>
      <div className="visits-ranges" role="group" aria-label="Periodo">
        {RANGES.map(range => <button key={range.days} type="button" className={days === range.days ? 'active' : ''} aria-pressed={days === range.days} onClick={() => setDays(range.days)}>{range.label}</button>)}
        <button type="button" aria-label="Actualizar" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /></button>
      </div>
    </header>

    {loading && <p className="visits-loading" role="status"><img src={`${ART}wok-mark.webp`} alt="" />Cargando visitas…</p>}
    {error && <p className="visits-error" role="alert">{error}</p>}

    {!loading && report && totals && <>
      <p className="visits-since">{report.trackingSince
        ? `Las visitas se registran desde el ${new Date(report.trackingSince).toLocaleDateString('es-VE', { timeZone: 'America/Caracas' })}.`
        : 'Todavía no hay visitas registradas. Los pedidos web sí incluyen el historial anterior.'}</p>

      <section className="visits-kpis" aria-label="Resumen">
        {[
          ['Visitas', totals.visits, `${totals.installedVisits} desde la app instalada`],
          ['Personas distintas', totals.visitors, `${totals.returningVisitors} ya habían entrado`],
          ['Visitas con pedido', totals.orderingVisits, `${percent(totals.orderingVisits, totals.visits)} de las visitas`],
          ['Pedidos web', report.orders.total, `${report.orders.confirmed} confirmados · USD ${Number(report.orders.confirmedAmount).toFixed(2)}`],
          ['Tiempo promedio', duration(totals.avgSeconds), 'con la página a la vista'],
          ['Se fueron enseguida', percent(totals.bounces, totals.visits), 'menos de 10 s sin tocar un plato'],
        ].map(([label, value, note], index) => { const Icon = KPI_ICONS[index]; return <article key={label}><i aria-hidden="true"><Icon size={18} /></i><span>{label}</span><strong>{value}</strong><small>{note}</small></article> })}
      </section>

      <section className="visits-card visits-funnel">
        <h2>Dónde se quedan</h2>
        {stall && <p className="visits-highlight">El punto donde más visitas se detienen: <strong>{stall.label}</strong> ({stall.stoppedHere} no avanzaron de ahí).</p>}
        <ul className="visits-bars">
          {funnel.map(step => <li key={step.label} className={step.label === stall?.label ? 'is-stall' : undefined}>
            <div><span>{step.label}</span><strong>{step.visits}<small> · {step.percent} %</small></strong></div>
            <i><b style={{ width: `${step.percent}%` }} /></i>
          </li>)}
        </ul>
      </section>

      <div className="visits-grid">
        <GroupTitle dish="41db2c04">Cuándo entran y qué piden</GroupTitle>
        <Bars title="Visitas y pedidos por día" rows={report.daily.filter(day => day.visits || day.orders).reverse().map(day => ({ label: day.date.split('-').reverse().join('/'), value: day.visits, note: `${day.orders} pedidos` }))} />
        <Bars title="Pedidos web por estado" rows={report.orders.total ? [
          { label: 'Confirmados', value: report.orders.confirmed }, { label: 'Por confirmar', value: report.orders.pending },
          { label: 'Rechazados', value: report.orders.rejected }, { label: 'Vencidos', value: report.orders.expired },
          { label: 'Delivery', value: report.orders.delivery }, { label: 'Retiro', value: report.orders.takeaway },
        ] : []} />
        <Bars columns title="Horas con más visitas" rows={report.hours.map(row => ({ label: `${String(row.label).padStart(2, '0')}:00`, short: `${row.label}h`, value: row.count }))} />
        <Bars columns title="Días de la semana" rows={report.weekdays.map(row => ({ label: WEEKDAYS[row.label - 1], short: WEEKDAYS[row.label - 1]?.slice(0, 3), value: row.count }))} />
        <GroupTitle dish="a79e9da6">Quiénes son y desde dónde</GroupTitle>
        {BREAKDOWNS.map(([key, title]) => <Bars key={key} title={title} rows={toRows(report.breakdowns[key], row => `${row.orders ?? 0} con pedido`)} />)}
        <GroupTitle dish="6472a0b8">Qué miran en la carta</GroupTitle>
        <Bars title="Platos más abiertos" rows={toRows(report.events.product_view, row => `${row.visits} visitas`)} />
        <Bars title="Platos más agregados" rows={toRows(report.events.add_to_cart, row => `${row.visits} visitas`)} />
        <Bars title="Secciones usadas" rows={toRows(report.events.tab)} />
        <Bars title="Pasos del pedido vistos" rows={toRows(report.events.step)} />
        <GroupTitle dish="b8e60734">Dónde tropiezan</GroupTitle>
        <Bars title="Avisos y errores que vieron" rows={toRows(report.events.error, row => `${row.visits} visitas`)} empty="Nadie ha visto errores." />
        <Bars title="Búsquedas sin resultado" rows={toRows(report.events.search_empty)} />
        <Bars title="Vieron el aviso de cerrado" rows={(report.events.store_closed ?? []).map(row => ({ label: 'Veces mostrado', value: row.count, note: `${row.visits} visitas` }))} />
      </div>

      <section className="visits-card visits-history">
        <h2>Historial de visitas <small>(últimas 100)</small></h2>
        {report.recent.length === 0 ? <p className="visits-empty">Sin datos todavía.</p> : <div className="visits-table">
          <table>
            <thead><tr><th>Fecha y hora</th><th>Dispositivo</th><th>Origen</th><th>Duración</th><th>Llegó hasta</th><th>Último aviso</th></tr></thead>
            <tbody>{report.recent.map(visit => <tr key={visit.id}>
              <td data-label="Fecha y hora">{new Date(visit.startedAt).toLocaleString('es-VE', { timeZone: 'America/Caracas', dateStyle: 'short', timeStyle: 'short' })}{visit.returning && <small>Ya había entrado</small>}</td>
              <td data-label="Dispositivo">{visit.device ?? 'Sin dato'}<small>{[visit.os, visit.browser].filter(Boolean).join(' · ')}</small></td>
              <td data-label="Origen">{visit.source ?? 'Sin dato'}</td>
              <td data-label="Duración">{duration(visit.seconds)}</td>
              <td data-label="Llegó hasta" className={visit.stage === 7 ? 'is-ordered' : ''}>{STAGE_LABELS[visit.stage]}</td>
              <td data-label="Último aviso">{visit.lastError ? readable(visit.lastError) : '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </>}
  </div>
}
