import { useEffect, useState } from 'react'
import './SplashScreen.css'

interface SplashScreenProps {
  onDone: () => void
  minDuration?: number
  /** The splash only exits after both this signal and minDuration are ready. */
  ready?: boolean
}

export function SplashScreen({ onDone, minDuration = 2800, ready = true }: SplashScreenProps) {
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter')
  const [minimumElapsed, setMinimumElapsed] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setMinimumElapsed(true), minDuration)
    return () => clearTimeout(timer)
  }, [minDuration])

  useEffect(() => {
    if (minimumElapsed && ready) setPhase('exit')
  }, [minimumElapsed, ready])

  useEffect(() => {
    if (phase === 'exit') {
      const timer = setTimeout(onDone, 400)
      return () => clearTimeout(timer)
    }
  }, [phase, onDone])

  return (
    <div
      className={`splash-screen ${phase === 'exit' ? 'splash-exit' : ''}`}
      role="status"
      aria-label="Cargando Full China"
    >
      <div className="splash-shutter">
        <span className="splash-glow" aria-hidden="true" />
        <img src="/optimized/root/splash-logo.webp" alt="Full China" className="splash-logo" />
        <p className="splash-note" aria-hidden="true">{phase === 'exit' ? '¡Buen provecho!' : 'Abriendo la ventanilla…'}</p>
        <span className="splash-dots" aria-hidden="true"><i /><i /><i /></span>
      </div>
    </div>
  )
}
