import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Activity, AlertTriangle, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { getSystemActivityLogs, type SystemActivityLog } from '../lib/dataService'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { PageSkeleton } from '../components/PageSkeleton'
import { LoadingSkeleton } from '../components/LoadingSkeleton'
import { StyledSelect } from '../components/StyledSelect'
import Toast from '../components/Toast'
import './Auditoria.css'

const PAGE_SIZE = 100
const ROWS_PER_PAGE = 10

const ACTION_FILTERS = [
  { value: '', label: 'Todo' },
  { value: 'INSERT', label: 'Creados' },
  { value: 'UPDATE', label: 'Editados' },
  { value: 'DELETE', label: 'Eliminados' },
] as const

export function Auditoria() {
  const [logs, setLogs] = useState<SystemActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [migrationNeeded, setMigrationNeeded] = useState(false)
  const [search, setSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [page, setPage] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      setError('')
      setMigrationNeeded(false)
      const recent = await getSystemActivityLogs(0, PAGE_SIZE)
      setHasMore(recent.length === PAGE_SIZE)
      setLogs(previous => silent
        ? [...recent, ...previous.filter(old => !recent.some(item => item.id === old.id))]
        : recent)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Error cargando el historial general'
      if (message.includes('system_activity_logs') && message.includes('does not exist')) {
        setMigrationNeeded(true)
        setLogs([])
      } else {
        setError(message)
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const loadMore = async (size = PAGE_SIZE) => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const nextPage = await getSystemActivityLogs(logs.length, size)
      setLogs(previous => [...previous, ...nextPage.filter(item => !previous.some(old => old.id === item.id))])
      setHasMore(nextPage.length === size)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el historial anterior')
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => { void load() }, [load])
  useLiveDataRefresh('auditoria', () => load(true))

  /* Al buscar o filtrar se traen los cambios antiguos hasta revisar todo el historial. */
  const searchingOlder = Boolean(search.trim() || moduleFilter || actionFilter) && hasMore && !error
  useEffect(() => {
    if (searchingOlder && !loading && !loadingMore) void loadMore(500)
    // loadMore cambia en cada render; bastan estas señales para encadenar las cargas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchingOlder, loading, loadingMore, logs.length])

  const modules = useMemo(() => [...new Set(logs.map(log => log.module))].sort((a, b) => a.localeCompare(b, 'es')), [logs])
  const filteredLogs = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es')
    return logs.filter(log => {
      if (moduleFilter && log.module !== moduleFilter) return false
      if (actionFilter && log.action !== actionFilter) return false
      if (!normalizedSearch) return true
      const searchable = [log.actorName, log.module, log.action, log.entityTable, log.entityLabel, ...log.changedFields, ...Object.values(log.context), ...Object.entries(log.changes).flatMap(([key, values]) => [key, values.before, values.after])]
        .join(' ').toLocaleLowerCase('es')
      return searchable.includes(normalizedSearch)
    })
  }, [logs, moduleFilter, actionFilter, search])

  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / ROWS_PER_PAGE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageLogs = useMemo(() => filteredLogs.slice(currentPage * ROWS_PER_PAGE, (currentPage + 1) * ROWS_PER_PAGE), [filteredLogs, currentPage])
  const onLastPage = currentPage >= pageCount - 1

  const showPage = (next: number) => {
    setPage(next)
    listRef.current?.scrollIntoView?.({ block: 'start' })
  }
  /* En la última página cargada, "Siguiente" primero trae los cambios más antiguos. */
  const goForward = async () => {
    if (!onLastPage) return showPage(currentPage + 1)
    const pageIsFull = pageLogs.length === ROWS_PER_PAGE
    if (await loadMore()) showPage(pageIsFull ? currentPage + 1 : currentPage)
  }

  const days = useMemo(() => {
    const groups: { label: string; logs: SystemActivityLog[] }[] = []
    for (const log of pageLogs) {
      const label = dayLabel(log.occurredAt)
      const last = groups[groups.length - 1]
      if (last?.label === label) last.logs.push(log)
      else groups.push({ label, logs: [log] })
    }
    return groups
  }, [pageLogs])

  if (loading) return <PageSkeleton screen="auditoria" />

  if (migrationNeeded) {
    return (
      <div className="page audit-page animate-fade-in">
        <header className="page-header">
          <div><h1 className="page-title"><Activity size={22} className="page-title-icon" /> Historial general</h1><p className="page-subtitle">Cambios hechos en el sistema</p></div>
        </header>
        <div className="audit-pending">
          <AlertTriangle size={42} />
          <h3>Migración pendiente</h3>
          <p>Para empezar a registrar la actividad, aplica con backup previo la migración <code>20261003010000_general_activity_history.sql</code>.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page audit-page animate-fade-in">
      <header className="page-header activity-history-header">
        <div className="activity-history-heading">
          <div className="activity-history-title-line">
            <h1 className="page-title"><Activity size={22} className="page-title-icon" /> Historial general</h1>
            <button type="button" className="activity-history-refresh" onClick={() => void load()} aria-label="Actualizar historial general" title="Actualizar historial general"><RefreshCw size={16} /><span>Actualizar</span></button>
          </div>
          <p className="page-subtitle">Quién hizo cada cambio y a qué hora.</p>
        </div>
        <span className="audit-art" aria-hidden="true"><img src="/optimized/pedir-v2/wok-mark.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
      </header>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}

      <section className="card activity-history-card">
        <div className="activity-history-toolbar">
          <label className="activity-history-search"><Search size={16} /><input value={search} onChange={event => { setSearch(event.target.value); setPage(0) }} placeholder="Buscar persona, acción o registro" /></label>
          <div className="activity-history-module"><span>Módulo</span><StyledSelect className="activity-history-module-select" value={moduleFilter} onChange={event => { setModuleFilter(event.target.value); setPage(0) }} aria-label="Filtrar historial por módulo"><option value="">Todos</option>{modules.map(module => <option key={module} value={module}>{module}</option>)}</StyledSelect></div>
          <div className="activity-history-actions" role="group" aria-label="Filtrar por tipo de cambio">
            {ACTION_FILTERS.map(option => <button type="button" key={option.label} aria-pressed={actionFilter === option.value} onClick={() => { setActionFilter(option.value); setPage(0) }}>{option.label}</button>)}
          </div>
          <span className="activity-history-count">{searchingOlder ? 'Revisando cambios antiguos…' : `Mostrando ${filteredLogs.length} de ${logs.length} cambios`}</span>
        </div>

        <div className="activity-history-list" ref={listRef}>
          {days.map(day => (
            <section className="activity-history-day" key={day.label}>
              <h2>{day.label}</h2>
              {day.logs.map(log => (
                <article className={`activity-history-row activity-${log.action.toLowerCase()}`} key={log.id}>
                  <div className="activity-history-icon" aria-hidden="true">{log.action === 'INSERT' ? <Plus size={17} /> : log.action === 'DELETE' ? <Trash2 size={16} /> : <Pencil size={16} />}</div>
                  <div className="activity-history-main">
                    <div className="activity-history-title"><strong>{actionLabel(log.action)} <span>{entityLabel(log)}</span></strong><time dateTime={log.occurredAt}>{new Date(log.occurredAt).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })}</time></div>
                    <div className="activity-history-meta"><span>Por <b>{log.actorName}</b></span><span className="activity-history-module-badge">{log.module}</span></div>
                    {(log.changedFields.length > 0 || Object.keys(log.context).length > 0 || Object.keys(log.changes).length > 0) && (
                      <details className="activity-history-details">
                        <summary>Ver qué cambió</summary>
                        <div>{log.changedFields.length > 0 && <p><b>Campos:</b> {log.changedFields.map(fieldLabel).join(', ')}</p>}
                          {Object.entries(log.changes).map(([key, values]) => <p key={`change-${key}`}><b>{fieldLabel(key)}:</b> antes {displayValue(values.before)} → ahora {displayValue(values.after)}</p>)}
                          {Object.entries(log.context).map(([key, value]) => <p key={key}><b>{fieldLabel(key)}:</b> {displayValue(value)}</p>)}
                          {log.entityId && <p><b>Código interno:</b> {log.entityId.slice(0, 8)}</p>}</div>
                      </details>
                    )}
                  </div>
                </article>
              ))}
            </section>
          ))}
          {filteredLogs.length === 0 && <div className="activity-history-empty">No hay movimientos que coincidan con la búsqueda.</div>}
        </div>

        {(pageCount > 1 || hasMore) && (
          <nav className="activity-history-pager" aria-label="Páginas del historial">
            <button type="button" onClick={() => showPage(currentPage - 1)} disabled={currentPage === 0 || loadingMore}>Anterior</button>
            <span aria-live="polite">{loadingMore ? <LoadingSkeleton label="Cargando movimientos anteriores" variant="inline" /> : `Página ${currentPage + 1} de ${pageCount}${hasMore ? '+' : ''}`}</span>
            <button type="button" onClick={() => void goForward()} disabled={loadingMore || (onLastPage && !hasMore)}>Siguiente</button>
          </nav>
        )}
        <p className="activity-history-footnote">Solo cambios desde que se activó el historial.</p>
      </section>
    </div>
  )
}

function actionLabel(action: SystemActivityLog['action']) {
  if (action === 'INSERT') return 'Creó'
  if (action === 'DELETE') return 'Eliminó'
  return 'Editó'
}

function entityLabel(log: SystemActivityLog) {
  const labels: Record<string, string> = {
    orders: 'Comanda', order_items: 'Producto de comanda', payments: 'Cobro',
    purchases: 'Compra', purchase_items: 'Producto de compra', purchase_payments: 'Pago de compra',
    expenses: 'Gasto', expense_payments: 'Pago de gasto', customers: 'Cliente', suppliers: 'Proveedor',
    stock_movements: 'Movimiento de inventario', sellable_products: 'Producto del menú',
    whatsapp_messages: 'Mensaje de WhatsApp', profiles: 'Usuario', employees: 'Empleado', cash_sessions: 'Turno de caja', cash_movements: 'Movimiento de caja',
  }
  // Un código interno como nombre no le dice nada a nadie: se omite.
  const name = log.entityLabel && !UUID_PATTERN.test(log.entityLabel) ? ` · ${log.entityLabel}` : ''
  return `${labels[log.entityTable] ?? humanize(log.entityTable)}${name}`
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function dayLabel(value: string) {
  const date = new Date(value)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === new Date().toDateString()) return 'Hoy'
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer'
  const text = date.toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1)
}

function fieldLabel(value: string) {
  const labels: Record<string, string> = {
    amount: 'Monto', total_amount: 'Total', price: 'Precio', unit_price: 'Precio unitario', quantity: 'Cantidad',
    order_number: 'N.º de comanda', status: 'Estado', fulfillment_status: 'Estado de preparación',
    provider_id: 'Código de envío', sent_at: 'Enviado el', concept: 'Concepto', method: 'Método', movement_type: 'Tipo de movimiento', order_type: 'Tipo de pedido',
    table_number: 'Mesa', product_name: 'Producto', related_item: 'Producto o ingrediente', name: 'Nombre', code: 'Código',
  }
  return labels[value] ?? humanize(value)
}

function humanize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter: string) => letter.toLocaleUpperCase('es'))
}

function displayValue(value: unknown) {
  if (value == null || value === 'null') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  const states: Record<string, string> = { sending: 'Enviando', sent: 'Enviado', queued: 'En espera', failed: 'Falló', pending: 'Pendiente', paid: 'Pagado', cancelled: 'Anulado' }
  return states[String(value)] ?? String(value)
}
