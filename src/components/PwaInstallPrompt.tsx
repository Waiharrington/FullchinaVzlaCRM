import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, Download, X } from 'lucide-react'
import { clearInstallPrompt, getInstallPrompt, subscribeInstallPrompt } from '../lib/installPrompt'
import { getInstallGuide } from '../lib/installGuide'
import './PwaInstallPrompt.css'

const PHONE_QUERY = '(max-width: 767px) and (pointer: coarse)'

function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}

/** Un toque instala si el teléfono lo permite; si no, muestra los pasos de ese teléfono. */
export function PwaInstallPrompt() {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches)
  const [installed, setInstalled] = useState(isStandaloneApp)
  const [showGuide, setShowGuide] = useState(false)
  const [copied, setCopied] = useState(false)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const installPrompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt)

  useEffect(() => {
    const phone = window.matchMedia(PHONE_QUERY)
    const update = () => setIsPhone(phone.matches)
    phone.addEventListener('change', update)
    return () => phone.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!isPhone) return setTarget(null)
    const findHeader = () => {
      const header = document.querySelector<HTMLElement>('.public-top-bar')
      if (header) setTarget(header)
      return Boolean(header)
    }
    if (findHeader()) return
    const observer = new MutationObserver(() => { if (findHeader()) observer.disconnect() })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [isPhone])

  useEffect(() => {
    const markInstalled = () => setInstalled(true)
    const check = () => { if (isStandaloneApp()) markInstalled() }
    window.addEventListener('appinstalled', markInstalled)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('appinstalled', markInstalled)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const install = async () => {
    if (!installPrompt) return setShowGuide(true)

    // Al llegar desde otra ruta el navegador puede seguir atado a otro manifiesto:
    // se recarga la entrada del cliente antes de pedir la instalación.
    const manifest = document.getElementById('pwa-manifest') as HTMLLinkElement | null
    const manifestPath = manifest ? new URL(manifest.href, window.location.href).pathname : ''
    if (document.documentElement.dataset.pwaEntry !== 'cliente' || manifestPath !== '/manifest-cliente.webmanifest') {
      window.location.assign('/pedir')
      return
    }

    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    clearInstallPrompt()
    if (outcome === 'accepted') setInstalled(true)
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/pedir`)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  if (!isPhone || installed) return null

  if (!showGuide) {
    if (!target) return null
    return createPortal(
      <button className="pwa-install-shortcut" type="button" onClick={() => void install()} aria-label="Instalar Full China">
        <Download size={16} aria-hidden="true" />
        <span>Instalar</span>
      </button>,
      target,
    )
  }

  const guide = getInstallGuide(navigator.userAgent, navigator.maxTouchPoints)

  return (
    <aside className="pwa-install-prompt" aria-label="Cómo instalar Full China">
      <header>
        <img src="/icons/customer-pwa-icon.png" alt="" />
        <strong>{guide.title}</strong>
        <button className="pwa-install-prompt__close" type="button" aria-label="Cerrar" onClick={() => setShowGuide(false)}><X size={18} aria-hidden="true" /></button>
      </header>
      <ol>
        {guide.steps.map(({ text, Icon }, index) => (
          <li key={text}><b>{index + 1}</b><span>{text}</span><Icon size={22} aria-hidden="true" /></li>
        ))}
      </ol>
      {guide.canCopyLink && (
        <button className="pwa-install-prompt__copy" type="button" onClick={() => void copyLink()}>
          {copied ? <><Check size={17} aria-hidden="true" /> Enlace copiado</> : <><Copy size={17} aria-hidden="true" /> Copiar enlace</>}
        </button>
      )}
    </aside>
  )
}
