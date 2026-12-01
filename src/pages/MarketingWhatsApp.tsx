import { confirmDialog } from '../components/ConfirmDialog'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelQueuedWhatsAppMessages, deleteWhatsAppSegment, deleteWhatsAppTemplate, getCustomers, getWhatsAppMessages, getWhatsAppSegments, getWhatsAppTemplates, getActivePromotionsForWhatsApp, queueWhatsAppMessages, saveWhatsAppSegment, saveWhatsAppTemplate, type Customer, type WhatsAppMessage, type WhatsAppSegment, type WhatsAppTemplate, type WhatsAppPromotionOption } from '../lib/dataService'
import { buildPromotionWhatsAppMessage } from '../lib/promotionMessage'
import { WHATSAPP_MEDIA_ACCEPT, removeWhatsAppMedia, uploadWhatsAppMedia, validateWhatsAppMedia, whatsappMediaKind } from '../lib/whatsappMedia'
import { useAuth } from '../context/auth-context'
import { StyledSelect } from '../components/StyledSelect'
import { DateField } from '../components/DateField'
import { dateKeyInTimeZone } from '../lib/money'
import { MessageSquare, Cake, Bot, Send, Users, CheckCircle2, Clock, Plus, X, Pencil, Trash2, UserRound, ChevronLeft, ChevronRight, CalendarDays, Clock3, Timer, Square, TriangleAlert, Wifi, WifiOff, QrCode, RefreshCw, Paperclip, FileText } from 'lucide-react'
import './MarketingWhatsApp.css'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { supabase } from '../lib/supabase'

interface WhatsAppBotStatus {
  connection_status: 'starting' | 'awaiting_qr' | 'connecting' | 'connected' | 'disconnected' | 'auth_failed'
  qr_data_url: string | null
  updated_at: string | null
}

// Las campañas solo salen de 8:00 a. m. a 10:00 p. m. (hora de Caracas); el bot
// cancela el resto. Devuelve los minutos que faltan para las 10 p. m., o null
// si ya estamos fuera del horario.
const minutesUntilCampaignCutoff = (now = new Date()): number | null => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const hour = Number(parts.find(part => part.type === 'hour')?.value)
  const minute = Number(parts.find(part => part.type === 'minute')?.value)
  if (hour >= 22 || hour < 8) return null
  return (22 - hour) * 60 - minute
}

const formatMessageDate = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(date)
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Caracas', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(date).toLowerCase()
  return `${datePart} ${timePart}`
}

const statusLabel = (status: WhatsAppMessage['status']) =>
  status === 'sent' ? 'Enviado'
    : status === 'queued' ? 'En cola'
      : status === 'sending' ? 'Enviando'
        : status === 'cancelled' ? 'Cancelado'
          : 'Fallido'

const waLink = (phone: string) => {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = `58${digits}`
  return `https://wa.me/${digits}`
}

// Nombres en español para los tipos que guarda el sistema.
function historyTypeLabel(type: string) {
  const labels: Record<string, string> = { post_purchase: 'Gracias por tu compra', web_order_confirmation: 'Confirmación de pedido web', birthday: 'Cumpleaños', inactive: 'Cliente inactivo', vip: 'Cliente VIP', manual: 'Manual', campaign: 'Campaña', custom: 'Personalizado' }
  return labels[type] ?? type.replace(/_/g, ' ')
}

export function MarketingWhatsApp() {
  const MODAL_PAGE_SIZE = 10
  const { user } = useAuth()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [messages, setMessages] = useState<WhatsAppMessage[]>([])
  const [segments, setSegments] = useState<WhatsAppSegment[]>([])
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([])
  const [promotions, setPromotions] = useState<WhatsAppPromotionOption[]>([])
  const [selectedPromotionId, setSelectedPromotionId] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null)
  const attachmentInputRef = useRef<HTMLInputElement>(null)
  const attachmentKind = attachment ? whatsappMediaKind(attachment.type) : null
  const clearAttachment = () => {
    setAttachment(null)
    setAttachmentPreview(prev => { if (prev) URL.revokeObjectURL(prev); return null })
  }
  const pickAttachment = (file: File | null) => {
    if (!file) return
    const problem = validateWhatsAppMedia(file)
    if (problem) { setSentNotice(problem); return }
    setAttachmentPreview(prev => {
      if (prev) URL.revokeObjectURL(prev)
      return whatsappMediaKind(file.type) === 'document' ? null : URL.createObjectURL(file)
    })
    setAttachment(file)
  }
  const [editingTemplate, setEditingTemplate] = useState<WhatsAppTemplate | null>(null)
  const templateMessageRef = useRef<HTMLTextAreaElement>(null)
  const [selectedSegment, setSelectedSegment] = useState('birthday')
  const [audienceMode, setAudienceMode] = useState<'segment' | 'recipient'>('segment')
  
  // Custom message state
  const [targetCustomer, setTargetCustomer] = useState('')
  const [customMsg, setCustomMsg] = useState('¡Hola! En Full China tenemos promociones especiales en tallarines y arroz frito hoy. ¡Pide tu delivery!')
  const [sentNotice, setSentNotice] = useState('')
  const [showSegmentModal, setShowSegmentModal] = useState(false)
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null)
  const [segmentName, setSegmentName] = useState('')
  const [segmentDescription, setSegmentDescription] = useState('')
  const [segmentCustomerIds, setSegmentCustomerIds] = useState<string[]>([])
  const [segmentSearch, setSegmentSearch] = useState('')
  const [segmentSaving, setSegmentSaving] = useState(false)
  const [audienceModal, setAudienceModal] = useState<{ title: string; subtitle: string; customers: Customer[] } | null>(null)
  const [segmentPage, setSegmentPage] = useState(1)
  const [audiencePage, setAudiencePage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const [scheduleMode, setScheduleMode] = useState<'none' | 'time' | 'delay' | 'date'>('none')
  const [scheduleTime, setScheduleTime] = useState('08:00')
  const [scheduleAmount, setScheduleAmount] = useState('10')
  const [scheduleUnit, setScheduleUnit] = useState<'minutos' | 'horas' | 'días'>('minutos')
  const [scheduleDate, setScheduleDate] = useState('')
  const [confirmCount, setConfirmCount] = useState(0)
  const [sendingNow, setSendingNow] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [messageDetail, setMessageDetail] = useState<WhatsAppMessage | null>(null)
  const [activeBatchId, setActiveBatchId] = useState<string | undefined>(undefined)
  const [botStatus, setBotStatus] = useState<WhatsAppBotStatus | null>(null)
  const [botStatusError, setBotStatusError] = useState(false)
  const [refreshingBotStatus, setRefreshingBotStatus] = useState(false)

  const todayStr = dateKeyInTimeZone()
  const refreshMarketingData = async () => {
    const [customerData, messageData, segmentData, templateData] = await Promise.all([
      getCustomers(), getWhatsAppMessages(), getWhatsAppSegments(), getWhatsAppTemplates(),
    ])
    setCustomers(customerData); setMessages(messageData); setSegments(segmentData); setTemplates(templateData)
    getActivePromotionsForWhatsApp().then(setPromotions).catch(() => {})
  }
  const applyPromotion = (promotionId: string) => {
    setSelectedPromotionId(promotionId)
    const promotion = promotions.find(item => item.id === promotionId)
    if (promotion) setCustomMsg(buildPromotionWhatsAppMessage(promotion))
  }
  const birthdayCustomers = customers.filter(c => c.birthday === todayStr)
  const inactiveThreshold = dateKeyInTimeZone(new Date(Date.now() - 21 * 86400000))
  const inactiveCustomers = customers.filter(c => c.lastVisit && c.lastVisit < inactiveThreshold)
  const loyalCustomers = customers.filter(c => c.totalVisits >= 10)
  const queuedCount = messages.filter(message => message.status === 'queued' || message.status === 'sending').length

  useEffect(() => {
    Promise.all([getCustomers(), getWhatsAppMessages(), getWhatsAppSegments(), getWhatsAppTemplates()]).then(([customerData, messageData, segmentData, templateData]) => {
      setCustomers(customerData)
      setMessages(messageData)
      setSegments(segmentData)
      setTemplates(templateData)
      setTargetCustomer(customerData[0]?.id || '')
    }).catch(error => setSentNotice(error instanceof Error ? error.message : 'No se pudieron cargar los datos'))
    getActivePromotionsForWhatsApp().then(setPromotions).catch(() => {})
  }, [])
  useLiveDataRefresh('marketing', refreshMarketingData)

  const hasQueued = queuedCount > 0

  const refreshBotStatus = useCallback(async () => {
    if (!supabase || user?.role !== 'owner') return
    setRefreshingBotStatus(true)
    const { data, error } = await supabase.rpc('fn_get_whatsapp_bot_status')
    if (error) {
      setBotStatusError(true)
    } else {
      const row = (Array.isArray(data) ? data[0] : data) as WhatsAppBotStatus | null
      setBotStatus(row ?? null)
      setBotStatusError(false)
    }
    setRefreshingBotStatus(false)
  }, [user?.role])

  useEffect(() => {
    if (user?.role !== 'owner') return
    void refreshBotStatus()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshBotStatus()
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [refreshBotStatus, user?.role])

  const statusIsStale = !botStatus?.updated_at || Date.now() - new Date(botStatus.updated_at).getTime() > 90_000
  const botIsConnected = botStatus?.connection_status === 'connected' && !statusIsStale
  const botStatusLabel = botStatusError ? 'No se pudo consultar el estado'
    : statusIsStale ? 'Sin señal reciente del bot'
      : botIsConnected ? 'Conectado'
        : botStatus?.connection_status === 'awaiting_qr' ? 'Esperando escaneo del QR'
          : botStatus?.connection_status === 'connecting' || botStatus?.connection_status === 'starting' ? 'Conectando…'
            : botStatus?.connection_status === 'auth_failed' ? 'Falló la autenticación'
              : 'Desconectado'

  useEffect(() => {
    if (!hasQueued) return
    const timer = setInterval(() => {
      getWhatsAppMessages().then(setMessages).catch(() => {})
    }, 6000)
    return () => clearInterval(timer)
  }, [hasQueued])

  const openNewTemplate = () => {
    setScheduleMode('none'); setScheduleTime('08:00'); setScheduleAmount('10'); setScheduleUnit('minutos'); setScheduleDate('')
    setEditingTemplate({ id: '', name: '', category: 'custom', description: '', message: '', scheduleLabel: '', isActive: true, createdAt: '', updatedAt: '' })
  }
  const openEditTemplate = (template: WhatsAppTemplate) => {
    const label = template.scheduleLabel?.toLowerCase() ?? ''
    const timeMatch = label.match(/(\d{1,2}):(\d{2})/)
    const delayMatch = label.match(/(\d+)\s*(min|hora|día)/)
    if (timeMatch) { setScheduleMode('time'); setScheduleTime(`${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`) }
    else if (delayMatch) { setScheduleMode('delay'); setScheduleAmount(delayMatch[1]); setScheduleUnit(delayMatch[2].startsWith('min') ? 'minutos' : delayMatch[2].startsWith('hora') ? 'horas' : 'días') }
    else if (/^\d{4}-\d{2}-\d{2}$/.test(label)) { setScheduleMode('date'); setScheduleDate(label) }
    else setScheduleMode('none')
    setEditingTemplate(template)
  }
  const scheduleLabel = scheduleMode === 'time' ? `A las ${scheduleTime}` : scheduleMode === 'delay' ? `${scheduleAmount} ${scheduleUnit} después` : scheduleMode === 'date' ? `El ${scheduleDate}` : ''
  const saveTemplate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || !editingTemplate?.name.trim() || !editingTemplate.message.trim()) return
    try {
      const saved = await saveWhatsAppTemplate({ id: editingTemplate.id || undefined, name: editingTemplate.name, category: editingTemplate.category, description: editingTemplate.description ?? '', message: editingTemplate.message, scheduleLabel, isActive: editingTemplate.isActive, userId: user.id })
      setTemplates(prev => editingTemplate.id ? prev.map(item => item.id === saved.id ? saved : item) : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)))
      setEditingTemplate(null)
      setSentNotice('Plantilla guardada correctamente.')
      setTimeout(() => setSentNotice(''), 4000)
    } catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo guardar la plantilla') }
  }
  const removeTemplate = async (template: WhatsAppTemplate) => {
    if (!await confirmDialog({ title: 'Eliminar plantilla', message: `¿Eliminar la plantilla “${template.name}”?`, confirmText: 'Eliminar', danger: true })) return
    try { await deleteWhatsAppTemplate(template.id); setTemplates(prev => prev.filter(item => item.id !== template.id)) }
    catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo eliminar la plantilla') }
  }

  const customSegment = segments.find(segment => segment.id === selectedSegment)
  const currentSegmentCustomers = selectedSegment === 'birthday'
    ? birthdayCustomers
    : selectedSegment === 'loyal'
      ? loyalCustomers
      : selectedSegment === 'inactive'
        ? inactiveCustomers
        : selectedSegment === 'all'
          ? customers
        : customers.filter(customer => customSegment?.customerIds.includes(customer.id))

  const filteredSegmentCustomers = customers.filter(customer => customer.name.toLowerCase().includes(segmentSearch.toLowerCase()) || customer.phone.includes(segmentSearch))
  const segmentPageCount = Math.max(1, Math.ceil(filteredSegmentCustomers.length / MODAL_PAGE_SIZE))
  const visibleSegmentCustomers = filteredSegmentCustomers.slice((segmentPage - 1) * MODAL_PAGE_SIZE, segmentPage * MODAL_PAGE_SIZE)
  const audiencePageCount = audienceModal ? Math.max(1, Math.ceil(audienceModal.customers.length / MODAL_PAGE_SIZE)) : 1
  const visibleAudienceCustomers = audienceModal?.customers.slice((audiencePage - 1) * MODAL_PAGE_SIZE, audiencePage * MODAL_PAGE_SIZE) ?? []
  const historyPageCount = Math.max(1, Math.ceil(messages.length / MODAL_PAGE_SIZE))
  const visibleMessages = messages.slice((historyPage - 1) * MODAL_PAGE_SIZE, historyPage * MODAL_PAGE_SIZE)
  const templateMessage = editingTemplate?.message

  useEffect(() => {
    setSegmentPage(1)
  }, [segmentSearch])

  useEffect(() => {
    setAudiencePage(1)
  }, [audienceModal])

  useEffect(() => {
    setSegmentPage(page => Math.min(page, segmentPageCount))
  }, [segmentPageCount])

  useEffect(() => {
    setAudiencePage(page => Math.min(page, audiencePageCount))
  }, [audiencePageCount])

  useEffect(() => {
    setHistoryPage(page => Math.min(page, historyPageCount))
  }, [historyPageCount])

  useEffect(() => {
    if (!audienceModal && !showSegmentModal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [audienceModal, showSegmentModal])

  useLayoutEffect(() => {
    const textarea = templateMessageRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [templateMessage])

  const openAudienceModal = (title: string, subtitle: string, audience: Customer[]) => {
    setAudienceModal({ title, subtitle, customers: audience })
  }

  const openNewSegment = () => {
    setEditingSegmentId(null)
    setSegmentName('')
    setSegmentDescription('')
    setSegmentCustomerIds([])
    setSegmentSearch('')
    setShowSegmentModal(true)
  }

  const openEditSegment = (segment: WhatsAppSegment) => {
    setEditingSegmentId(segment.id)
    setSegmentName(segment.name)
    setSegmentDescription(segment.description ?? '')
    setSegmentCustomerIds(segment.customerIds)
    setSegmentSearch('')
    setShowSegmentModal(true)
  }

  const handleSaveSegment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !segmentName.trim() || segmentCustomerIds.length === 0) return
    setSegmentSaving(true)
    try {
      const saved = await saveWhatsAppSegment({ id: editingSegmentId ?? undefined, name: segmentName, description: segmentDescription, customerIds: segmentCustomerIds, userId: user.id })
      setSegments(prev => editingSegmentId ? prev.map(segment => segment.id === saved.id ? saved : segment) : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)))
      setSelectedSegment(saved.id)
      setShowSegmentModal(false)
      setSentNotice(`Segmento “${saved.name}” guardado con ${saved.customerIds.length} clientes.`)
      setTimeout(() => setSentNotice(''), 4000)
    } catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo guardar el segmento') }
    finally { setSegmentSaving(false) }
  }

  const handleDeleteSegment = async (segment: WhatsAppSegment) => {
    if (!await confirmDialog({ title: 'Eliminar segmento', message: `¿Eliminar el segmento “${segment.name}”?`, confirmText: 'Eliminar', danger: true })) return
    try {
      await deleteWhatsAppSegment(segment.id)
      setSegments(prev => prev.filter(item => item.id !== segment.id))
      if (selectedSegment === segment.id) setSelectedSegment('birthday')
    } catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo eliminar el segmento') }
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    const audience = audienceMode === 'segment' ? currentSegmentCustomers : customers.filter(customer => customer.id === targetCustomer)
    const recipients = audience.filter(customer => customer.phone.trim())
    if (recipients.length === 0) {
      setSentNotice('No hay clientes con teléfono en la selección.')
      return
    }
    setConfirmCount(recipients.length)
  }

  const estimatedMinutes = (count: number) => Math.max(1, Math.ceil((count * 11) / 60))

  const confirmSend = async () => {
    if (!user || sendingNow) return
    const audience = audienceMode === 'segment' ? currentSegmentCustomers : customers.filter(customer => customer.id === targetCustomer)
    const recipients = audience.filter(customer => customer.phone.trim())
    if (recipients.length === 0) {
      setConfirmCount(0)
      setSentNotice('No hay clientes con teléfono en la selección.')
      return
    }
    setSendingNow(true)
    try {
      // El adjunto se sube recién al confirmar; si la cola falla, se borra.
      const media = attachment ? await uploadWhatsAppMedia(attachment) : null
      let queued: { count: number; batchId: string }
      try {
        queued = await queueWhatsAppMessages({ customerIds: recipients.map(customer => customer.id), customers, message: customMsg, userId: user.id, media })
      } catch (queueError) {
        if (media) await removeWhatsAppMedia(media.path).catch(() => {})
        throw queueError
      }
      const { count, batchId } = queued
      clearAttachment()
      setActiveBatchId(batchId)
      const sentAt = `${dateKeyInTimeZone()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}`
      const newMessages: WhatsAppMessage[] = recipients.map((target, index) => ({ id: `wm-${Date.now()}-${index}`, templateType: audienceMode === 'segment' ? (customSegment?.name ?? selectedSegment) : 'custom', customerName: target.name, phone: target.phone, message: customMsg, sentAt, status: 'queued' }))
      setMessages(prev => [...newMessages, ...prev])
      setConfirmCount(0)
      setSentNotice(`Envío iniciado: ${count} mensaje${count === 1 ? '' : 's'} saldrá${count === 1 ? '' : 'n'} uno a uno cada ~10 s (unos ${estimatedMinutes(count)} min).`)
      setTimeout(() => setSentNotice(''), 8000)
      getWhatsAppMessages().then(setMessages).catch(() => {})
    } catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo encolar la campaña') }
    finally { setSendingNow(false) }
  }

  const handleStopSending = async () => {
    if (stopping) return
    if (!await confirmDialog({ title: '¿Detener el envío?', message: 'Se cancelarán solo los mensajes pendientes de esta campaña (incluido el que esté saliendo). Los de otras campañas no se tocan.', confirmText: 'Detener', cancelText: 'Seguir enviando', danger: true })) return
    setStopping(true)
    try {
      const cancelled = await cancelQueuedWhatsAppMessages(activeBatchId)
      // La cancelación se hace por batch en la base. No actualizamos todas las
      // filas locales porque el historial puede contener otras campañas activas.
      // El refresco desde la base deja cada mensaje con su estado real.
      try { setMessages(await getWhatsAppMessages()) } catch { /* conservar el historial anterior */ }
      setSentNotice(`Envío detenido. ${cancelled} mensaje${cancelled === 1 ? '' : 's'} de esta campaña cancelado${cancelled === 1 ? '' : 's'}.`)
      setTimeout(() => setSentNotice(''), 6000)
    } catch (error) { setSentNotice(error instanceof Error ? error.message : 'No se pudo detener el envío') }
    finally { setStopping(false) }
  }

  return (
    <div className="page whatsapp-page animate-fade-in">
      <header className="page-header">
        <div className="wa-title-wrap">
          <h1 className="page-title"><MessageSquare size={22} className="page-title-icon" /> Marketing por WhatsApp</h1>
          <p className="page-subtitle">Mensajes y campañas para clientes.</p>
        </div>
        <span className="wa-art" aria-hidden="true"><img src="/optimized/pedir-v2/platos/719e1857.webp" alt="" /><img src="/optimized/pedir-v2/caja.webp" alt="" /></span>
        <div className="wa-header-actions">
          <span className={`wa-provider-state ${user?.role === 'owner' ? (botIsConnected ? 'wa-provider-state--connected' : 'wa-provider-state--disconnected') : ''}`}><span /> {user?.role === 'owner' ? `${botStatusLabel}${hasQueued ? ` · ${queuedCount} en cola` : ''}` : hasQueued ? `Enviando: ${queuedCount} en cola` : 'Envío por el WhatsApp de Full China'}</span>
        </div>
      </header>

      {user?.role === 'owner' && <section className={`wa-bot-connection ${botIsConnected ? 'wa-bot-connection--connected' : 'wa-bot-connection--disconnected'}`} aria-label="Conexión del bot de WhatsApp">
        <div className="wa-bot-connection-icon">{botIsConnected ? <Wifi size={19} /> : <WifiOff size={19} />}</div>
        <div className="wa-bot-connection-copy">
          <span className="wa-eyebrow">Estado del bot</span>
          <strong>{botStatusLabel}</strong>
          <small>{botStatusError ? 'Revisa la conexión a internet o intenta actualizar.' : botIsConnected ? 'WhatsApp está vinculado y disponible para los mensajes permitidos.' : statusIsStale ? 'El bot no ha enviado señal recientemente.' : botStatus?.connection_status === 'auth_failed' ? 'Vuelve a vincular la cuenta con el QR.' : 'Cuando aparezca el código, escanéalo desde Dispositivos vinculados en WhatsApp.'}</small>
        </div>
        {botStatus?.qr_data_url && !statusIsStale && !botIsConnected && <div className="wa-bot-qr"><img src={botStatus.qr_data_url} alt="Código QR para vincular WhatsApp" /><span><QrCode size={14} /> Escanea con WhatsApp</span></div>}
        <button type="button" className="wa-bot-refresh" onClick={() => void refreshBotStatus()} disabled={refreshingBotStatus} aria-label="Actualizar estado del bot"><RefreshCw size={16} className={refreshingBotStatus ? 'wa-spin' : ''} /> Actualizar</button>
      </section>}

      <section className="wa-metrics" aria-label="Resumen de marketing">
        <article className="wa-metric wa-metric--green"><span className="wa-metric-icon"><MessageSquare size={20} /></span><div><small>Mensajes</small><strong>{messages.length}</strong><span>En el historial</span></div></article>
        <button type="button" className="wa-metric wa-metric--purple" onClick={() => openAudienceModal('Cumpleañeros de hoy', 'Clientes que cumplen años hoy.', birthdayCustomers)}><span className="wa-metric-icon"><Cake size={20} /></span><div><small>Cumpleañeros</small><strong>{birthdayCustomers.length}</strong><span>Ver lista <span aria-hidden="true">→</span></span></div></button>
        <button type="button" className="wa-metric wa-metric--orange" onClick={() => openAudienceModal('Clientes inactivos', 'Clientes sin visitas en más de 21 días.', inactiveCustomers)}><span className="wa-metric-icon"><Clock size={20} /></span><div><small>Inactivos</small><strong>{inactiveCustomers.length}</strong><span>Ver lista <span aria-hidden="true">→</span></span></div></button>
        <button type="button" className="wa-metric wa-metric--red" onClick={() => openAudienceModal('Clientes VIP', 'Clientes con 10 o más visitas.', loyalCustomers)}><span className="wa-metric-icon"><Users size={20} /></span><div><small>Clientes VIP</small><strong>{loyalCustomers.length}</strong><span>Ver lista <span aria-hidden="true">→</span></span></div></button>
      </section>

      <section className="wa-panel wa-lists-panel" aria-labelledby="wa-lists-title">
        <header className="wa-panel-header"><span className="wa-panel-icon wa-panel-icon--lists"><Users size={19} /></span><div><span className="wa-eyebrow">Audiencias guardadas</span><h2 id="wa-lists-title">Listas de difusión</h2><p>Grupos para tus campañas.</p></div><button type="button" className="wa-inline-create" aria-label="Crear lista" onClick={openNewSegment}><Plus size={14} /><span className="wa-inline-create-label">Crear lista</span></button></header>
        {segments.length === 0 ? <div className="wa-lists-empty"><Users size={18} /><span>Aún no tienes listas personalizadas. Crea una para agrupar clientes frecuentes, empresas o promociones.</span><button type="button" onClick={openNewSegment}>Crear mi primera lista</button></div> : <div className="wa-lists-grid">{segments.map(segment => <article className="wa-list-card" key={segment.id}><div className="wa-list-card-top"><span className="wa-list-card-icon"><Users size={16} /></span><div><h3>{segment.name}</h3><p>{segment.description || 'Lista personalizada de clientes'}</p></div></div><div className="wa-list-card-meta"><strong>{segment.customerIds.length}</strong><span>clientes seleccionados</span></div><div className="wa-list-card-actions"><button type="button" onClick={() => openAudienceModal(segment.name, segment.description || 'Clientes de esta lista de difusión.', customers.filter(customer => segment.customerIds.includes(customer.id)))}><Users size={14} /> Ver clientes</button><button type="button" aria-label={`Editar ${segment.name}`} onClick={() => openEditSegment(segment)}><Pencil size={14} /></button><button type="button" aria-label={`Eliminar ${segment.name}`} onClick={() => handleDeleteSegment(segment)}><Trash2 size={14} /></button></div></article>)}</div>}
      </section>

      <main className="wa-studio">
        <div className="wa-side-stack">
          <section className="wa-panel wa-automations">
            <header className="wa-panel-header">
              <span className="wa-panel-icon"><Bot size={19} /></span>
              <div><span className="wa-eyebrow">Siempre activas</span><h2>Automatizaciones</h2><p>Mensajes listos para usar.</p></div>
              <button type="button" className="wa-inline-create" onClick={openNewTemplate}><Plus size={14} /> Nueva plantilla</button>
            </header>

            <div className="wa-template-grid">
              {templates.map(template => <article className="wa-template" key={template.id}>
                <header><span className="wa-template-icon"><Bot size={17} /></span><span className="wa-template-badge">{template.scheduleLabel || (template.isActive ? 'Activa' : 'Pausada')}</span></header>
                <div><small>{template.category}</small><h3>{template.name}</h3><p>{template.description || 'Plantilla editable para campañas y mensajes de Full China.'}</p></div>
                <blockquote>{template.message}</blockquote>
                <footer><button className="wa-template-action wa-template-action--edit" type="button" onClick={() => openEditTemplate(template)}><Pencil size={13} /> Editar</button><button className="wa-template-action wa-template-action--delete" type="button" onClick={() => removeTemplate(template)}><Trash2 size={13} /> Eliminar</button></footer>
              </article>)}
              {templates.length === 0 && <div className="wa-empty"><strong>No hay plantillas todavía</strong><p>Crea la primera plantilla para comenzar.</p></div>}
            </div>
          </section>

          <section className="wa-panel wa-history">
            <header className="wa-panel-header">
              <span className="wa-panel-icon wa-panel-icon--history"><MessageSquare size={19} /></span>
              <div><span className="wa-eyebrow">Seguimiento</span><h2>Historial de envíos</h2><p>Toca uno para ver el detalle.</p></div>
              <span className="wa-count">{messages.length} recientes</span>
            </header>

            {messages.length === 0 ? (
              <div className="wa-empty"><span><Send size={22} /></span><div><strong>Aún no hay mensajes</strong><p>Aquí verás tus envíos.</p></div></div>
            ) : (
              <div className="wa-table-wrap"><table className="wa-table"><thead><tr><th>Cliente</th><th>Teléfono</th><th>Tipo</th><th>Fecha</th><th>Estado</th></tr></thead><tbody>
                {visibleMessages.map(msg => <tr key={msg.id} className="wa-history-row" tabIndex={0} title="Ver detalle del mensaje" onClick={() => setMessageDetail(msg)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setMessageDetail(msg) } }}><td data-label="Cliente"><strong>{msg.customerName}</strong></td><td data-label="Teléfono">{msg.phone}</td><td data-label="Tipo"><span className="wa-type">{historyTypeLabel(msg.templateType)}</span></td><td data-label="Fecha">{formatMessageDate(msg.sentAt)}</td><td data-label="Estado"><span className={`wa-status wa-status--${msg.status}`}><CheckCircle2 size={12} />{statusLabel(msg.status)}</span></td></tr>)}
              </tbody></table><div className="wa-modal-pagination wa-history-pagination"><span>Mostrando {(historyPage - 1) * MODAL_PAGE_SIZE + 1}–{Math.min(historyPage * MODAL_PAGE_SIZE, messages.length)} de {messages.length}</span><div><button type="button" aria-label="Página anterior" disabled={historyPage === 1} onClick={() => setHistoryPage(page => page - 1)}><ChevronLeft size={15} /></button><strong>Página {historyPage} de {historyPageCount}</strong><button type="button" aria-label="Página siguiente" disabled={historyPage === historyPageCount} onClick={() => setHistoryPage(page => page + 1)}><ChevronRight size={15} /></button></div></div></div>
            )}
          </section>
        </div>

        <aside className="wa-panel wa-composer">
          <header className="wa-panel-header">
            <span className="wa-panel-icon wa-panel-icon--send"><Send size={19} /></span>
            <div><span className="wa-eyebrow">Campaña manual</span><h2>Crear mensaje</h2><p>Elige público y mensaje.</p></div>
          </header>

          {sentNotice && <div className="wa-notice" role="status"><CheckCircle2 size={16} /><span>{sentNotice}</span></div>}
          {minutesUntilCampaignCutoff() === null && <div className="wa-detail-error" role="alert"><TriangleAlert size={16} /><div><strong>Fuera de horario</strong><p>Las campañas solo se envían de 8:00 a. m. a 10:00 p. m. (hora de Caracas). Si envías ahora, el bot las cancelará. Prográmalas para mañana después de las 8:00 a. m.</p></div></div>}
          <form onSubmit={handleSendMessage} className="wa-compose-form">
            <div className="wa-audience-switch" role="tablist" aria-label="Tipo de público">
              <button type="button" role="tab" aria-selected={audienceMode === 'segment'} className={audienceMode === 'segment' ? 'active' : ''} onClick={() => setAudienceMode('segment')}><Users size={15} /> Segmento</button>
              <button type="button" role="tab" aria-selected={audienceMode === 'recipient'} className={audienceMode === 'recipient' ? 'active' : ''} onClick={() => setAudienceMode('recipient')}><UserRound size={15} /> Destinatario</button>
            </div>

            {audienceMode === 'segment' ? <label><span>Lista de difusión</span><StyledSelect value={selectedSegment} onChange={e => setSelectedSegment(e.target.value)}>
              <option value="birthday">Cumpleañeros de hoy ({birthdayCustomers.length})</option>
              <option value="loyal">Clientes fieles / VIP ({loyalCustomers.length})</option>
              <option value="inactive">Clientes inactivos ({inactiveCustomers.length})</option>
              <option value="all">Todos los clientes ({customers.length})</option>
              {segments.map(segment => <option key={segment.id} value={segment.id}>{segment.name} ({segment.customerIds.length})</option>)}
            </StyledSelect><small className="wa-audience-hint">{currentSegmentCustomers.filter(customer => customer.phone.trim()).length} clientes con WhatsApp disponible</small></label> : <label><span>Destinatario</span><StyledSelect value={targetCustomer} onChange={e => setTargetCustomer(e.target.value)}>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.phone || 'sin teléfono'}) · {c.totalVisits} visitas</option>)}
            </StyledSelect></label>}

            <label><span>Usar una promoción</span><StyledSelect value={selectedPromotionId} onChange={e => applyPromotion(e.target.value)}>
              <option value="">{promotions.length ? 'Elegir promoción…' : 'No hay promociones activas'}</option>
              {promotions.map(promotion => <option key={promotion.id} value={promotion.id}>{[promotion.icon, promotion.title].filter(Boolean).join(' ')}{promotion.price ? ` · ${promotion.price}` : ''}</option>)}
            </StyledSelect><small className="wa-audience-hint">Llena el mensaje con la promoción; puedes editarlo antes de enviar.</small></label>

            <label className="wa-message-field"><span>Mensaje <small>{customMsg.length} caracteres</small></span><textarea rows={5} value={customMsg} onChange={e => setCustomMsg(e.target.value)} /></label>

            <div className="wa-attachment-field">
              <span className="wa-attachment-label">Adjunto <small>Foto, video o PDF · máx. 16 MB</small></span>
              {attachment ? (
                <div className="wa-attachment-card">
                  {attachmentPreview && attachmentKind === 'image' && <img src={attachmentPreview} alt="Vista previa del adjunto" />}
                  {attachmentPreview && attachmentKind === 'video' && <video src={attachmentPreview} muted playsInline controls />}
                  {attachmentKind === 'document' && <span className="wa-attachment-doc"><FileText size={22} /></span>}
                  <div className="wa-attachment-info"><strong>{attachment.name}</strong><small>{attachmentKind === 'image' ? 'Foto' : attachmentKind === 'video' ? 'Video' : 'Documento'} · {(attachment.size / (1024 * 1024)).toFixed(1)} MB · el mensaje va como pie</small></div>
                  <button type="button" className="wa-attachment-remove" onClick={clearAttachment} aria-label="Quitar adjunto"><X size={16} /></button>
                </div>
              ) : (
                <button type="button" className="wa-attachment-add" onClick={() => attachmentInputRef.current?.click()}><Paperclip size={16} /><span>Adjuntar foto, video o PDF</span></button>
              )}
              <input ref={attachmentInputRef} type="file" accept={WHATSAPP_MEDIA_ACCEPT} hidden data-testid="wa-attachment-input" onChange={event => { pickAttachment(event.target.files?.[0] ?? null); event.target.value = '' }} />
            </div>

            {hasQueued ? (
              <button type="button" className="wa-stop-button" onClick={handleStopSending} disabled={stopping}><Square size={15} /><span>{stopping ? 'Deteniendo…' : `Detener envío (${queuedCount} en cola)`}</span></button>
            ) : (
              <button type="submit" className="wa-send-button"><Send size={16} /><span>Enviar ahora</span></button>
            )}
            <p className="wa-compose-hint">Salen cada ~10 s, solo a quien tiene teléfono.</p>
          </form>
        </aside>
      </main>

      {editingTemplate && createPortal(<div className="wa-modal-backdrop" role="presentation" onClick={() => setEditingTemplate(null)}><section className="wa-standard-modal wa-segment-modal wa-template-modal" role="dialog" aria-modal="true" aria-labelledby="wa-template-title" onClick={event => event.stopPropagation()}>
        <header className="wa-segment-modal-header"><div><span className="wa-eyebrow">Plantillas</span><h2 id="wa-template-title">{editingTemplate.id ? 'Editar plantilla' : 'Nueva plantilla'}</h2><p>Edita el contenido del mensaje.</p></div><button type="button" className="wa-modal-close" aria-label="Cerrar" onClick={() => setEditingTemplate(null)}><X size={18} /></button></header>
        <form onSubmit={saveTemplate} className="wa-segment-form">
          <label><span>Nombre</span><input value={editingTemplate.name} onChange={event => setEditingTemplate({ ...editingTemplate, name: event.target.value })} maxLength={100} placeholder="Ej. Promoción de viernes" required /></label>
          <label><span>Categoría</span><input value={editingTemplate.category} onChange={event => setEditingTemplate({ ...editingTemplate, category: event.target.value })} maxLength={60} placeholder="Promoción, cumpleaños, post-compra..." required /></label>
          <label><span>Descripción <small>Opcional</small></span><input value={editingTemplate.description ?? ''} onChange={event => setEditingTemplate({ ...editingTemplate, description: event.target.value })} maxLength={180} /></label>
          <div className="wa-schedule-field"><span className="wa-field-label">Programación <small>Opcional</small></span><div className="wa-schedule-mode"><StyledSelect value={scheduleMode} onChange={event => setScheduleMode(event.target.value as typeof scheduleMode)} aria-label="Tipo de programación"><option value="none">Sin programación</option><option value="time">A una hora fija</option><option value="delay">Después de un evento</option><option value="date">En una fecha</option></StyledSelect>{scheduleMode === 'time' && <label className="wa-schedule-control"><Clock3 size={15} /><input type="time" value={scheduleTime} onChange={event => setScheduleTime(event.target.value)} aria-label="Hora de envío" /></label>}{scheduleMode === 'delay' && <label className="wa-schedule-control wa-delay-control"><Timer size={15} /><input type="number" min="1" value={scheduleAmount} onChange={event => setScheduleAmount(event.target.value)} aria-label="Cantidad de demora" /><StyledSelect value={scheduleUnit} onChange={event => setScheduleUnit(event.target.value as typeof scheduleUnit)} aria-label="Unidad de demora"><option>minutos</option><option>horas</option><option>días</option></StyledSelect></label>}{scheduleMode === 'date' && <label className="wa-schedule-control"><CalendarDays size={15} /><DateField calendar value={scheduleDate} onChange={setScheduleDate} placeholder="Fecha de envío" showCalendarIcon={false} /></label>}</div></div>
          <label className="wa-message-field"><span>Mensaje <small>{editingTemplate.message.length} caracteres</small></span><textarea ref={templateMessageRef} rows={1} value={editingTemplate.message} onChange={event => setEditingTemplate({ ...editingTemplate, message: event.target.value })} placeholder="Usa [Nombre] para personalizar" required /></label>
          <label className="wa-template-active-toggle"><input type="checkbox" checked={editingTemplate.isActive} onChange={event => setEditingTemplate({ ...editingTemplate, isActive: event.target.checked })} /><span className="wa-toggle-track" aria-hidden="true"><span /></span><span><strong>Plantilla activa</strong><small>Disponible para automatizaciones</small></span></label>
          <div className="wa-segment-form-actions"><button type="button" className="wa-cancel-button" onClick={() => setEditingTemplate(null)}>Cancelar</button><button type="submit" className="wa-send-button">Guardar plantilla</button></div>
        </form>
      </section></div>, document.body)}

      {audienceModal && createPortal(<div className="wa-modal-backdrop" role="presentation" onClick={() => setAudienceModal(null)}><section className="wa-standard-modal wa-audience-modal" role="dialog" aria-modal="true" aria-labelledby="wa-audience-title" onClick={event => event.stopPropagation()}><header className="wa-segment-modal-header"><div><span className="wa-eyebrow">Lista de clientes</span><h2 id="wa-audience-title">{audienceModal.title}</h2><p>{audienceModal.subtitle} · {audienceModal.customers.length} clientes</p></div><button type="button" className="wa-modal-close" aria-label="Cerrar" onClick={() => setAudienceModal(null)}><X size={18} /></button></header>{audienceModal.customers.length === 0 ? <div className="wa-audience-empty">No hay clientes en esta lista todavía.</div> : <><div className="wa-audience-list">{visibleAudienceCustomers.map(customer => <div className="wa-audience-row" key={customer.id}><span className="wa-member-avatar">{customer.name.slice(0, 1).toUpperCase()}</span><div><strong>{customer.name}</strong><small>{customer.phone || 'Sin teléfono'} · {customer.totalVisits} visitas</small></div><span className={customer.phone ? 'wa-phone-ready' : 'wa-phone-missing'}>{customer.phone ? 'WhatsApp listo' : 'Sin teléfono'}</span></div>)}</div><div className="wa-modal-pagination"><span>Mostrando {(audiencePage - 1) * MODAL_PAGE_SIZE + 1}–{Math.min(audiencePage * MODAL_PAGE_SIZE, audienceModal.customers.length)} de {audienceModal.customers.length}</span><div><button type="button" aria-label="Página anterior" disabled={audiencePage === 1} onClick={() => setAudiencePage(page => page - 1)}><ChevronLeft size={15} /></button><strong>Página {audiencePage} de {audiencePageCount}</strong><button type="button" aria-label="Página siguiente" disabled={audiencePage === audiencePageCount} onClick={() => setAudiencePage(page => page + 1)}><ChevronRight size={15} /></button></div></div></>}</section></div>, document.body)}

      {showSegmentModal && createPortal(<div className="wa-modal-backdrop" role="presentation" onClick={() => !segmentSaving && setShowSegmentModal(false)}>
        <section className="wa-standard-modal wa-segment-modal" role="dialog" aria-modal="true" aria-labelledby="wa-segment-title" onClick={event => event.stopPropagation()}>
          <header className="wa-segment-modal-header"><div><span className="wa-eyebrow">Audiencias</span><h2 id="wa-segment-title">{editingSegmentId ? 'Editar segmento' : 'Crear segmento'}</h2><p>Elige los clientes de la lista.</p></div><button type="button" className="wa-modal-close" aria-label="Cerrar" onClick={() => setShowSegmentModal(false)}><X size={18} /></button></header>
          <form onSubmit={handleSaveSegment} className="wa-segment-form">
            <label><span>Nombre del segmento</span><input value={segmentName} onChange={event => setSegmentName(event.target.value)} maxLength={80} placeholder="Ej. Clientes de cumpleaños" required /></label>
            <label><span>Descripción <small>Opcional</small></span><input value={segmentDescription} onChange={event => setSegmentDescription(event.target.value)} maxLength={160} placeholder="Para explicar cuándo usar esta lista" /></label>
            <div className="wa-member-picker"><div className="wa-member-picker-head"><span>Clientes de la lista <strong>{segmentCustomerIds.length}</strong></span><input value={segmentSearch} onChange={event => setSegmentSearch(event.target.value)} placeholder="Buscar cliente..." aria-label="Buscar cliente" /></div><div className="wa-member-list">{visibleSegmentCustomers.map(customer => <label key={customer.id} className="wa-member-row"><input type="checkbox" checked={segmentCustomerIds.includes(customer.id)} onChange={event => setSegmentCustomerIds(prev => event.target.checked ? [...prev, customer.id] : prev.filter(id => id !== customer.id))} /><span className="wa-member-avatar">{customer.name.slice(0, 1).toUpperCase()}</span><span className="wa-member-copy"><strong>{customer.name}</strong><small>{customer.phone || 'Sin teléfono'}</small></span></label>)}{visibleSegmentCustomers.length === 0 && <div className="wa-audience-empty">No se encontraron clientes.</div>}</div><div className="wa-modal-pagination"><span>{filteredSegmentCustomers.length === 0 ? 'Sin resultados' : `Mostrando ${(segmentPage - 1) * MODAL_PAGE_SIZE + 1}–${Math.min(segmentPage * MODAL_PAGE_SIZE, filteredSegmentCustomers.length)} de ${filteredSegmentCustomers.length}`}</span><div><button type="button" aria-label="Página anterior" disabled={segmentPage === 1} onClick={() => setSegmentPage(page => page - 1)}><ChevronLeft size={15} /></button><strong>Página {segmentPage} de {segmentPageCount}</strong><button type="button" aria-label="Página siguiente" disabled={segmentPage === segmentPageCount} onClick={() => setSegmentPage(page => page + 1)}><ChevronRight size={15} /></button></div></div></div>
            <div className="wa-segment-form-actions"><button type="button" className="wa-cancel-button" onClick={() => setShowSegmentModal(false)}>Cancelar</button><button type="submit" className="wa-send-button" disabled={segmentSaving || !segmentName.trim() || segmentCustomerIds.length === 0}>{segmentSaving ? 'Guardando…' : editingSegmentId ? 'Guardar cambios' : 'Crear segmento'}</button></div>
          </form>
        </section>
      </div>, document.body)}

      {confirmCount > 0 && createPortal(<div className="wa-modal-backdrop" role="presentation" onClick={() => { if (!sendingNow) setConfirmCount(0) }}>
        <section className="wa-standard-modal wa-segment-modal" role="dialog" aria-modal="true" aria-labelledby="wa-confirm-title" onClick={event => event.stopPropagation()}>
          <header className="wa-segment-modal-header"><div><span className="wa-eyebrow">Campaña manual</span><h2 id="wa-confirm-title">¿Enviar ahora?</h2><p>Los mensajes salen uno a uno.</p></div><button type="button" className="wa-modal-close" aria-label="Cerrar" disabled={sendingNow} onClick={() => setConfirmCount(0)}><X size={18} /></button></header>
          <div className="wa-segment-form">
            <div className="wa-confirm-body">
              <p>Se enviarán <strong>{confirmCount} mensaje{confirmCount === 1 ? '' : 's'}</strong> con ~10 s de separación entre cada uno (unos {estimatedMinutes(confirmCount)} min en total) desde el WhatsApp de Full China.</p>
              {attachment && <p className="wa-detail-note">Cada mensaje lleva el adjunto <strong>{attachment.name}</strong>; se sube al confirmar.</p>}
              {(() => {
                const left = minutesUntilCampaignCutoff()
                if (left === null) return <p className="wa-detail-note"><strong>Atención:</strong> es horario nocturno y el bot cancelará esta campaña. Envíala después de las 8:00 a. m.</p>
                if (estimatedMinutes(confirmCount) > left) return <p className="wa-detail-note"><strong>Atención:</strong> la campaña tardaría más de lo que falta para las 10:00 p. m. Los mensajes que no alcancen a salir se cancelarán automáticamente.</p>
                return null
              })()}
              <p>Solo llegará a clientes con teléfono registrado. Si el mensaje incluye <code>[Nombre]</code>, se reemplaza por el nombre de cada cliente.</p>
            </div>
            <div className="wa-segment-form-actions">
              <button type="button" className="wa-cancel-button" onClick={() => setConfirmCount(0)} disabled={sendingNow}>Cancelar</button>
              <button type="button" className="wa-send-button" onClick={confirmSend} disabled={sendingNow}>{sendingNow ? 'Encolando…' : 'Sí, enviar ahora'}</button>
            </div>
          </div>
        </section>
      </div>, document.body)}

      {messageDetail && createPortal(<div className="wa-modal-backdrop" role="presentation" onClick={() => setMessageDetail(null)}>
        <section className="wa-standard-modal wa-segment-modal" role="dialog" aria-modal="true" aria-labelledby="wa-detail-title" onClick={event => event.stopPropagation()}>
          <header className="wa-segment-modal-header">
            <div><span className="wa-eyebrow">Detalle del envío</span><h2 id="wa-detail-title">{messageDetail.customerName}</h2><p>{messageDetail.phone || 'Sin teléfono'} · {formatMessageDate(messageDetail.sentAt)}</p></div>
            <button type="button" className="wa-modal-close" aria-label="Cerrar" onClick={() => setMessageDetail(null)}><X size={18} /></button>
          </header>
          <div className="wa-segment-form">
            <div className="wa-detail-status">
              <span className={`wa-status wa-status--${messageDetail.status}`}><CheckCircle2 size={13} />{statusLabel(messageDetail.status)}</span>
              <span className="wa-type">{messageDetail.templateType}</span>
            </div>
            <div className="wa-detail-message">{messageDetail.message}</div>
            {messageDetail.status === 'failed' && (
              <div className="wa-detail-error"><TriangleAlert size={16} /><div><strong>El envío falló</strong><p>{messageDetail.errorMessage || 'WhatsApp rechazó el envío: el número no existe o no está activo en WhatsApp.'}</p></div></div>
            )}
            {messageDetail.status === 'queued' && <p className="wa-detail-note">Pendiente: el bot lo enviará cuando le toque en la cola (un mensaje cada ~10 s).</p>}
            {messageDetail.status === 'sent' && <p className="wa-detail-note">Enviado desde el WhatsApp de Full China el {formatMessageDate(messageDetail.sentAt)}.</p>}
            {messageDetail.status === 'cancelled' && <p className="wa-detail-note">{messageDetail.errorMessage || 'Cancelado antes de enviarse porque se detuvo el envío.'}</p>}
            {messageDetail.phone.trim() && <a className="wa-detail-link" href={waLink(messageDetail.phone)} target="_blank" rel="noreferrer">Abrir chat en WhatsApp</a>}
          </div>
        </section>
      </div>, document.body)}
    </div>
  )
}
