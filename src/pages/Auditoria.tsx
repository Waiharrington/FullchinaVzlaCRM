import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, AlertTriangle, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { getSystemActivityLogs, type SystemActivityLog } from '../lib/dataService'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { PageSkeleton } from '../components/PageSkeleton'
import { LoadingSkeleton } from '../components/LoadingSkeleton'
import { StyledSelect } from '../components/StyledSelect'
import { DateField } from '../components/DateField'
import { describeLog, displayValue, fieldLabel, groupActivity } from '../lib/activityHistory'
import Toast from '../components/Toast'
import './Auditoria.css'

const PAGE_SIZE = 200
const ROWS_PER_PAGE = 10

const PERIODS = [
  { value: 'all', label: 'Siempre' },
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'week', label: '7 días' },
  { value: 'custom', label: 'Rango' },
] as const

type Period = (typeof PERIODS)[number]['value']

/** Límites del período, desde la medianoche del teléfono o la computadora. */
function periodRange(period: Period, fromDay: string, toDay: string) {
  const midnight = (daysAgo: number) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - daysAgo)
    return date.toISOString()
  }
  if (period === 'today') return { from: midnight(0) }
  if (period === 'yesterday') return { from: midnight(1), to: midnight(0) }
  if (period === 'week') return { from: midnight(6) }
  if (period !== 'custom') return {}
  const end = toDay ? new Date(`${toDay}T00:00:00`) : null
  end?.setDate(end.getDate() + 1)
  return { from: fromDay ? new Date(`${fromDay}T00:00:00`).toISOString() : undefined, to: end?.toISOString() }
}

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
  const [personFilter, setPersonFilter] = useState('')
  const [onlyImportant, setOnlyImportant] = useState(false)
  const [period, setPeriod] = useState<Period>('all')
  const [fromDay, setFromDay] = useState('')
  const [toDay, setToDay] = useState('')
  const [reloading, setReloading] = useState(false)
  const [page, setPage] = useState(0)
  const navigate = useNavigate()
  const range = useMemo(() => periodRange(period, fromDay, toDay), [period, fromDay, toDay])
  /* Una respuesta de un período anterior no debe mezclarse con el actual. */
  const rangeRef = useRef(range)
  rangeRef.current = range
  const listRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      setError('')
      setMigrationNeeded(false)
      const recent = await getSystemActivityLogs(0, PAGE_SIZE, range)
      if (rangeRef.current !== range) return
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
      if (rangeRef.current === range) setReloading(false)
    }
  }, [range])

  const loadMore = async (size = PAGE_SIZE) => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const nextPage = await getSystemActivityLogs(logs.length, size, range)
      if (rangeRef.current !== range) return
      setLogs(previous => [...previous, ...nextPage.filter(item => !previous.some(old => old.id === item.id))])
      setHasMore(nextPage.length === size)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el historial anterior')
    } finally {
      setLoadingMore(false)
    }
  }

  /* Solo la primera carga ocupa toda la pantalla; al cambiar de fecha los filtros siguen a la vista. */
  const firstLoad = useRef(true)
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false
      void load()
      return
    }
    setReloading(true)
    setLogs([])
    setHasMore(false)
    void load(true)
  }, [load])
  useLiveDataRefresh('auditoria', () => load(true))

  /* Al buscar o filtrar se traen los cambios antiguos hasta revisar todo el período. */
  const filtering = Boolean(search.trim() || moduleFilter || actionFilter || personFilter || onlyImportant)
  const searchingOlder = (filtering || period !== 'all') && hasMore && !error
  useEffect(() => {
    if (searchingOlder && !loading && !loadingMore) void loadMore(500)
    // loadMore cambia en cada render; bastan estas señales para encadenar las cargas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchingOlder, loading, loadingMore, logs.length])

  const operations = useMemo(() => groupActivity(logs), [logs])
  const modules = useMemo(() => [...new Set(operations.map(item => item.module))].sort((a, b) => a.localeCompare(b, 'es')), [operations])
  const people = useMemo(() => [...new Set(operations.map(item => item.actorName))].sort((a, b) => a.localeCompare(b, 'es')), [operations])
  const filtered = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es')
    return operations.filter(operation => {
      if (onlyImportant && !operation.important) return false
      if (moduleFilter && operation.module !== moduleFilter) return false
      if (personFilter && operation.actorName !== personFilter) return false
      if (actionFilter && operation.action !== actionFilter) return false
      if (!normalizedSearch) return true
      const searchable = [operation.actorName, operation.module, operation.title, operation.summary,
        ...operation.logs.flatMap(log => [describeLog(log), log.entityLabel, ...Object.values(log.context)])]
        .join(' ').toLocaleLowerCase('es')
      return searchable.includes(normalizedSearch)
    })
  }, [operations, onlyImportant, moduleFilter, personFilter, actionFilter, search])

  const pageCount = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageItems = useMemo(() => filtered.slice(currentPage * ROWS_PER_PAGE, (currentPage + 1) * ROWS_PER_PAGE), [filtered, currentPage])
  const onLastPage = currentPage >= pageCount - 1

  const showPage = (next: number) => {
    setPage(next)
    listRef.current?.scrollIntoView?.({ block: 'start' })
  }
  /* En la última página cargada, "Siguiente" primero trae los cambios más antiguos. */
  const goForward = async () => {
    if (!onLastPage) return showPage(currentPage + 1)
    const pageIsFull = pageItems.length === ROWS_PER_PAGE
    if (await loadMore()) showPage(pageIsFull ? currentPage + 1 : currentPage)
  }
  const apply = <T,>(setter: (value: T) => void, value: T) => { setter(value); setPage(0) }

  const days = useMemo(() => {
    const groups: { label: string; items: typeof pageItems }[] = []
    for (const item of pageItems) {
      const label = dayLabel(item.occurredAt)
      const last = groups[groups.length - 1]
      if (last?.label === label) last.items.push(item)
      else groups.push({ label, items: [item] })
    }
    return groups
  }, [pageItems])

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
          <label className="activity-history-search"><Search size={16} /><input value={search} onChange={event => apply(setSearch, event.target.value)} placeholder="Buscar persona, acción o registro" /></label>
          <div className="activity-history-actions activity-history-view" role="group" aria-label="Qué cambios ver">
            <button type="button" aria-pressed={!onlyImportant} onClick={() => apply(setOnlyImportant, false)}>Todo</button>
            <button type="button" aria-pressed={onlyImportant} onClick={() => apply(setOnlyImportant, true)}>Importantes</button>
          </div>
          <div className="activity-history-actions activity-history-periods" role="group" aria-label="Filtrar por fecha">
            {PERIODS.map(option => <button type="button" key={option.value} aria-pressed={period === option.value} onClick={() => apply(setPeriod, option.value)}>{option.label}</button>)}
          </div>
          {period === 'custom' && (
            <div className="activity-history-range">
              <label><span>Desde</span><DateField value={fromDay} onChange={value => apply(setFromDay, value)} /></label>
              <label><span>Hasta</span><DateField value={toDay} onChange={value => apply(setToDay, value)} /></label>
            </div>
          )}
          <div className="activity-history-selects">
            <div className="activity-history-module"><span>Persona</span><StyledSelect className="activity-history-module-select" value={personFilter} onChange={event => apply(setPersonFilter, event.target.value)} aria-label="Filtrar historial por persona"><option value="">Todas</option>{people.map(person => <option key={person} value={person}>{person}</option>)}</StyledSelect></div>
            <div className="activity-history-module"><span>Módulo</span><StyledSelect className="activity-history-module-select" value={moduleFilter} onChange={event => apply(setModuleFilter, event.target.value)} aria-label="Filtrar historial por módulo"><option value="">Todos</option>{modules.map(module => <option key={module} value={module}>{module}</option>)}</StyledSelect></div>
            <div className="activity-history-module"><span>Tipo</span><StyledSelect className="activity-history-module-select" value={actionFilter} onChange={event => apply(setActionFilter, event.target.value)} aria-label="Filtrar historial por tipo de cambio"><option value="">Todos</option><option value="INSERT">Creados</option><option value="UPDATE">Editados</option><option value="DELETE">Eliminados</option></StyledSelect></div>
          </div>
          <span className="activity-history-count" aria-live="polite">{reloading ? 'Cargando cambios…' : searchingOlder ? 'Revisando cambios antiguos…' : `Mostrando ${filtered.length} de ${operations.length} operaciones`}</span>
        </div>

        <div className="activity-history-list" ref={listRef}>
          {days.map(day => (
            <section className="activity-history-day" key={day.label}>
              <h2>{day.label}</h2>
              {day.items.map(item => (
                <article className={`activity-history-row activity-${item.action.toLowerCase()}${item.important ? ' activity-important' : ''}`} key={item.id}>
                  <div className="activity-history-icon" aria-hidden="true">{item.action === 'INSERT' ? <Plus size={17} /> : item.action === 'DELETE' ? <Trash2 size={16} /> : <Pencil size={16} />}</div>
                  <div className="activity-history-main">
                    <div className="activity-history-title"><strong>{item.title.split(' · ')[0]}{item.title.includes(' · ') && <> <span>{item.title.split(' · ').slice(1).join(' · ')}</span></>}</strong><time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })}</time></div>
                    {item.summary && <p className="activity-history-summary">{item.summary}</p>}
                    <div className="activity-history-meta"><span>Por <b>{item.actorName}</b></span><span className="activity-history-module-badge">{item.module}</span>{item.important && <span className="activity-history-flag">Importante</span>}</div>
                    <div className="activity-history-buttons">
                      <details className="activity-history-details">
                        <summary>{item.logs.length > 1 ? `Detalle (${item.logs.length})` : 'Detalle'}</summary>
                        <div>{item.logs.map(log => (
                          <div className="activity-history-line" key={log.id}>
                            <p>{describeLog(log)}</p>
                            {Object.entries(log.changes).map(([key, values]) => <p key={key}><b>{fieldLabel(key)}:</b> antes {displayValue(values.before)} → ahora {displayValue(values.after)}</p>)}
                          </div>
                        ))}</div>
                      </details>
                      {item.link && <button type="button" className="activity-history-open" onClick={() => navigate(item.link!.to, { state: item.link!.state ?? null })}>{item.link.label}</button>}
                    </div>
                  </div>
                </article>
              ))}
            </section>
          ))}
          {filtered.length === 0 && !reloading && !searchingOlder && <div className="activity-history-empty">No hay movimientos que coincidan con la búsqueda.</div>}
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

function dayLabel(value: string) {
  const date = new Date(value)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === new Date().toDateString()) return 'Hoy'
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer'
  const text = date.toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1)
}
