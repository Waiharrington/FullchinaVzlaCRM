import { useEffect, useState } from 'react'
import { MessageCircle, ReceiptText } from 'lucide-react'
import { getCustomers } from '../lib/dataService'
import { creditReminderLink, type AlertDetail as AlertDetailData } from '../lib/alertDetails'
import './AlertDetail.css'

const ROWS_SHOWN = 8

interface AlertDetailProps {
  summary: string
  detail: AlertDetailData
  resolved: boolean
  canOpen: (path: string) => boolean
  onOpen: (path: string, state?: unknown) => void
}

export function AlertDetail({ summary, detail, resolved, canOpen, onOpen }: AlertDetailProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [phones, setPhones] = useState<Map<string, string> | null>(null)
  const needsPhones = detail.groups.some(group => group.rows.some(row => row.customer))

  useEffect(() => {
    if (!needsPhones) return
    let cancelled = false
    void Promise.resolve()
      .then(() => getCustomers())
      .then(customers => {
        if (!cancelled) setPhones(new Map(customers.map(customer => [customer.id, customer.phone])))
      })
      // Sin teléfonos la lista sigue sirviendo; solo no aparece el botón de WhatsApp.
      .catch(error => console.error('No se pudieron cargar los teléfonos:', error))
    return () => { cancelled = true }
  }, [needsPhones])

  return (
    <div className="db-alert-detail">
      <p className="db-alert-detail-summary">{resolved ? 'Esta alerta ya se resolvió.' : summary}</p>
      {!resolved && detail.groups.map(group => {
        const rows = expanded.has(group.title) ? group.rows : group.rows.slice(0, ROWS_SHOWN)
        return (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {rows.map(row => {
                const whatsapp = row.customer?.id ? creditReminderLink(phones?.get(row.customer.id) ?? '', row.customer.name, row.customer.balance) : null
                const canOpenOrder = Boolean(row.orderId) && canOpen('/comandas')
                return (
                  <li key={row.id}>
                    <span className="db-alert-detail-copy">
                      <strong>{row.title}</strong>
                      {row.meta && <small>{row.meta}</small>}
                    </span>
                    {row.value && <b>{row.value}</b>}
                    {(canOpenOrder || whatsapp) && (
                      <span className="db-alert-detail-tools">
                        {canOpenOrder && <button type="button" onClick={() => onOpen('/comandas', { openOrderId: row.orderId })} aria-label={`Ver comanda de ${row.title}`}><ReceiptText size={15} aria-hidden="true" /> Ver comanda</button>}
                        {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Escribir por WhatsApp a ${row.title}`}><MessageCircle size={15} aria-hidden="true" /> WhatsApp</a>}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            {group.rows.length > rows.length && (
              <button type="button" className="db-alert-detail-more" onClick={() => setExpanded(previous => new Set(previous).add(group.title))}>
                Ver los {group.rows.length - rows.length} restantes
              </button>
            )}
          </section>
        )
      })}
      <div className="db-alert-detail-actions">
        {detail.actions.filter(action => canOpen(action.path)).map(action => (
          <button type="button" key={action.path} onClick={() => onOpen(action.path)}>{action.label}</button>
        ))}
      </div>
    </div>
  )
}
