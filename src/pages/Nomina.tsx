import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  getAllEmployees, getPayrollPeriods, getPayrollEntries,
  getAdvances, createAdvance, getProductionBonusRecords,
  getPayrollPayments, createPayrollPayment, getPayrollAdjustments, createPayrollAdjustment, getFinancialAccounts, getDeliveryAssignments,
  type Employee, type PayrollPeriod, type PayrollEntry, type Advance, type ProductionBonusRecord, type PayrollPayment, type PayrollAdjustment, type FinancialAccount, type DeliveryAssignment,
} from '../lib/dataService'
import { formatUsd, formatVes, dateKeyInTimeZone } from '../lib/money'
import { calculateMobilePaymentFee } from '../lib/paymentFees'
import { useRates } from '../context/rates-context'
import { PageSkeleton } from '../components/PageSkeleton'
import { DateField } from '../components/DateField'
import { StyledSelect } from '../components/StyledSelect'
import NumberStepper from '../components/NumberStepper'
import {
  Loader2, Users, Banknote, Gift, Hourglass,
  HelpCircle, X, Bike, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
} from 'lucide-react'
import Toast from '../components/Toast'
import './Nomina.css'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'

const initials = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const DETAIL_MONTHS = Array.from({ length: 12 }, (_, index) => {
  const label = new Intl.DateTimeFormat('es-VE', { month: 'long' }).format(new Date(2020, index, 1))
  return { value: String(index + 1).padStart(2, '0'), label: label.charAt(0).toLocaleUpperCase('es-VE') + label.slice(1) }
})

function DetailMonthPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [year, month] = value.split('-')
  const [viewYear, setViewYear] = useState(Number(year))
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const selectedMonth = DETAIL_MONTHS.find((item) => item.value === month) ?? DETAIL_MONTHS[0]

  useEffect(() => {
    if (!open) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className="nom-detail-month-picker" ref={rootRef}>
      <button
        type="button"
        className="nom-detail-month-trigger"
        aria-label={`Mes seleccionado: ${selectedMonth.label} ${year}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => { setViewYear(Number(year)); setOpen((current) => !current) }}
      >
        <CalendarDays size={15} aria-hidden="true" />
        <span>{selectedMonth.label} {year}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="nom-detail-month-popover" role="dialog" aria-label="Seleccionar mes de movimientos">
          <div className="nom-detail-month-year">
            <button type="button" aria-label="Año anterior" disabled={viewYear <= 2000} onClick={() => setViewYear((current) => current - 1)}><ChevronLeft size={17} /></button>
            <strong>{viewYear}</strong>
            <button type="button" aria-label="Año siguiente" disabled={viewYear >= new Date().getFullYear() + 1} onClick={() => setViewYear((current) => current + 1)}><ChevronRight size={17} /></button>
          </div>
          <div className="nom-detail-month-grid">
            {DETAIL_MONTHS.map((item) => (
              <button
                type="button"
                key={item.value}
                className={item.value === month && String(viewYear) === year ? 'is-selected' : ''}
                aria-pressed={item.value === month && String(viewYear) === year}
                onClick={() => { onChange(`${viewYear}-${item.value}`); setOpen(false) }}
              >
                {item.label.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function Nomina() {
  const { bcvRate } = useRates()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [periods, setPeriods] = useState<PayrollPeriod[]>([])
  const [entriesByPeriod, setEntriesByPeriod] = useState<Record<string, PayrollEntry[]>>({})
  const [advances, setAdvances] = useState<Advance[]>([])
  const [bonuses, setBonuses] = useState<ProductionBonusRecord[]>([])
  const [payments, setPayments] = useState<PayrollPayment[]>([])
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([])
  const [accounts, setAccounts] = useState<FinancialAccount[]>([])
  const [deliveryAssignments, setDeliveryAssignments] = useState<DeliveryAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPayrollHelp, setShowPayrollHelp] = useState(false)

  // Modales
  const [showAdvance, setShowAdvance] = useState(false)
  const [closingAdvance, setClosingAdvance] = useState(false)
  const [advEmp, setAdvEmp] = useState(''); const [advAmt, setAdvAmt] = useState(''); const [advAccount, setAdvAccount] = useState(''); const [advRate, setAdvRate] = useState(''); const [advDate, setAdvDate] = useState(dateKeyInTimeZone()); const [advNotes, setAdvNotes] = useState('')
  const [showPayment, setShowPayment] = useState(false)
  const [closingPayment, setClosingPayment] = useState(false)
  const [payEmp, setPayEmp] = useState(''); const [payAmt, setPayAmt] = useState(''); const [payAccount, setPayAccount] = useState(''); const [payRef, setPayRef] = useState(''); const [payNotes, setPayNotes] = useState('')
  const [payRate, setPayRate] = useState('')
  const [payMobile, setPayMobile] = useState(false)
  const [payFeeEdited, setPayFeeEdited] = useState(false)
  const [payFeeAmount, setPayFeeAmount] = useState('')
  const [detailEmp, setDetailEmp] = useState<Employee | null>(null)
  const [closingDetail, setClosingDetail] = useState(false)
  const [detailMonth, setDetailMonth] = useState(dateKeyInTimeZone().slice(0, 7))
  const [adjustmentModal, setAdjustmentModal] = useState<{ employee: Employee; type: 'salary' | 'bonus' | 'discount'; amount: string; description: string; date: string } | null>(null)

  const closeAdvance = (then?: () => void) => {
    if (closingAdvance) return
    setClosingAdvance(true)
    window.setTimeout(() => { setShowAdvance(false); setClosingAdvance(false); then?.() }, 200)
  }
  const closePayment = (then?: () => void) => {
    if (closingPayment) return
    setClosingPayment(true)
    window.setTimeout(() => { setShowPayment(false); setClosingPayment(false); then?.() }, 200)
  }
  const closeDetail = () => {
    if (closingDetail) return
    setClosingDetail(true)
    window.setTimeout(() => { setDetailEmp(null); setClosingDetail(false) }, 180)
  }

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      setError('')
      const [emp, per, adv, bon, pays, adj, financialAccounts, deliveries] = await Promise.all([getAllEmployees(), getPayrollPeriods(), getAdvances(), getProductionBonusRecords(), getPayrollPayments(true), getPayrollAdjustments(), typeof getFinancialAccounts === 'function' ? getFinancialAccounts() : Promise.resolve([]), typeof getDeliveryAssignments === 'function' ? getDeliveryAssignments() : Promise.resolve([])])
      setEmployees(emp); setPeriods(per); setAdvances(adv); setBonuses(bon); setPayments(pays); setAdjustments(adj); setAccounts(financialAccounts); setDeliveryAssignments(deliveries)
      const byPeriod: Record<string, PayrollEntry[]> = {}
      await Promise.all(per.map(async (p) => { byPeriod[p.id] = await getPayrollEntries(p.id) }))
      setEntriesByPeriod(byPeriod)
    } catch (e) { setError(e instanceof Error ? e.message : 'Error cargando nómina') }
    finally { if (!silent) setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useLiveDataRefresh('nomina', () => load(true))

  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(''), 3000) }

  const activeEmployees = useMemo(() => employees.filter((e) => e.isActive), [employees])
  const paidByEmployee = useMemo(() => payments.reduce((m, p) => m.set(p.employeeId, (m.get(p.employeeId) ?? 0) + (p.currency === 'Bs' && p.exchangeRate ? p.amount / p.exchangeRate : p.amount)), new Map<string, number>()), [payments])
  const payrollBalanceByEmployee = useMemo(() => {
    const earned = new Map<string, number>()
    Object.values(entriesByPeriod).flat().forEach((entry) => earned.set(entry.employeeId, (earned.get(entry.employeeId) ?? 0) + entry.netPay))
    adjustments.forEach((item) => earned.set(item.employeeId, (earned.get(item.employeeId) ?? 0) + (item.direction === 'add' ? item.amount : -item.amount)))
    deliveryAssignments.filter((item) => item.status !== 'cancelled').forEach((item) => earned.set(item.employeeId, (earned.get(item.employeeId) ?? 0) + item.employeeAmount))
    advances.filter((item) => !item.isDeducted).forEach((item) => earned.set(item.employeeId, (earned.get(item.employeeId) ?? 0) - item.amount))
    payments.forEach((item) => earned.set(item.employeeId, (earned.get(item.employeeId) ?? 0) - (item.currency === 'Bs' && item.exchangeRate ? item.amount / item.exchangeRate : item.amount)))
    return earned
  }, [entriesByPeriod, adjustments, deliveryAssignments, advances, payments])
  const bsReference = (usd: number) => bcvRate && bcvRate > 0 ? formatVes(usd * bcvRate) : 'Bs. —'
  const activeAccounts = accounts.filter((account) => account.isActive && (account.currency === 'USD' || account.currency === 'VES'))

  const latestMovementMonth = (employeeId: string) => {
    const dates = [
      ...Object.values(entriesByPeriod).flat().filter((entry) => entry.employeeId === employeeId).map((entry) => periods.find((period) => period.id === entry.payrollPeriodId)?.endDate ?? ''),
      ...adjustments.filter((item) => item.employeeId === employeeId).map((item) => item.adjustmentDate),
      ...payments.filter((item) => item.employeeId === employeeId).map((item) => item.paymentDate),
      ...advances.filter((item) => item.employeeId === employeeId).map((item) => item.advanceDate),
      ...deliveryAssignments.filter((item) => item.employeeId === employeeId && item.status !== 'cancelled').map((item) => item.assignedAt.slice(0, 10)),
      ...bonuses.filter((item) => item.employeeId === employeeId).map((item) => item.bonusDate),
    ].filter(Boolean).sort((a, b) => b.localeCompare(a))
    return dates[0]?.slice(0, 7) ?? dateKeyInTimeZone().slice(0, 7)
  }
  const selectedAdvanceAccount = activeAccounts.find((account) => account.id === advAccount)
  const selectedPayAccount = accounts.find((account) => account.id === payAccount)
  const pendingPayUsd = Math.max(0, payrollBalanceByEmployee.get(payEmp) ?? 0)
  const effectivePayRate = parseFloat(payRate.replace(',', '.')) || bcvRate || 0
  const payAmountNumber = parseFloat(payAmt.replace(',', '.')) || 0
  const suggestedPayFee = calculateMobilePaymentFee(payAmountNumber)
  const payAmountReference = selectedPayAccount?.currency === 'VES'
    ? effectivePayRate > 0 ? formatUsd(payAmountNumber / effectivePayRate) : null
    : bcvRate && bcvRate > 0 ? formatVes(payAmountNumber * bcvRate) : null
  const fillPayrollRemainder = () => {
    if (!selectedPayAccount) return
    const rate = selectedPayAccount.currency === 'VES' ? effectivePayRate : 1
    if (selectedPayAccount.currency === 'VES' && rate <= 0) return
    setPayAmt((selectedPayAccount.currency === 'VES' ? pendingPayUsd * rate : pendingPayUsd).toFixed(2))
  }

  const submitAdvance = async (e: React.FormEvent) => {
    e.preventDefault(); if (!advEmp || !advAmt) return
    const account = accounts.find((item) => item.id === advAccount)
    if (!account) { setError('Selecciona la cuenta desde la que saldrá el adelanto'); return }
    const rate = account.currency === 'VES' ? (parseFloat(advRate) || bcvRate || 0) : 1
    if (account.currency === 'VES' && rate <= 0) { setError('Indica la tasa BCV para registrar el adelanto en bolívares'); return }
    try { await createAdvance({ employeeId: advEmp, amount: parseFloat(advAmt) || 0, accountId: account.id, exchangeRate: rate, advanceDate: advDate, notes: advNotes.trim() || undefined }); closeAdvance(() => { setAdvEmp(''); setAdvAmt(''); setAdvAccount(''); setAdvRate(''); setAdvNotes('') }); await load(); flash('Adelanto registrado y descontado de Finanzas') }
    catch (e) { setError(e instanceof Error ? e.message : 'Error registrando adelanto') }
  }
  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault(); if (!payEmp || !payAmt) return
    const account = accounts.find((item) => item.id === payAccount)
    if (!account) { setError('Selecciona la cuenta desde la que saldrá el pago'); return }
    const rate = account.currency === 'VES' ? (parseFloat(payRate.replace(',', '.')) || bcvRate || 0) : 1
    const amount = parseFloat(payAmt.replace(',', '.')) || 0
    if (account.currency === 'VES' && rate <= 0) { setError('Indica la tasa BCV para registrar el pago en bolívares'); return }
    const feeAmount = payMobile && account.currency === 'VES' && account.accountType !== 'cash' ? (payFeeEdited ? parseFloat(payFeeAmount.replace(',', '.')) || 0 : suggestedPayFee) : 0
    if (amount + feeAmount > account.currentBalance + 0.01) { setError(`La cuenta seleccionada solo tiene ${account.currency === 'VES' ? formatVes(account.currentBalance) : formatUsd(account.currentBalance)} disponible (incluyendo comisión)`); return }
    const usdAmount = account.currency === 'VES' ? amount / rate : amount
    const balance = payrollBalanceByEmployee.get(payEmp) ?? 0
    if (usdAmount <= 0 || usdAmount > balance + 0.01) { setError(`El pago no puede superar el saldo pendiente de ${formatUsd(Math.max(0, balance))}`); return }
    try { await createPayrollPayment({ employeeId: payEmp, amount, currency: account.currency === 'VES' ? 'Bs' : 'USD', exchangeRate: rate, paymentAccount: account.name, accountId: account.id, reference: payRef.trim() || null, notes: payNotes.trim() || null, paymentMethod: payMobile ? 'pago_movil' : 'transferencia', bankFeeAmount: feeAmount }); closePayment(() => { setPayEmp(''); setPayAmt(''); setPayAccount(''); setPayRate(''); setPayRef(''); setPayNotes(''); setPayMobile(false); setPayFeeEdited(false); setPayFeeAmount('') }); await load(); flash('Abono registrado') }
    catch (e) { setError(e instanceof Error ? e.message : 'Error registrando pago') }
  }

  const submitAdjustment = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!adjustmentModal) return
    const amount = Number(adjustmentModal.amount.replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0) { setError('El monto debe ser mayor que cero'); return }
    setSaving(true); setError('')
    try {
      await createPayrollAdjustment({ employeeId: adjustmentModal.employee.id, type: adjustmentModal.type, amount, date: adjustmentModal.date, description: adjustmentModal.description })
      setAdjustmentModal(null); await load()
      flash(adjustmentModal.type === 'salary' ? 'Salario añadido al saldo' : adjustmentModal.type === 'bonus' ? 'Bono añadido al saldo' : 'Descuento registrado')
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el movimiento') }
    finally { setSaving(false) }
  }

  if (loading) return <PageSkeleton screen="nomina" />

  return (
    <div className="page nom-page animate-fade-in">
      <header className="page-header">
        <div className="nom-header-copy">
          <div className="nom-title-row">
            <h1 className="page-title"><Banknote size={22} className="page-title-icon" /> Nómina y Personal</h1>
          </div>
          <p className="page-subtitle nom-subtitle-desktop">Pagos y saldos del equipo.</p>
          <p className="page-subtitle nom-subtitle-mobile">Pagos y saldos del equipo.</p>
        </div>
        <span className="nom-art" aria-hidden="true"><img src="/optimized/pedir-v2/platos/6472a0b8.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
        <div className="nom-help-wrap">
          <button
            type="button"
            className="nom-ghost nom-help-trigger"
            aria-expanded={showPayrollHelp}
            aria-controls="nom-payroll-help"
            onClick={() => setShowPayrollHelp((open) => !open)}
          >
            <HelpCircle size={15} aria-hidden="true" />
            <span className="nom-help-label-desktop">¿Cómo funciona?</span>
            <span className="nom-help-label-mobile">¿Cómo?</span>
          </button>
          {showPayrollHelp && (
            <div className="nom-help-popover" id="nom-payroll-help" role="region" aria-label="Cómo funciona Nómina">
              <div className="nom-help-popover-head">
                <span className="nom-help-popover-icon"><Banknote size={16} aria-hidden="true" /></span>
                <strong>Así funciona Nómina</strong>
                <button type="button" className="nom-help-close" aria-label="Cerrar ayuda" onClick={() => setShowPayrollHelp(false)}><X size={16} /></button>
              </div>
              <p>Saldo y movimientos de cada persona.</p>
              <ol>
                <li><span>1</span><span><b>Registra</b> salarios, bonos, descuentos o adelantos.</span></li>
                <li><span>2</span><span><b>Anota pagos</b> completos o parciales para actualizar el saldo.</span></li>
                <li><span>3</span><span><b>Revisa el detalle</b> de movimientos organizado por mes.</span></li>
              </ol>
            </div>
          )}
        </div>
      </header>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}
      {notice && <Toast type="success" message={notice} onClose={() => setNotice('')} />}

      <div className="nom-card">
        <div className="nom-card-head"><div><h2>Cuenta corriente del personal</h2><p className="nom-card-subtitle-desktop">Saldos y pagos por empleado.</p><p className="nom-card-subtitle-mobile">Saldos y pagos por empleado.</p></div></div>
        <div className="nom-employee-grid">
          {activeEmployees.map((emp) => {
            const isDelivery = emp.position?.toLowerCase() === 'delivery' || employees.find((item) => item.id === emp.id)?.position?.toLowerCase() === 'delivery'
            const balance = payrollBalanceByEmployee.get(emp.id) ?? 0
            const employeePayments = payments.filter((payment) => payment.employeeId === emp.id)
            const directPayments = employeePayments.length
            const paid = paidByEmployee.get(emp.id) ?? 0
            const pendingEmployeeAdvances = advances.filter((advance) => advance.employeeId === emp.id && !advance.isDeducted).reduce((sum, advance) => sum + advance.amount, 0)
            const earned = balance + paid + pendingEmployeeAdvances
            const deductions = paid + pendingEmployeeAdvances
            const paymentBreakdown = new Map<string, number>()
            employeePayments.forEach((payment) => {
              const accountName = payment.paymentAccount || 'Cuenta no indicada'
              const amountUsd = payment.currency === 'Bs' && payment.exchangeRate ? payment.amount / payment.exchangeRate : payment.amount
              paymentBreakdown.set(accountName, (paymentBreakdown.get(accountName) ?? 0) + amountUsd)
            })
            const adjustmentCount = adjustments.filter((item) => item.employeeId === emp.id).length
            const cardAdjust = (type: 'salary' | 'bonus' | 'discount') => setAdjustmentModal({ employee: emp, type, amount: type === 'salary' ? String(emp.weeklySalary || '') : '', description: '', date: dateKeyInTimeZone() })
            return <article className={`nom-employee-card${isDelivery ? ' nom-employee-card--delivery' : ''}`} key={emp.id}>
              <div className="nom-employee-card-head">
                <div className="nom-employee-identity">
                  <span className="nom-employee-avatar" aria-hidden="true">{emp.photoUrl ? <img src={emp.photoUrl} alt="" /> : initials(emp.fullName)}</span>
                  <div className="nom-employee-name-wrap"><strong title={emp.fullName}>{emp.fullName}</strong><span>{emp.position || (isDelivery ? 'Delivery' : 'Empleado')}</span></div>
                </div>
                <span className={`nom-employee-due${balance <= 0.005 ? ' nom-employee-due--paid' : ''}`}>{balance > 0.005 ? 'Saldo pendiente' : '✓ Al día'}</span>
              </div>

              <div className={`nom-employee-balance${balance < -0.005 ? ' nom-employee-balance--negative' : ''}`}>
                <div className="nom-employee-balance-head">
                  <div><span className="nom-employee-eyebrow">{balance < -0.005 ? 'Saldo pendiente' : 'Por pagar'}</span>
                    <strong>{bcvRate && bcvRate > 0 ? formatVes(Math.abs(balance) * bcvRate) : formatUsd(Math.abs(balance))}</strong></div>
                  <span className="nom-employee-usd">{balance < -0.005 ? '−' : '≈ '}{formatUsd(Math.abs(balance))} USD</span>
                </div>
                <div className="nom-employee-totals">
                  <div><span className="nom-employee-total-label"><span className="nom-trend nom-trend--up">↗</span> Generado</span><strong>{bcvRate && bcvRate > 0 ? formatVes(earned * bcvRate) : formatUsd(earned)}</strong></div>
                  <div><span className="nom-employee-total-label"><span className="nom-trend nom-trend--down">↘</span> Pagado</span><strong className="nom-employee-deduction">−{bcvRate && bcvRate > 0 ? formatVes(deductions * bcvRate) : formatUsd(deductions)}</strong></div>
                </div>
              </div>

              <div className="nom-employee-meta">{directPayments} pagos registrados <span>·</span> {adjustmentCount} ajustes</div>

              {paymentBreakdown.size > 0 && <div className="nom-employee-payment-methods">
                <span className="nom-employee-eyebrow">Desglose de pago</span>
                <div>{[...paymentBreakdown.entries()].sort((a, b) => b[1] - a[1]).map(([accountName, amount]) => <span className="nom-employee-payment-chip" key={accountName}><span>{accountName}</span><strong>{formatUsd(amount)}</strong></span>)}</div>
              </div>}

              <div className="nom-employee-actions">
                <button type="button" className="nom-employee-action" onClick={() => cardAdjust('salary')}>+ Salario</button>
                <button type="button" className="nom-employee-action" onClick={() => cardAdjust('bonus')}>+ Bono</button>
                <button type="button" className="nom-employee-action nom-employee-action--discount" onClick={() => cardAdjust('discount')}>− Descuento</button>
                <button type="button" className="nom-employee-action" onClick={() => { setAdvEmp(emp.id); setAdvAmt(''); setAdvAccount(''); setAdvRate(''); setAdvDate(dateKeyInTimeZone()); setShowAdvance(true) }}>Adelanto</button>
                <button type="button" className="nom-employee-action nom-employee-action--detail" onClick={() => { setDetailMonth(latestMovementMonth(emp.id)); setDetailEmp(emp) }}>Detalle <span aria-hidden="true">→</span></button>
                {balance > 0.005 && <button type="button" className="nom-employee-pay" onClick={() => { setPayEmp(emp.id); setPayAmt(''); setPayAccount(''); setPayRate(String(bcvRate || '')); setPayRef(''); setPayNotes(''); setPayMobile(false); setPayFeeEdited(false); setPayFeeAmount(''); setShowPayment(true) }}>▣ Pagar saldo</button>}
              </div>
            </article>
          })}
        </div>
      </div>

      {/* Modales */}
      {showAdvance && createPortal(
        <div className={`nom-modal-overlay ${closingAdvance ? 'closing' : ''}`} onClick={() => closeAdvance()}>
          <form className="nom-modal nom-modal--advance" onClick={(e) => e.stopPropagation()} onSubmit={submitAdvance}>
            <div className="nom-modal-header">
              <div className="nom-modal-header-icon"><Banknote size={18} /></div>
              <h3>Nuevo adelanto</h3>
              <button type="button" className="nom-detail-close" onClick={() => closeAdvance()} aria-label="Cerrar"><X size={18} /></button>
            </div>
            <div className="nom-field"><label>Empleado *</label><StyledSelect value={advEmp} onChange={(e) => setAdvEmp(e.target.value)} required><option value="">Seleccionar...</option>{activeEmployees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</StyledSelect></div>
            <div className="nom-field"><label>Cuenta de salida *</label><StyledSelect value={advAccount} onChange={(e) => { const account = activeAccounts.find((item) => item.id === e.target.value); setAdvAccount(e.target.value); setAdvRate(account?.currency === 'VES' ? String(bcvRate || '') : '') }} required><option value="">Seleccionar cuenta...</option>{activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency === 'VES' ? 'Bs' : 'USD'}</option>)}</StyledSelect><small className="nom-field-help">El adelanto se descuenta inmediatamente de esta cuenta y queda pendiente de descontar en nómina.</small></div>
            <div className="nom-row2">
              <div className="nom-field"><label>Monto {selectedAdvanceAccount ? `(${selectedAdvanceAccount.currency === 'VES' ? 'Bs' : 'USD'})` : ''} *</label><NumberStepper step={0.01} min={0.01} value={advAmt} onChange={(v) => setAdvAmt(v)} required /></div>
              <div className="nom-field"><label>Fecha</label><DateField value={advDate} onChange={setAdvDate} /></div>
            </div>
            {selectedAdvanceAccount?.currency === 'VES' && <div className="nom-field"><label>Tasa BCV *</label><input type="number" inputMode="decimal" min="0" step="0.01" value={advRate} onChange={(e) => setAdvRate(e.target.value)} placeholder={String(bcvRate || '')} required /><small className="nom-field-help">Se guardará el monto en bolívares y su equivalente en USD para la nómina.</small></div>}
            <div className="nom-field"><label>Notas</label><input value={advNotes} onChange={(e) => setAdvNotes(e.target.value)} placeholder="Opcional" /></div>
            <div className="nom-modal-actions"><button type="button" className="nom-cancel" onClick={() => closeAdvance()}>Cancelar</button><button type="submit" className="nom-btn">Registrar</button></div>
          </form>
        </div>,
        document.body
      )}
      {adjustmentModal && createPortal(
        <div className="nom-modal-overlay" onClick={() => setAdjustmentModal(null)}>
          <form className="nom-modal nom-modal--bonus" onClick={(event) => event.stopPropagation()} onSubmit={submitAdjustment}>
            <div className="nom-modal-header"><div className="nom-modal-header-icon">{adjustmentModal.type === 'bonus' ? <Gift size={18} /> : adjustmentModal.type === 'salary' ? <Banknote size={18} /> : <Hourglass size={18} />}</div>
              <h3>{adjustmentModal.type === 'salary' ? 'Añadir salario' : adjustmentModal.type === 'bonus' ? 'Añadir bono' : 'Registrar descuento'}</h3>
              <button type="button" className="nom-detail-close" onClick={() => setAdjustmentModal(null)} aria-label="Cerrar"><X size={18} /></button></div>
            <p className="nom-history-note">{adjustmentModal.employee.fullName} · Este movimiento se suma al historial del mes y actualiza el saldo acumulado.</p>
            <div className="nom-row2"><div className="nom-field"><label>Monto (USD) *</label><NumberStepper step={0.01} min={0.01} value={adjustmentModal.amount} onChange={(value) => setAdjustmentModal((current) => current ? { ...current, amount: value } : current)} required /></div><div className="nom-field"><label>Fecha *</label><DateField value={adjustmentModal.date} onChange={(date) => setAdjustmentModal((current) => current ? { ...current, date } : current)} required /></div></div>
            <div className="nom-field"><label>{adjustmentModal.type === 'discount' ? 'Motivo del descuento' : 'Descripción'}</label><input value={adjustmentModal.description} onChange={(event) => setAdjustmentModal((current) => current ? { ...current, description: event.target.value } : current)} placeholder={adjustmentModal.type === 'salary' ? 'Ej. Salario semanal' : adjustmentModal.type === 'bonus' ? 'Ej. Bono de producción' : 'Ej. Ausencia, corrección'} /></div>
            <div className="nom-modal-actions"><button type="button" className="nom-cancel" onClick={() => setAdjustmentModal(null)}>Cancelar</button><button type="submit" className="nom-btn" disabled={saving}>{saving ? <Loader2 size={16} className="animate-spin" /> : 'Guardar movimiento'}</button></div>
          </form>
        </div>, document.body
      )}
      {showPayment && createPortal(
        <div className={`nom-modal-overlay ${closingPayment ? 'closing' : ''}`} onClick={() => closePayment()}>
          <form className="nom-modal nom-modal--payment" onClick={(e) => e.stopPropagation()} onSubmit={submitPayment}>
            <div className="nom-modal-header">
              <div className="nom-modal-header-icon"><Banknote size={18} /></div>
              <h3>Registrar pago directo</h3>
              <button type="button" className="nom-detail-close" onClick={() => closePayment()} aria-label="Cerrar"><X size={18} /></button>
            </div>
            <div className="nom-field"><label>Empleado *</label><StyledSelect value={payEmp} onChange={(e) => setPayEmp(e.target.value)} required><option value="">Seleccionar...</option>{activeEmployees.map((e) => <option key={e.id} value={e.id}>{e.fullName} — {e.position || 'Empleado'}</option>)}</StyledSelect></div>
            <p className="nom-history-note">Saldo pendiente: {formatUsd(Math.max(0, payrollBalanceByEmployee.get(payEmp) ?? 0))}. Puedes registrar un abono y el resto seguirá pendiente.</p>
            <div className="nom-row2">
              <div className="nom-field"><label>Monto {selectedPayAccount?.currency === 'VES' ? '(Bs)' : '($)'} *</label><NumberStepper step={0.01} min={0.01} value={payAmt} onChange={(v) => setPayAmt(v)} required /><button type="button" className="nom-payment-fill" onClick={fillPayrollRemainder} disabled={!payEmp || !selectedPayAccount || (selectedPayAccount.currency === 'VES' && effectivePayRate <= 0)}>Poner resto</button>{payAmountReference && <small className="nom-payment-reference">Equivale a {payAmountReference} {selectedPayAccount?.currency === 'VES' ? 'al BCV indicado' : 'al BCV de hoy'}</small>}</div>
              <div className="nom-field"><label>Cuenta de salida *</label><StyledSelect value={payAccount} onChange={(e) => { const account = accounts.find((item) => item.id === e.target.value); setPayAccount(e.target.value); setPayRate(account?.currency === 'VES' ? String(bcvRate || '') : ''); setPayMobile(account?.currency === 'VES' && account.accountType !== 'cash'); setPayFeeEdited(false); setPayFeeAmount('') }} required><option value="">Seleccionar cuenta...</option>{accounts.filter((item) => item.isActive && ['USD', 'VES'].includes(item.currency)).map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency === 'VES' ? 'Bs' : 'USD'}</option>)}</StyledSelect></div>
            </div>
            {selectedPayAccount?.currency === 'VES' && selectedPayAccount.accountType !== 'cash' && <div className="nom-field"><label className="nom-check"><input type="checkbox" checked={payMobile} onChange={(e) => { setPayMobile(e.target.checked); setPayFeeEdited(false); setPayFeeAmount('') }} /> Pago móvil · comisión bancaria</label>{payMobile && <><label>Comisión (Bs)</label><input type="number" min="0" step="any" value={payFeeEdited ? payFeeAmount : String(suggestedPayFee)} onChange={(e) => { setPayFeeAmount(e.target.value); setPayFeeEdited(true) }} /><small className="nom-field-help">Calculada al 0,3%, mínimo Bs. 14. Puedes modificarla.</small></>}</div>}
            {selectedPayAccount?.currency === 'VES' && <div className="nom-field"><label>Tasa BCV *</label><input type="number" inputMode="decimal" min="0" step="any" value={payRate} onChange={(event) => setPayRate(event.target.value)} required /><small className="nom-field-help">Tasa del día: {bcvRate ? formatVes(bcvRate) : 'no disponible'}</small></div>}
            <div className="nom-row2">
              <div className="nom-field"><label>Referencia</label><input value={payRef} onChange={(e) => setPayRef(e.target.value)} /></div>
              <div className="nom-field"><label>Notas</label><input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} /></div>
            </div>
            <div className="nom-modal-actions"><button type="button" className="nom-cancel" onClick={() => closePayment()}>Cancelar</button><button type="submit" className="nom-btn">Guardar pago</button></div>
          </form>
        </div>,
        document.body
      )}
      {detailEmp && createPortal((() => {
        const emp = detailEmp
        const monthMatches = (date: string) => date.slice(0, 7) === detailMonth
        const entries = Object.values(entriesByPeriod).flat().filter((entry) => entry.employeeId === emp.id && periods.some((period) => period.id === entry.payrollPeriodId && monthMatches(period.endDate))).map((entry) => ({ id: `entry:${entry.id}`, date: periods.find((period) => period.id === entry.payrollPeriodId)?.endDate ?? '', label: 'Nómina de período', amount: entry.netPay, direction: 'add' as const, note: periods.find((period) => period.id === entry.payrollPeriodId)?.notes || '' }))
        const items = [
          ...entries,
          ...adjustments.filter((item) => item.employeeId === emp.id && monthMatches(item.adjustmentDate)).map((item) => ({ id: `adjust:${item.id}`, date: item.adjustmentDate, label: item.direction === 'add' ? (item.adjustmentType === 'bonus' ? 'Bono' : 'Salario añadido') : 'Descuento', amount: item.amount, direction: item.direction, note: item.description || '' })),
          ...payments.filter((item) => item.employeeId === emp.id && monthMatches(item.paymentDate)).map((item) => ({ id: `payment:${item.id}`, date: item.paymentDate, label: 'Pago / abono', amount: item.currency === 'Bs' && item.exchangeRate ? item.amount / item.exchangeRate : item.amount, direction: 'deduct' as const, note: `${item.paymentAccount || 'Cuenta no indicada'}${item.reference ? ` · ${item.reference}` : ''}` })),
          ...advances.filter((item) => item.employeeId === emp.id && monthMatches(item.advanceDate)).map((item) => ({ id: `advance:${item.id}`, date: item.advanceDate, label: 'Adelanto', amount: item.amount, direction: 'deduct' as const, note: item.notes || item.accountName || '' })),
          ...deliveryAssignments.filter((item) => item.employeeId === emp.id && item.status !== 'cancelled' && monthMatches(item.assignedAt.slice(0, 10))).map((item) => ({ id: `delivery:${item.id}`, date: item.assignedAt.slice(0, 10), label: `Comisión delivery · ${item.status === 'paid' ? 'pagada' : 'pendiente'}`, amount: item.employeeAmount, direction: 'add' as const, note: `Domicilio ${formatUsd(item.deliveryFee)} · ${Math.round(item.employeePercent)}%` })),
          ...bonuses.filter((item) => item.employeeId === emp.id && monthMatches(item.bonusDate)).map((item) => ({ id: `legacy-bonus:${item.id}`, date: item.bonusDate, label: 'Bono histórico (registrado)', amount: item.amount, direction: 'info' as const, note: `${item.reason || 'Registrado anteriormente'} · conserva el registro previo` })),
        ].sort((a, b) => b.date.localeCompare(a.date))
        const balance = payrollBalanceByEmployee.get(emp.id) ?? 0
        const empPayments = payments.filter((item) => item.employeeId === emp.id).sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
        return (
          <div className={`nom-modal-overlay nom-modal-overlay--detail${closingDetail ? ' closing' : ''}`} onClick={closeDetail}>
            <div className="nom-modal nom-modal--detail" onClick={(e) => e.stopPropagation()}>
              <div className="nom-modal-header">
                <div className="nom-modal-header-icon">{emp.position?.toLowerCase() === 'delivery' ? <Bike size={18} /> : <Users size={18} />}</div>
                <h3>{emp.fullName}</h3>
                <span className="nom-status open">{emp.position || 'Empleado'}</span>
                <button type="button" className="nom-detail-close" onClick={closeDetail} aria-label="Cerrar"><X size={18} /></button>
              </div>
              <div className="nom-detail-summary"><div className="nom-detail-stat"><span>Saldo pendiente</span><strong>{formatUsd(Math.max(0, balance))}</strong><small>{bsReference(Math.max(0, balance))}</small></div><div className="nom-detail-stat"><span>Generado acumulado</span><strong>{formatUsd(balance + (paidByEmployee.get(emp.id) ?? 0) + advances.filter((item) => item.employeeId === emp.id && !item.isDeducted).reduce((sum, item) => sum + item.amount, 0))}</strong><small>Incluye períodos, ajustes y delivery</small></div><div className="nom-detail-stat"><span>Vales y pagos acumulados</span><strong>{formatUsd((paidByEmployee.get(emp.id) ?? 0) + advances.filter((item) => item.employeeId === emp.id && !item.isDeducted).reduce((sum, item) => sum + item.amount, 0))}</strong><small>Pagos registrados y adelantos pendientes</small></div></div>
              <div className="nom-detail-section"><h4><span className="nom-detail-section-title">Movimientos del mes</span><DetailMonthPicker value={detailMonth} onChange={setDetailMonth} /></h4>
                {items.length === 0 ? <p className="nom-detail-empty">No hay movimientos registrados este mes.</p> : <div className="nom-mini-table-wrap"><table className="nom-mini-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Monto USD</th><th>Detalle</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{new Date(`${item.date}T00:00:00`).toLocaleDateString('es-VE')}</td><td>{item.label}</td><td><strong className={`nom-amt ${item.direction}`}>{item.direction === 'add' ? '+' : item.direction === 'deduct' ? '−' : ''}{formatUsd(item.amount)}</strong></td><td>{item.note || '—'}</td></tr>)}</tbody></table></div>}
              </div>
              <div className="nom-detail-section"><h4>Historial acumulado de pagos <span>{empPayments.length}</span><small>Pagado acumulado: {formatUsd(paidByEmployee.get(emp.id) ?? 0)}</small></h4>
                {empPayments.length === 0 ? <p className="nom-detail-empty">Todavía no hay pagos registrados.</p> : <>
                  <div className="nom-mini-table-wrap nom-mini-table-wrap--payments"><table className="nom-mini-table nom-mini-table--payments"><colgroup><col className="nom-payment-col--date" /><col className="nom-payment-col--amount" /><col className="nom-payment-col--account" /><col className="nom-payment-col--reference" /></colgroup><thead><tr><th>Fecha</th><th>Pagado</th><th>Cuenta</th><th>Referencia</th></tr></thead><tbody>{empPayments.map((payment) => <tr key={payment.id}><td><time dateTime={payment.paymentDate}>{new Date(`${payment.paymentDate}T00:00:00`).toLocaleDateString('es-VE')}</time></td><td><strong>{payment.currency === 'Bs' ? formatVes(payment.amount) : formatUsd(payment.amount)}</strong></td><td>{payment.paymentAccount || '—'}</td><td>{payment.reference || '—'}</td></tr>)}</tbody></table></div>
                  <div className="nom-payment-list-mobile">{empPayments.map((payment) => <article className="nom-payment-card" key={`mobile-${payment.id}`}>
                    <div className="nom-payment-card-head"><div><span>Fecha</span><time dateTime={payment.paymentDate}>{new Date(`${payment.paymentDate}T00:00:00`).toLocaleDateString('es-VE')}</time></div><div><span>Pagado</span><strong>{payment.currency === 'Bs' ? formatVes(payment.amount) : formatUsd(payment.amount)}</strong></div></div>
                    <div className="nom-payment-card-details"><div><span>Cuenta</span><strong>{payment.paymentAccount || '—'}</strong></div><div><span>Referencia</span><strong>{payment.reference || '—'}</strong></div></div>
                  </article>)}</div>
                </>}
              </div>

              <div className="nom-modal-actions"><button type="button" className="nom-cancel" onClick={closeDetail}>Cerrar</button></div>
            </div>
          </div>
        )
      })(), document.body)}
    </div>
  )
}

// build: nomina redesign v2 (2026-08-17)
