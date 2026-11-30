import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Clock3, LockKeyhole, Plus, RefreshCw, WalletCards, X } from 'lucide-react'
import { useAuth } from '../context/auth-context'
import { StyledSelect } from '../components/StyledSelect'
import Toast from '../components/Toast'
import NumberStepper from '../components/NumberStepper'
import { EmptyState } from '../components/EmptyState'
import { PageSkeleton } from '../components/PageSkeleton'
import {
  addCashMovement,
  closeCashSession,
  getActiveCashSession,
  getCashSessionHistory,
  getCashSessionTransactions,
  openCashSession,
  type CashMovement,
  type CashSessionSnapshot,
  type CashTransaction,
} from '../lib/dataService'
import './CajaOperativa.css'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'

const MOVEMENT_LABELS: Record<string, string> = {
  cash_in: 'Ingreso', cash_out: 'Salida', withdrawal: 'Retiro', expense: 'Gasto', adjustment: 'Ajuste',
}

const ORDER_TYPE_LABELS: Record<string, string> = {
  'dine-in': 'Mesa', takeaway: 'Para llevar', delivery: 'Delivery',
}
const CASH_TRANSACTION_PAGE_SIZE = 10

function money(value: number, currency: 'USD' | 'VES' = 'USD') {
  return new Intl.NumberFormat('es-VE', {
    style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(value)
}

export function CajaOperativa() {
  const { user } = useAuth()
  const [session, setSession] = useState<CashSessionSnapshot | null>(null)
  const [history, setHistory] = useState<CashSessionSnapshot[]>([])
  const [transactions, setTransactions] = useState<CashTransaction[]>([])
  const [txFilter, setTxFilter] = useState<'all' | 'in' | 'out'>('all')
  const [visibleTransactionCount, setVisibleTransactionCount] = useState(CASH_TRANSACTION_PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [initialLoading, setInitialLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [openingUsd, setOpeningUsd] = useState('0.00')
  const [openingVes, setOpeningVes] = useState('0.00')
  const [openingNotes, setOpeningNotes] = useState('')

  const [showMovement, setShowMovement] = useState(false)
  const [closingMovement, setClosingMovement] = useState(false)
  const [direction, setDirection] = useState<'in' | 'out'>('out')
  const [movementType, setMovementType] = useState<CashMovement['movementType']>('withdrawal')
  const [currency, setCurrency] = useState<'USD' | 'VES'>('USD')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementDescription, setMovementDescription] = useState('')

  const [showClose, setShowClose] = useState(false)
  const [closingClose, setClosingClose] = useState(false)
  const [countedUsd, setCountedUsd] = useState('')
  const [countedVes, setCountedVes] = useState('')
  const [closingNotes, setClosingNotes] = useState('')

  const toggleMovement = () => {
    if (showMovement) {
      if (closingMovement) return
      setClosingMovement(true)
      window.setTimeout(() => { setShowMovement(false); setClosingMovement(false) }, 180)
    } else {
      setShowMovement(true)
    }
  }

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [active, recent] = await Promise.all([getActiveCashSession(), getCashSessionHistory(10)])
      setSession(active)
      setHistory(recent)
      if (active) {
        getCashSessionTransactions(active.id).then(setTransactions).catch(() => setTransactions([]))
      } else {
        setTransactions([])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cargar la caja')
    } finally {
      if (!silent) {
        setLoading(false)
        setInitialLoading(false)
      }
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])
  useLiveDataRefresh('caja-operativa', () => refresh(true))

  const closeDifference = useMemo(() => ({
    usd: (Number(countedUsd) || 0) - (session?.expectedCashUsd ?? 0),
    ves: (Number(countedVes) || 0) - (session?.expectedCashVes ?? 0),
  }), [countedUsd, countedVes, session])

  const filteredTransactions = useMemo(
    () => transactions.filter(transaction => txFilter === 'all' || transaction.direction === txFilter),
    [transactions, txFilter],
  )
  const visibleTransactions = filteredTransactions.slice(0, visibleTransactionCount)
  const remainingTransactions = filteredTransactions.length - visibleTransactions.length
  const changeTransactionFilter = (filter: typeof txFilter) => {
    setTxFilter(filter)
    setVisibleTransactionCount(CASH_TRANSACTION_PAGE_SIZE)
  }

  const handleOpen = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user) return
    setSaving(true); setError(''); setNotice('')
    try {
      await openCashSession({
        openingCashUsd: Number(openingUsd), openingCashVes: Number(openingVes),
        notes: openingNotes || null, userId: user.id,
      })
      setNotice('Caja abierta correctamente.')
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir la caja')
    } finally { setSaving(false) }
  }

  const handleMovement = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!session || !user) return
    setSaving(true); setError(''); setNotice('')
    try {
      await addCashMovement({
        sessionId: session.id, direction, movementType, currency,
        amount: Number(movementAmount), description: movementDescription, userId: user.id,
      })
      setMovementAmount(''); setMovementDescription(''); setClosingMovement(true)
      window.setTimeout(() => { setShowMovement(false); setClosingMovement(false) }, 180)
      setNotice('Movimiento registrado.')
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo registrar el movimiento')
    } finally { setSaving(false) }
  }

  const prepareClose = () => {
    if (!session) return
    setCountedUsd(session.expectedCashUsd.toFixed(2))
    setCountedVes(session.expectedCashVes.toFixed(2))
    setShowClose(true)
  }

  const closeCloseModal = (then?: () => void) => {
    if (!showClose || closingClose) return
    setClosingClose(true)
    window.setTimeout(() => {
      setShowClose(false)
      setClosingClose(false)
      then?.()
    }, 200)
  }

  const handleClose = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!session) return
    setSaving(true); setError(''); setNotice('')
    try {
      const closed = await closeCashSession({
        sessionId: session.id, countedCashUsd: Number(countedUsd), countedCashVes: Number(countedVes),
        notes: closingNotes || null,
      })
      setNotice(`Turno #${closed.sessionNumber} cerrado. Diferencia: ${money(closed.differenceUsd ?? 0)}.`)
      closeCloseModal(); setClosingNotes('')
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la caja')
    } finally { setSaving(false) }
  }

  if (initialLoading) return <PageSkeleton screen="caja-operativa" />

  return (
    <div className="page cash-ops-page animate-fade-in">
      <header className="cash-ops-header">
        <div className="cash-ops-title-wrap">
          <h1 className="page-title"><WalletCards size={22} className="page-title-icon" /><span className="cash-ops-title-desktop">Apertura y cierre de caja</span><span className="cash-ops-title-mobile">Control de caja</span></h1>
          <p>El efectivo que debe haber en la caja.</p>
        </div>
        <span className="cash-ops-art" aria-hidden="true"><img src="/optimized/pedir-v2/platos/d82a1cdc.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
        <button className="cash-refresh" onClick={() => void refresh()} disabled={loading} aria-label="Actualizar caja" title="Actualizar caja">
          <RefreshCw size={18} className={loading ? 'is-spinning' : ''} /><span className="cash-refresh-label">Actualizar</span>
        </button>
      </header>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}
      {notice && <Toast type="success" message={notice} onClose={() => setNotice('')} />}

      {!loading && !session && (
        <section className="cash-open-panel">
          <div className="cash-open-intro">
            <div className="cash-open-icon"><LockKeyhole size={30} /></div>
            <span>La caja está cerrada</span>
            <h2>Abre el turno antes de cobrar</h2>
            <p>Cuenta el efectivo inicial de la caja.</p>
          </div>
          <form className="cash-form" onSubmit={handleOpen}>
            <label>Fondo inicial en USD<NumberStepper min={0} step={0.01} value={openingUsd} onChange={(v) => setOpeningUsd(v)} required /></label>
            <label>Fondo inicial en bolívares<NumberStepper min={0} step={0.01} value={openingVes} onChange={(v) => setOpeningVes(v)} required /></label>
            <label className="cash-field-wide">Nota de apertura<textarea value={openingNotes} onChange={event => setOpeningNotes(event.target.value.slice(0, 180))} placeholder="Opcional" rows={3} /></label>
            <button className="cash-primary cash-field-wide" disabled={saving}><Banknote size={18} /> {saving ? 'Abriendo…' : 'Abrir Caja principal'}</button>
          </form>
        </section>
      )}

      {session && (
        <>
          <section className="cash-session-banner">
            <div><span className="cash-live-dot" /> Turno activo</div>
            <strong>{session.registerName} · #{session.sessionNumber}</strong>
            <span><Clock3 size={15} /> Abierto {new Date(session.openedAt).toLocaleString('es-VE')}</span>
          </section>

          <section className="cash-currency-grid">
            <article className="cash-currency-card usd">
              <div className="cash-currency-heading"><span>Efectivo en dólares</span><strong>{money(session.expectedCashUsd)}</strong><small>Debe haber en la caja</small></div>
              <div className="cash-currency-details"><div><span>Fondo inicial</span><b>{money(session.openingCashUsd)}</b></div><div><span>Ventas en efectivo</span><b>{money(session.cashSalesUsd)}</b></div><div><span>Entradas / salidas</span><b>{money(session.movementInUsd - session.movementOutUsd)}</b></div></div>
            </article>
            <article className="cash-currency-card ves">
              <div className="cash-currency-heading"><span>Efectivo en bolívares</span><strong>{money(session.expectedCashVes, 'VES')}</strong><small>Debe haber en la caja</small></div>
              <div className="cash-currency-details"><div><span>Fondo inicial</span><b>{money(session.openingCashVes, 'VES')}</b></div><div><span>Ventas en efectivo</span><b>{money(session.cashSalesVes, 'VES')}</b></div><div><span>Entradas / salidas</span><b>{money(session.movementInVes - session.movementOutVes, 'VES')}</b></div></div>
            </article>
          </section>

          <section className="cash-content-grid">
            <article className="cash-card">
              <div className="cash-card-heading"><div><span>Actividad del turno</span><h2>Movimientos manuales</h2></div><button className="cash-secondary cash-add-movement" aria-label="Añadir movimiento manual" onClick={toggleMovement}><Plus size={16} aria-hidden="true" />Anotar movimiento</button></div>
              {(showMovement || closingMovement) && (
                <form className={`cash-inline-form ${closingMovement ? 'closing' : ''}`} onSubmit={handleMovement}>
                  <label>Dirección<StyledSelect value={direction} onChange={event => setDirection(event.target.value as 'in' | 'out')}><option value="in">Entrada</option><option value="out">Salida</option></StyledSelect></label>
                  <label>Tipo<StyledSelect value={movementType} onChange={event => setMovementType(event.target.value as CashMovement['movementType'])}><option value="cash_in">Ingreso de efectivo</option><option value="cash_out">Salida de efectivo</option><option value="withdrawal">Retiro</option><option value="expense">Gasto</option><option value="adjustment">Ajuste</option></StyledSelect></label>
                  <label>Moneda<StyledSelect value={currency} onChange={event => setCurrency(event.target.value as 'USD' | 'VES')}><option value="USD">USD</option><option value="VES">Bolívares</option></StyledSelect></label>
                  <label>Monto<NumberStepper min={0.01} step={0.01} value={movementAmount} onChange={(v) => setMovementAmount(v)} required /></label>
                  <label className="cash-field-wide">Descripción<input value={movementDescription} onChange={event => setMovementDescription(event.target.value.slice(0, 120))} minLength={3} required /></label>
                  <button className="cash-primary cash-field-wide" disabled={saving}>Registrar movimiento</button>
                </form>
              )}
              <div className="cash-movement-list">
                {session.movements.length === 0 && (
                  <div className="cash-empty-state" role="status">
                    <span className="cash-empty-state-icon" aria-hidden="true"><ArrowLeftRight size={22} /></span>
                    <div>
                      <strong>Tu turno aún no tiene movimientos</strong>
                      <p>Aquí verás entradas, salidas y ajustes.</p>
                    </div>
                  </div>
                )}
                {session.movements.map(movement => (
                  <div className="cash-movement-row" key={movement.id}>
                    <span className={`cash-direction ${movement.direction}`}>{movement.direction === 'in' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span>
                    <div><strong>{movement.description}</strong><span>{new Date(movement.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true })}</span></div>
                    <b className={movement.direction}>{movement.direction === 'in' ? '+' : '-'}{money(movement.amount, movement.currency)}</b>
                  </div>
                ))}
              </div>
            </article>

            <article className="cash-card">
              <div className="cash-card-heading"><div><span>Cobros registrados</span><h2>Efectivo recibido</h2></div><Banknote size={24} /></div>
              <div className="cash-payment-list">
                <div><span>Dólares en efectivo</span><strong>{money(session.cashSalesUsd)}</strong></div>
                <div><span>Bolívares en efectivo</span><strong>{money(session.cashSalesVes, 'VES')}</strong></div>
                <p className="cash-payment-note">Los pagos digitales van en Finanzas.</p>
              </div>
              <button className="cash-close-button" onClick={prepareClose}><LockKeyhole size={18} /> Iniciar arqueo y cierre</button>
              <p className="cash-close-help">Al terminar el turno, cuenta el dinero y ciérralo aquí.</p>
            </article>
          </section>

          <section className="cash-transactions">
            <div className="cash-card">
              <div className="cash-card-heading">
                <div>
                  <span>Línea de tiempo</span>
                  <h2>Movimientos de efectivo</h2>
                </div>
                <div className="cash-tx-filters">
                  <button className={`cash-tx-filter${txFilter === 'all' ? ' active' : ''}`} onClick={() => changeTransactionFilter('all')}>Todo</button>
                  <button className={`cash-tx-filter${txFilter === 'in' ? ' active' : ''}`} onClick={() => changeTransactionFilter('in')}>Entradas</button>
                  <button className={`cash-tx-filter${txFilter === 'out' ? ' active' : ''}`} onClick={() => changeTransactionFilter('out')}>Salidas</button>
                </div>
              </div>
              <div className="cash-tx-list">
                {filteredTransactions.length === 0 && (
                  <EmptyState
                    title={txFilter === 'all' ? 'No hay transacciones en este turno' : txFilter === 'in' ? 'No hay entradas registradas' : 'No hay salidas registradas'}
                  />
                )}
                {visibleTransactions.map(tx => (
                  <div className="cash-tx-row" key={tx.id}>
                    <span className={`cash-direction ${tx.direction}`}>
                      {tx.direction === 'in' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                    </span>
                    <div className="cash-tx-info">
                      <strong>
                        {tx.kind === 'payment'
                          ? `#${tx.orderNumber} · ${tx.customerName ?? 'Cliente'}`
                          : MOVEMENT_LABELS[tx.method] ?? tx.method}
                      </strong>
                      <span className="cash-tx-meta">
                        {tx.kind === 'payment' && (
                          <>
                            <span className="cash-tx-badge">Efectivo {tx.currency}</span>
                            {tx.orderType && <span className="cash-tx-badge muted">{ORDER_TYPE_LABELS[tx.orderType] ?? tx.orderType}</span>}
                          </>
                        )}
                        <span>{new Date(tx.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                      </span>
                      {tx.itemsSummary && <span className="cash-tx-items">{tx.itemsSummary}</span>}
                    </div>
                    <b className={tx.direction}>{tx.direction === 'in' ? '+' : '-'}{money(tx.amount, tx.currency)}</b>
                  </div>
                ))}
              </div>
              {filteredTransactions.length > CASH_TRANSACTION_PAGE_SIZE && <div className="cash-tx-pagination">
                <span>Mostrando {visibleTransactions.length} de {filteredTransactions.length}</span>
                <div>
                  {remainingTransactions > 0 && <button type="button" className="cash-tx-show-more" onClick={() => setVisibleTransactionCount(count => count + CASH_TRANSACTION_PAGE_SIZE)}>Ver {Math.min(CASH_TRANSACTION_PAGE_SIZE, remainingTransactions)} más</button>}
                  {remainingTransactions === 0 && visibleTransactionCount > CASH_TRANSACTION_PAGE_SIZE && <button type="button" className="cash-tx-show-less" onClick={() => setVisibleTransactionCount(CASH_TRANSACTION_PAGE_SIZE)}>Mostrar menos</button>}
                </div>
              </div>}
            </div>
          </section>
        </>
      )}

      {showClose && session && createPortal(
        <div className={`cash-modal-backdrop ${closingClose ? 'closing' : ''}`} onClick={() => closeCloseModal()}>
          <form className="cash-close-modal" onSubmit={handleClose} onClick={event => event.stopPropagation()}>
            <header className="cash-modal-head"><div><span className="cash-ops-eyebrow">Arqueo del turno #{session.sessionNumber}</span>
            <h2>Cuenta el efectivo físico</h2>
            <p>Abajo ves si falta o sobra.</p></div><button type="button" className="cash-modal-close" aria-label="Cerrar ventana" onClick={() => closeCloseModal()}><X size={20} /></button></header>
            <div className="cash-close-grid">
              <label>Contado USD<NumberStepper min={0} step={0.01} value={countedUsd} onChange={(v) => setCountedUsd(v)} required /><small>Esperado: {money(session.expectedCashUsd)}</small></label>
              <label>Contado Bs.<NumberStepper min={0} step={0.01} value={countedVes} onChange={(v) => setCountedVes(v)} required /><small>Esperado: {money(session.expectedCashVes, 'VES')}</small></label>
            </div>
            <div className="cash-difference-grid"><div className={closeDifference.usd === 0 ? 'ok' : closeDifference.usd < 0 ? 'negative' : 'positive'}><span>Diferencia USD</span><strong>{money(closeDifference.usd)}</strong><em>{closeDifference.usd === 0 ? 'Cuadra' : closeDifference.usd < 0 ? 'Falta dinero' : 'Sobra dinero'}</em></div><div className={closeDifference.ves === 0 ? 'ok' : closeDifference.ves < 0 ? 'negative' : 'positive'}><span>Diferencia Bs.</span><strong>{money(closeDifference.ves, 'VES')}</strong><em>{closeDifference.ves === 0 ? 'Cuadra' : closeDifference.ves < 0 ? 'Falta dinero' : 'Sobra dinero'}</em></div></div>
            <label>Nota del cierre<textarea rows={3} value={closingNotes} onChange={event => setClosingNotes(event.target.value.slice(0, 180))} placeholder="Explica cualquier diferencia" /></label>
            <div className="cash-modal-actions"><button type="button" className="cash-secondary" onClick={() => closeCloseModal()}>Cancelar</button><button className="cash-primary" disabled={saving}>{saving ? 'Cerrando…' : 'Confirmar cierre'}</button></div>
          </form>
        </div>,
        document.body
      )}

      <section className="cash-history">
        <div><span className="cash-ops-eyebrow">Historial operativo</span><h2 className="cash-history-title">Turnos cerrados recientemente</h2></div>
        <div className="cash-history-list">
          {history.length === 0 && <p className="cash-empty">No hay turnos cerrados todavía.</p>}
          {history.map(item => {
            const differenceUsd = item.differenceUsd ?? 0
            const differenceVes = item.differenceVes ?? 0
            const differenceState = differenceUsd < 0 || differenceVes < 0
              ? 'shortage'
              : differenceUsd > 0 || differenceVes > 0 ? 'surplus' : 'balanced'
            const differenceLabel = differenceState === 'shortage' ? 'Faltante' : differenceState === 'surplus' ? 'Sobrante' : 'Cuadrado'
            return <article className="cash-history-row" key={item.id}>
              <div className="cash-history-session">
                <span className="cash-history-session-icon"><Clock3 size={16} /></span>
                <div><strong>Turno #{item.sessionNumber}</strong><time dateTime={item.closedAt ?? undefined}>{item.closedAt ? new Date(item.closedAt).toLocaleString('es-VE') : 'Fecha no disponible'}</time></div>
              </div>
              <div className="cash-history-metric">
                <span>Esperado</span>
                <div className="cash-history-amounts"><b className={(item.expectedCashUsd ?? 0) === 0 ? 'is-zero' : ''}>{money(item.expectedCashUsd)}</b><b className={(item.expectedCashVes ?? 0) === 0 ? 'is-zero' : ''}>{money(item.expectedCashVes, 'VES')}</b></div>
              </div>
              <div className="cash-history-metric">
                <span>Contado</span>
                <div className="cash-history-amounts"><b className={(item.countedCashUsd ?? 0) === 0 ? 'is-zero' : ''}>{money(item.countedCashUsd ?? 0)}</b><b className={(item.countedCashVes ?? 0) === 0 ? 'is-zero' : ''}>{money(item.countedCashVes ?? 0, 'VES')}</b></div>
              </div>
              <div className={`cash-history-metric cash-history-difference ${differenceState}`}>
                <div className="cash-history-difference-heading"><span>Diferencia</span><em>{differenceLabel}</em></div>
                <div className="cash-history-amounts"><b className={differenceUsd === 0 ? 'is-zero' : ''}>{money(differenceUsd)}</b><b className={differenceVes === 0 ? 'is-zero' : ''}>{money(differenceVes, 'VES')}</b></div>
              </div>
            </article>
          })}
        </div>
      </section>
    </div>
  )
}
