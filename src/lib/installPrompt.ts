/** El navegador avisa una sola vez que se puede instalar, a veces antes de que cargue el botón. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let saved: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const publish = (next: InstallPromptEvent | null) => {
  saved = next
  listeners.forEach(listener => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    publish(event as InstallPromptEvent)
  })
}

export const getInstallPrompt = () => saved
export const clearInstallPrompt = () => publish(null)
export const subscribeInstallPrompt = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
