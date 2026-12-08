// Sonidos de los avisos, hechos con Web Audio (sin archivos).
export type ToastSound = 'success' | 'money' | 'error' | 'info'

const NOTES: Record<ToastSound, number[]> = {
  success: [660, 990],
  money: [880, 1175, 1568],
  error: [440, 294],
  info: [1046],
}

let context: AudioContext | null = null

function getContext() {
  const Audio = window.AudioContext
  if (!Audio) return null
  context ??= new Audio()
  if (context.state === 'suspended') void context.resume().catch(() => undefined)
  return context
}

// El navegador solo deja sonar después de un primer toque.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { getContext() }, { once: true, passive: true })
}

export function playToastSound(kind: ToastSound) {
  try {
    const audio = getContext()
    if (!audio || audio.state !== 'running') return
    NOTES[kind].forEach((frequency, index) => {
      const start = audio.currentTime + index * 0.09
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.2)
    })
  } catch {
    // Sin sonido el aviso se ve igual.
  }
}
