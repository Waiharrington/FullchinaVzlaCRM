import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { LayoutGrid, Plus, Pencil, Trash2, X, Users, Clock, Grid3x3 } from 'lucide-react'
import Toast from '../components/Toast'
import NumberStepper from '../components/NumberStepper'
import { confirmDialog } from '../components/ConfirmDialog'
import { useAuth } from '../context/auth-context'
import { Comandas } from './Comandas'
import {
  getFloorTables,
  createFloorTable,
  updateFloorTable,
  deleteFloorTable,
  type FloorTable,
} from '../lib/dataService'
import { PageSkeleton } from '../components/PageSkeleton'
import './Mesas.css'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'

const ART = '/optimized/pedir-v2/'
function elapsedLabel(createdAt: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60000))
  if (mins < 60) return `${mins} min`
  return `${Math.floor(mins / 60)}h ${mins % 60}min`
}

interface TableFormState {
  id: string | null
  number: string
  zone: string
  shape: 'square' | 'round'
  seats: string
}

const emptyForm = (zone: string): TableFormState => ({ id: null, number: '', zone, shape: 'square', seats: '4' })

export function Mesas() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const canManage = user?.role === 'owner' || user?.role === 'manager'

  const [tables, setTables] = useState<FloorTable[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [activeZone, setActiveZone] = useState<string>('all')
  const [selectedTable, setSelectedTable] = useState<FloorTable | null>(null)
  const [formState, setFormState] = useState<TableFormState | null>(null)
  const [closingFormState, setClosingFormState] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const closeEmbeddedOrder = useCallback(() => setSelectedTable(null), [])

  const closeFormState = (then?: () => void) => {
    if (closingFormState) return
    setClosingFormState(true)
    window.setTimeout(() => {
      setFormState(null)
      setClosingFormState(false)
      then?.()
    }, 200)
  }

  const canvasRef = useRef<HTMLDivElement>(null)
  // dx/dy: punto de la mesa que se agarró, para que no salte bajo el dedo.
  const dragging = useRef<{ id: string; dx: number; dy: number; startX: number; startY: number; moved: boolean; width: number; height: number } | null>(null)
  const justDragged = useRef(false)

  const refresh = useCallback(async () => {
    try {
      setTables(await getFloorTables())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las mesas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])
  useLiveDataRefresh('mesas', refresh)

  const zones = useMemo(() => {
    const set = new Set(tables.map(t => t.zone))
    return ['all', ...Array.from(set)]
  }, [tables])

  const visibleTables = useMemo(
    () => tables.filter(t => activeZone === 'all' || t.zone === activeZone),
    [tables, activeZone],
  )
  const occupiedCount = tables.filter(t => t.openOrderId).length

  // --- Drag para reposicionar (solo en modo edición) --------------------------
  const handlePointerDown = (table: FloorTable, e: React.PointerEvent<HTMLElement>) => {
    justDragged.current = false
    if (!editMode) return
    e.preventDefault()
    const tile = e.currentTarget
    const box = tile.getBoundingClientRect()
    dragging.current = {
      id: table.id,
      dx: e.clientX - box.left,
      dy: e.clientY - box.top,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      width: tile.offsetWidth,
      height: tile.offsetHeight,
    }
    tile.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragging.current
    const canvas = canvasRef.current
    if (!drag || !canvas || !canvas.clientWidth || !canvas.clientHeight) return
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return
    drag.moved = true
    const rect = canvas.getBoundingClientRect()
    const toPercent = (px: number, size: number, tile: number) =>
      (Math.min(Math.max(0, size - tile), Math.max(0, px)) / size) * 100
    const x = toPercent(e.clientX - rect.left - canvas.clientLeft - drag.dx, canvas.clientWidth, drag.width)
    const y = toPercent(e.clientY - rect.top - canvas.clientTop - drag.dy, canvas.clientHeight, drag.height)
    setTables(prev => prev.map(t => (t.id === drag.id ? { ...t, posX: x, posY: y } : t)))
  }

  const handlePointerUp = async () => {
    const drag = dragging.current
    if (!drag) return
    dragging.current = null
    // Un toque sin movimiento abre la ficha; no hay posición nueva que guardar.
    if (!drag.moved) return
    justDragged.current = true
    const table = tables.find(t => t.id === drag.id)
    if (table) {
      try {
        await updateFloorTable(drag.id, { posX: table.posX, posY: table.posY })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo guardar la posición')
      }
    }
  }

  // --- Acomodar en filas, por número de mesa ----------------------------------
  const handleArrange = async () => {
    const ok = await confirmDialog({ title: 'Ordenar mesas', message: 'Se acomodan en filas por número.', confirmText: 'Ordenar' })
    if (!ok) return
    const sorted = [...visibleTables].sort((a, b) => a.number - b.number)
    const columns = sorted.length <= 4 ? 2 : sorted.length <= 9 ? 3 : sorted.length <= 16 ? 4 : 5
    const rows = Math.ceil(sorted.length / columns)
    const round = (value: number) => Math.round(value * 100) / 100
    const places = new Map(sorted.map((table, index) => [table.id, {
      posX: round(((index % columns) + 0.5) * (100 / columns) - 8),
      posY: round((Math.floor(index / columns) + 0.5) * (84 / rows)),
    }]))
    setTables(prev => prev.map(t => ({ ...t, ...places.get(t.id) })))
    setSaving(true)
    try {
      await Promise.all([...places].map(([id, place]) => updateFloorTable(id, place)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron ordenar las mesas')
      await refresh()
    } finally {
      setSaving(false)
    }
  }

  // --- Click en una mesa --------------------------------------------------
  const handleTableClick = (table: FloorTable) => {
    if (justDragged.current) {
      justDragged.current = false
      return
    }
    if (editMode) {
      setFormState({
        id: table.id,
        number: String(table.number),
        zone: table.zone,
        shape: table.shape,
        seats: String(table.seats),
      })
      setFormError('')
      return
    }
    if (table.openOrderId) {
      setSelectedTable(table)
      return
    }
    navigate('/caja', { state: { tableNumber: table.number } })
  }

  // --- Alta/edición de mesa ------------------------------------------------
  const openNewTableForm = () => {
    const nextNumber = tables.length > 0 ? Math.max(...tables.map(t => t.number)) + 1 : 1
    setFormState({ ...emptyForm(activeZone === 'all' ? 'Salón' : activeZone), number: String(nextNumber) })
    setFormError('')
  }

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formState) return
    const number = Number(formState.number)
    const seats = Number(formState.seats)
    if (!Number.isFinite(number) || number < 1 || number > 50) {
      setFormError('Número de mesa inválido (1-50)')
      return
    }
    if (!Number.isFinite(seats) || seats < 1) {
      setFormError('Cantidad de puestos inválida')
      return
    }
    if (!formState.zone.trim()) {
      setFormError('La zona es obligatoria')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      if (formState.id) {
        await updateFloorTable(formState.id, {
          number,
          zone: formState.zone.trim(),
          shape: formState.shape,
          seats,
        })
      } else {
        await createFloorTable({
          number,
          zone: formState.zone.trim(),
          shape: formState.shape,
          seats,
          posX: 10,
          posY: 10,
        })
      }
      closeFormState()
      await refresh()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'No se pudo guardar la mesa')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteTable = async (table: FloorTable) => {
    if (table.openOrderId) {
      setFormError('No puedes eliminar una mesa con un pedido abierto')
      return
    }
    const ok = await confirmDialog({ title: 'Eliminar mesa', message: `¿Eliminar la mesa ${table.number}?`, confirmText: 'Eliminar', danger: true })
    if (!ok) return
    setSaving(true)
    try {
      await deleteFloorTable(table.id)
      closeFormState()
      await refresh()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'No se pudo eliminar la mesa')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <PageSkeleton screen="mesas" />

  return (
    <div className="mesas-page">
      <header className="mesas-page-header">
        <div className="mesas-page-title-wrap">
          <div>
            <h1 className="page-title"><LayoutGrid size={22} className="page-title-icon" /> Mapa de mesas</h1>
            <p>{occupiedCount} de {tables.length} mesas ocupadas.</p>
          </div>
        </div>
        <span className="mesas-art" aria-hidden="true"><img src={`${ART}platos/a79e9da6.webp`} alt="" /><img src={`${ART}caja.webp`} alt="" /></span>
        {canManage && (
          <div className="mesas-header-actions">
            {editMode && (
              <button className="mesas-btn mesas-btn-ghost" onClick={openNewTableForm}>
                <Plus size={16} /> Agregar mesa
              </button>
            )}
            {editMode && visibleTables.length > 1 && (
              <button type="button" className="mesas-btn mesas-btn-ghost" onClick={() => void handleArrange()} disabled={saving}>
                <Grid3x3 size={16} /> Ordenar
              </button>
            )}
            <button
              className={`mesas-btn ${editMode ? 'mesas-btn-active' : 'mesas-btn-ghost'}`}
              onClick={() => setEditMode(v => !v)}
            >
              <Pencil size={16} /> {editMode ? 'Listo' : 'Editar mapa'}
            </button>
          </div>
        )}
      </header>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}

      {zones.length > 2 && (
        <div className="mesas-zone-tabs">
          {zones.map(z => (
            <button
              key={z}
              className={`mesas-zone-tab ${activeZone === z ? 'active' : ''}`}
              onClick={() => setActiveZone(z)}
            >
              {z === 'all' ? 'Todas' : z}
            </button>
          ))}
        </div>
      )}

      {visibleTables.length === 0 ? (
        <div className="mesas-empty">
          <img src={`${ART}caja.webp`} alt="" aria-hidden="true" />
          Aún no hay mesas configuradas.
          {canManage && (
            <button className="mesas-btn mesas-btn-ghost" onClick={() => { setEditMode(true); openNewTableForm() }}>
              <Plus size={16} /> Crear la primera mesa
            </button>
          )}
        </div>
      ) : (
        <div
          ref={canvasRef}
          className={`mesas-canvas ${editMode ? 'edit-mode' : ''}`}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {visibleTables.map(table => {
            const isOccupied = Boolean(table.openOrderId)
            const isActive = Boolean(table.isActive)
            return (
              <button
                key={table.id}
                type="button"
                className={`mesas-tile ${table.shape} ${isOccupied ? 'occupied' : isActive ? 'free' : 'inactive'}`}
                style={{
                  '--mesa-pos-x': `${table.posX}%`,
                  '--mesa-pos-y': `${table.posY}%`,
                } as React.CSSProperties}
                onPointerDown={(e) => handlePointerDown(table, e)}
                onClick={() => handleTableClick(table)}
                disabled={!isActive && !editMode}
                aria-disabled={!isActive && !editMode}
              >
                {isOccupied && <img className="mesas-tile-dish" src={`${ART}platos/41db2c04.webp`} alt="" aria-hidden="true" draggable={false} />}
                <span className="mesas-tile-number">{table.number}</span>
                <span className="mesas-tile-seats"><Users size={11} /> {table.seats}</span>
                {isOccupied && table.openOrderCreatedAt && (
                  <span className="mesas-tile-elapsed"><Clock size={10} /> {elapsedLabel(table.openOrderCreatedAt)}</span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="mesas-legend">
        <span><i className="dot free" /> Libre</span>
        <span><i className="dot occupied" /> Ocupada</span>
        {editMode && <span className="mesas-legend-hint">Arrastra para mover · toca para editar</span>}
      </div>

      {selectedTable?.openOrderId && <Comandas
        key={selectedTable.openOrderId}
        embeddedOrderId={selectedTable.openOrderId}
        onEmbeddedClose={closeEmbeddedOrder}
      />}

      {formState && createPortal(
        <div className={`mesas-modal-overlay ${closingFormState ? 'closing' : ''}`} onClick={() => closeFormState()}>
          <form className="mesas-modal" onClick={e => e.stopPropagation()} onSubmit={handleSaveForm}>
            <button type="button" className="mesas-modal-close" aria-label="Cerrar" onClick={() => closeFormState()}><X size={18} /></button>
            <div className="mesas-modal-header">
              <img src={`${ART}caja.webp`} alt="" aria-hidden="true" />
              <h3>{formState.id ? `Editar mesa ${formState.number}` : 'Nueva mesa'}</h3>
            </div>

            <label className="mesas-form-field">
              <span>Número de mesa</span>
              <NumberStepper
                min={1}
                max={50}
                value={formState.number}
                onChange={v => setFormState(f => f && { ...f, number: v })}
                required
              />
            </label>

            <label className="mesas-form-field">
              <span>Zona / Ambiente</span>
              <input
                type="text"
                value={formState.zone}
                onChange={e => setFormState(f => f && { ...f, zone: e.target.value })}
                placeholder="Salón, Terraza…"
                required
              />
            </label>

            <label className="mesas-form-field">
              <span>Puestos</span>
              <NumberStepper
                min={1}
                value={formState.seats}
                onChange={v => setFormState(f => f && { ...f, seats: v })}
                required
              />
            </label>

            <div className="mesas-form-field">
              <span>Forma</span>
              <div className="mesas-shape-picker">
                <button
                  type="button"
                  className={formState.shape === 'square' ? 'active' : ''}
                  onClick={() => setFormState(f => f && { ...f, shape: 'square' })}
                >
                  Cuadrada
                </button>
                <button
                  type="button"
                  className={formState.shape === 'round' ? 'active' : ''}
                  onClick={() => setFormState(f => f && { ...f, shape: 'round' })}
                >
                  Redonda
                </button>
              </div>
            </div>

            {formError && <Toast type="error" message={formError} onClose={() => setFormError('')} />}

            <div className="mesas-form-actions">
              {formState.id && (
                <button
                  type="button"
                  className="mesas-btn mesas-btn-danger"
                  disabled={saving}
                  onClick={() => {
                    const table = tables.find(t => t.id === formState.id)
                    if (table) handleDeleteTable(table)
                  }}
                >
                  <Trash2 size={16} /> Eliminar
                </button>
              )}
              <button type="submit" className="mesas-btn mesas-btn-primary" disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  )
}
