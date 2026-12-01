import { lazy, Suspense, useEffect, useState, useCallback } from 'react'
import { Loader2, MapPin, Plus, Save, Trash2, Bike } from 'lucide-react'
import Toast from './Toast'
import NumberStepper from './NumberStepper'
import {
  getDeliverySettings, updateDeliveryConfig, updateDeliveryEmployeePercent, createDeliveryZone, updateDeliveryZone, deleteDeliveryZone,
  type DeliveryConfigRow, type DeliveryZoneRow,
} from '../lib/dataService'
import { estimateDelivery } from '../lib/delivery'
import { PageSkeleton } from './PageSkeleton'
import { confirmDialog } from './ConfirmDialog'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { useAuth } from '../context/auth-context'
import { DecimalInput } from './DecimalInput'

const AddressMap = lazy(() => import('./PublicAddressMap').then(module => ({ default: module.PublicAddressMap })))

/** Configuración administrable del delivery por distancia (origen + zonas). */
export function DeliverySettings() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [config, setConfig] = useState<DeliveryConfigRow>({ originLat: null, originLng: null, roadFactor: 1.3, enabled: true, employeePercent: 70 })
  const [employeePercent, setEmployeePercent] = useState('70')
  const [savingPercent, setSavingPercent] = useState(false)
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [factor, setFactor] = useState('1.3')
  const [zones, setZones] = useState<DeliveryZoneRow[]>([])
  const [savingZones, setSavingZones] = useState(false)
  const [testCoords, setTestCoords] = useState('')

  const flash = (m: string) => { setNotice(m); setTimeout(() => setNotice(''), 3000) }

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const { config: cfg, zones: zs } = await getDeliverySettings()
      setConfig(cfg)
      setLat(cfg.originLat == null ? '' : String(cfg.originLat))
      setLng(cfg.originLng == null ? '' : String(cfg.originLng))
      setFactor(String(cfg.roadFactor))
      setEmployeePercent(String(cfg.employeePercent))
      setZones(zs)
    } catch (e) { setError(e instanceof Error ? e.message : 'Error cargando la configuración de delivery') }
    finally { if (!silent) setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useLiveDataRefresh('delivery-settings', () => load(true))

  const saveConfig = async () => {
    setSaving(true); setError('')
    try {
      await updateDeliveryConfig({
        originLat: lat.trim() ? parseFloat(lat) : null,
        originLng: lng.trim() ? parseFloat(lng) : null,
        roadFactor: parseFloat(factor) || 1.3,
        enabled: config.enabled,
      })
      flash('Ubicación y ajustes guardados'); await load()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') }
    finally { setSaving(false) }
  }

  const toggleEnabled = async () => {
    const next = !config.enabled
    setConfig((c) => ({ ...c, enabled: next }))
    try { await updateDeliveryConfig({ enabled: next }) } catch { setConfig((c) => ({ ...c, enabled: !next })) }
  }

  const saveEmployeePercent = async () => {
    const value = Number(employeePercent.replace(',', '.'))
    if (!employeePercent.trim() || !Number.isFinite(value) || value < 0 || value > 100 || Math.abs(value * 100 - Math.round(value * 100)) > 1e-8) {
      setError('Indica un porcentaje entre 0 y 100, con hasta dos decimales.')
      return
    }
    setSavingPercent(true); setError('')
    try {
      await updateDeliveryEmployeePercent(value)
      setConfig(current => ({ ...current, employeePercent: value }))
      flash('Porcentaje de delivery guardado')
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el porcentaje') }
    finally { setSavingPercent(false) }
  }

  const patchZone = (id: string, patch: Partial<DeliveryZoneRow>) =>
    setZones((zs) => zs.map((z) => (z.id === id ? { ...z, ...patch } : z)))

  const saveAllZones = async () => {
    setError(''); setSavingZones(true)
    try {
      await Promise.all(zones.map((z) => updateDeliveryZone(z.id, { minKm: z.minKm, maxKm: z.maxKm, price: z.price })))
      flash('Zonas guardadas')
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron guardar las zonas') }
    finally { setSavingZones(false) }
  }

  const addZone = async () => {
    setError('')
    const lastMax = zones.reduce((max, z) => (z.maxKm != null ? Math.max(max, z.maxKm) : max), 0)
    const sortOrder = (zones.reduce((max, z) => Math.max(max, z.sortOrder), 0)) + 10
    try { await createDeliveryZone({ minKm: lastMax, maxKm: null, price: 0, sortOrder }); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo agregar la zona') }
  }

  const removeZone = async (zone: DeliveryZoneRow) => {
    const ok = await confirmDialog({ title: 'Eliminar zona', message: '¿Eliminar esta zona de delivery?', confirmText: 'Eliminar', danger: true })
    if (!ok) return
    setError('')
    try { await deleteDeliveryZone(zone.id); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar la zona') }
  }

  // Probador: pega "lat, lng" y muestra distancia + tarifa estimada.
  const testEstimate = (() => {
    const parts = testCoords.split(',').map((s) => parseFloat(s.trim()))
    if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return null
    return estimateDelivery(
      { originLat: lat.trim() ? parseFloat(lat) : null, originLng: lng.trim() ? parseFloat(lng) : null, roadFactor: parseFloat(factor) || 1.3, enabled: config.enabled, zones },
      parts[0], parts[1],
    )
  })()
  const originCoordinates = (() => {
    const originLat = Number.parseFloat(lat)
    const originLng = Number.parseFloat(lng)
    if (!lat.trim() || !lng.trim() || !Number.isFinite(originLat) || !Number.isFinite(originLng)) return null
    if (originLat < -90 || originLat > 90 || originLng < -180 || originLng > 180) return null
    return { lat: originLat, lng: originLng }
  })()

  if (loading) return <div className="card"><PageSkeleton screen="delivery" bodyOnly /></div>

  return (
    <div className="card ds-card">
      <div className="card-header-row">
        <div>
          <h2 className="card-title"><Bike size={18} style={{ verticalAlign: -3, marginRight: 6 }} />Delivery por distancia</h2>
          <p className="card-subtitle">Costo estimado según la distancia.</p>
        </div>
        <label className="ds-toggle">
          <span>{config.enabled ? 'Activado' : 'Desactivado'}</span>
          <input type="checkbox" checked={config.enabled} onChange={toggleEnabled} />
          <i aria-hidden="true" />
        </label>
      </div>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}
      {notice && <Toast type="success" message={notice} onClose={() => setNotice('')} />}

      {(user?.role === 'owner' || user?.role === 'manager') && <div className="ds-section ds-commission">
        <h3 className="ds-h3">Comisión del repartidor</h3>
        <p className="ds-hint">Parte que va a nómina (comandas nuevas).</p>
        <div className="ds-grid"><div className="ds-field"><label htmlFor="delivery-employee-percent">Porcentaje para el repartidor (%)</label><DecimalInput id="delivery-employee-percent" min="0" max="100" value={employeePercent} onValueChange={event => setEmployeePercent(event)} /></div></div>
        <button type="button" className="ds-btn-primary" onClick={saveEmployeePercent} disabled={savingPercent}>{savingPercent ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Guardar porcentaje</button>
      </div>}

      <div className="ds-section ds-location">
        <h3 className="ds-h3"><MapPin size={15} style={{ verticalAlign: -2, marginRight: 5 }} />Ubicación de Full China (origen)</h3>
        <p className="ds-hint">Marca el local en el mapa.</p>
        <div className="ds-origin-map">
          <Suspense fallback={<div className="ds-origin-map-loading" role="status">Cargando Google Maps…</div>}>
            <AddressMap
              coordinates={originCoordinates}
              selectionMode="origin"
              onPick={point => { setLat(point.lat.toFixed(6)); setLng(point.lng.toFixed(6)) }}
            />
          </Suspense>
        </div>
        <div className="ds-grid">
          <div className="ds-field"><label>Latitud</label><input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="10.2547567" /></div>
          <div className="ds-field"><label>Longitud</label><input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="-67.5926267" /></div>
          <div className="ds-field"><label>Factor de ruta</label><input value={factor} onChange={(e) => setFactor(e.target.value)} placeholder="1.3" /><span className="ds-sub">1.3 = 30% más que en línea recta.</span></div>
        </div>
        <button className="ds-btn-primary" onClick={saveConfig} disabled={saving}>{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Guardar ubicación</button>
      </div>

      <div className="ds-section ds-zones-section">
        <h3 className="ds-h3">Zonas por distancia</h3>
        <p className="ds-hint">Última zona: deja "hasta" vacío.</p>
        <div className="ds-zones">
          <div className="ds-zone-head"><span>Desde (km)</span><span>Hasta (km)</span><span>Precio ($)</span><span></span></div>
          {zones.map((z) => (
            <div className="ds-zone-row" key={z.id}>
              <NumberStepper step={0.1} min={0} value={String(z.minKm)} onChange={(v) => patchZone(z.id, { minKm: parseFloat(v) || 0 })} />
              <NumberStepper step={0.1} min={0} value={z.maxKm != null ? String(z.maxKm) : ''} placeholder="sin tope" onChange={(v) => patchZone(z.id, { maxKm: v.trim() ? parseFloat(v) : null })} />
              <NumberStepper step={0.01} min={0} value={String(z.price)} onChange={(v) => patchZone(z.id, { price: parseFloat(v) || 0 })} />
              <div className="ds-zone-actions">
                <button className="ds-icon-btn danger" onClick={() => removeZone(z)} title="Eliminar zona"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="ds-zones-footer">
          <button className="ds-btn-ghost" onClick={addZone}><Plus size={14} /> Agregar zona</button>
          <button className="ds-btn-primary" onClick={saveAllZones} disabled={savingZones || zones.length === 0}>
            {savingZones ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Guardar zonas
          </button>
        </div>
      </div>

      <div className="ds-section ds-test">
        <h3 className="ds-h3">Probar cálculo</h3>
        <p className="ds-hint">Pega coordenadas ("lat, lng").</p>
        <input className="ds-test-input" value={testCoords} onChange={(e) => setTestCoords(e.target.value)} placeholder="10.28, -67.60" />
        {testEstimate && (
          <div className="ds-test-result">
            Distancia estimada: <strong>{testEstimate.distanceKm.toFixed(1)} km</strong> ·{' '}
            {testEstimate.fee != null ? <>Delivery: <strong>${testEstimate.fee.toFixed(2)}</strong></> : <strong>Fuera de las zonas configuradas</strong>}
          </div>
        )}
      </div>
    </div>
  )
}
