import { useEffect, useRef } from 'react'
import { startWebAnalytics, trackWebEvent } from '../../lib/webAnalytics'
import type { CheckoutStep, DesktopTab } from '../../lib/publicMenuTypes'

interface UseWebAnalyticsArgs {
  currentTab: DesktopTab
  cartOpen: boolean
  step: CheckoutStep
  cart: Array<{ productName: string; quantity: number }>
  viewedProduct: string | null
  orderType: 'takeaway' | 'delivery'
  errors: string[]
  search: string
  resultCount: number
  loading: boolean
  storeClosedNotice: boolean
}

/** Observa el estado de /pedir y registra los pasos, sin intervenir en la compra. */
export function useWebAnalytics({ currentTab, cartOpen, step, cart, viewedProduct, orderType, errors, search, resultCount, loading, storeClosedNotice }: UseWebAnalyticsArgs) {
  // Debe ir primero: abre la visita antes de que los demás efectos registren.
  useEffect(() => startWebAnalytics(), [])

  useEffect(() => { trackWebEvent('tab', currentTab) }, [currentTab])

  useEffect(() => {
    if (!cartOpen) return
    trackWebEvent('step', step)
    if (step === 'sent') trackWebEvent('order_sent', orderType)
    // orderType no cambia una vez enviado el pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartOpen, step])

  useEffect(() => { if (viewedProduct) trackWebEvent('product_view', viewedProduct) }, [viewedProduct])

  const quantities = useRef<Map<string, number> | null>(null)
  useEffect(() => {
    const next = new Map<string, number>()
    for (const item of cart) next.set(item.productName, (next.get(item.productName) ?? 0) + item.quantity)
    const previous = quantities.current
    // El primer valor es el carrito guardado de una visita anterior.
    if (previous) {
      for (const [name, quantity] of next) if (quantity > (previous.get(name) ?? 0)) trackWebEvent('add_to_cart', name)
    }
    quantities.current = next
  }, [cart])

  const shownErrors = useRef(new Set<string>())
  const errorKey = errors.filter(Boolean).join('\n')
  useEffect(() => {
    const active = new Set(errorKey ? errorKey.split('\n') : [])
    for (const message of active) {
      // Los números se ocultan para no guardar teléfonos ni cédulas.
      if (!shownErrors.current.has(message)) trackWebEvent('error', `${cartOpen ? step : currentTab}: ${message.replace(/\d{5,}/g, '#')}`)
    }
    shownErrors.current = active
    // Solo interesa el momento en que aparece el mensaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorKey])

  useEffect(() => {
    const term = search.trim().toLowerCase().replace(/\d{5,}/g, '#')
    if (loading || term.length < 3 || resultCount > 0) return
    const timer = window.setTimeout(() => trackWebEvent('search_empty', term.slice(0, 60)), 1500)
    return () => window.clearTimeout(timer)
  }, [search, resultCount, loading])

  useEffect(() => { if (storeClosedNotice) trackWebEvent('store_closed') }, [storeClosedNotice])
}
