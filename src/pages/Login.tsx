import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/auth-context'
import { ShieldCheck, User, Lock, Eye, EyeOff, ArrowRight, Grid3X3 } from 'lucide-react'
import Toast from '../components/Toast'
import './Login.css'
import './LoginV2.css'

const CAROUSEL_IMAGES = [
  '/optimized/login-carousel/slide1.webp',
  '/optimized/login-carousel/slide2.webp',
  '/optimized/login-carousel/slide3.webp',
  '/optimized/login-carousel/slide4.webp',
  '/optimized/login-carousel/slide5.webp',
  '/optimized/login-carousel/slide8.webp'
];
const CAROUSEL_INTERVAL_MS = 2000

const CAROUSEL_SETTINGS = [
  {
    "posY": 38,
    "posX": 51,
    "zoom": 1.09,
    "maskRight": 83
  },
  {
    "posY": 25,
    "posX": 48,
    "zoom": 2.35,
    "maskRight": 61
  },
  {
    "posY": 6,
    "posX": 47,
    "zoom": 3.17,
    "maskRight": 56
  },
  {
    "posY": 50,
    "posX": 50,
    "zoom": 1,
    "maskRight": 86
  },
  {
    "posY": 0,
    "posX": 41,
    "zoom": 3.15,
    "maskRight": 56
  },
  {
    "posY": 50,
    "posX": 50,
    "zoom": 1,
    "maskRight": 86
  }
];

const MOBILE_CAROUSEL_SETTINGS = [
  {
    "posX": 83,
    "posY": 100,
    "zoom": 1
  },
  {
    "posX": 63,
    "posY": 100,
    "zoom": 1
  },
  {
    "posX": 50,
    "posY": 65,
    "zoom": 1
  },
  {
    "posX": 50,
    "posY": 88,
    "zoom": 1.18
  },
  {
    "posX": 50,
    "posY": 89,
    "zoom": 1
  },
  {
    "posX": 50,
    "posY": 78,
    "zoom": 1.04
  }
];

export function Login({ authInitializing = false }: { authInitializing?: boolean }) {
  const { signIn, signInWithPin } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)


  const [isPinMode, setIsPinMode] = useState(false)
  const [pin, setPin] = useState('')
  const [currentSlide, setCurrentSlide] = useState(0)
  const [carouselTransitionReady, setCarouselTransitionReady] = useState(false)
  const carouselSettings = CAROUSEL_SETTINGS
  const mobileSettings = MOBILE_CAROUSEL_SETTINGS
  const [isTabletViewport, setIsTabletViewport] = useState(false)
  const [isMobileViewport, setIsMobileViewport] = useState(window.innerWidth <= 679)
  const formRef = useRef<HTMLFormElement>(null)
  const didSetTabletDefault = useRef(false)

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth <= 679)
    }
    window.addEventListener('resize', handleResize)
    // Inicializar valores al montar
    handleResize()
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      setCarouselTransitionReady(true)
      setCurrentSlide((prev) => (prev + 1) % CAROUSEL_IMAGES.length);
    }, CAROUSEL_INTERVAL_MS)
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const nextImage = new Image()
    nextImage.src = CAROUSEL_IMAGES[(currentSlide + 1) % CAROUSEL_IMAGES.length]
  }, [currentSlide])

  // Tablets en el mostrador funcionan como terminal de caja: PIN es el modo por defecto.
  // Solo aplica en vertical; en horizontal la tablet usa el diseño de escritorio.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 680px) and (max-width: 1200px) and (orientation: portrait)')
    const update = () => setIsTabletViewport(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (isTabletViewport && !didSetTabletDefault.current) {
      setIsPinMode(true)
      didSetTabletDefault.current = true
    }
  }, [isTabletViewport])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (authInitializing) return
    setError('')
    if (isPinMode && pin.length < 4) {
      setError('El PIN debe tener al menos 4 caracteres.')
      return
    }
    setLoading(true)

    if (isPinMode) {
      const result = await signInWithPin(pin)
      if (result.error) {
        setError(result.error)
        setPin('')
      }
      setLoading(false)
      return
    }

    const result = await signIn(email, password)
    if (result.error) setError(result.error)
    setLoading(false)
  }

  return (
    <div className="login-page">
      
      {/* Mobile/Tablet Header Carousel */}
      <div className="login-carousel">
        {CAROUSEL_IMAGES.map((src, index) => (
          <img 
            key={src}
            src={src} 
            alt="Full China Food"
            loading={index === 0 ? 'eager' : 'lazy'}
            fetchPriority={index === 0 ? 'high' : 'low'}
            decoding="async"
            className={`carousel-img ${index === currentSlide ? 'active' : ''}`}
            style={isMobileViewport ? {
              objectPosition: `${mobileSettings[index]?.posX ?? 50}% ${mobileSettings[index]?.posY ?? 50}%`,
              transform: `scale(${mobileSettings[index]?.zoom ?? 1})`,
              transformOrigin: index === 3 ? 'center bottom' : 'center center'
            } : {
              objectPosition: 'center'
            }}
          />
        ))}
        <div className="carousel-overlay"></div>
      </div>

      {/* Desktop Premium Layers */}
      <div className="desktop-layers">
        <div className="desktop-bg-layer" style={{ backgroundImage: 'url(/optimized/root/fondo-login.webp)' }}></div>
        
        {/* Left Carousel for Desktop */}
        <div className="desktop-carousel-layer">
          {CAROUSEL_IMAGES.map((src, index) => (
            <img 
              key={src}
              src={src} 
              alt="Full China Food"
              loading={index === 0 ? 'eager' : 'lazy'}
              fetchPriority={index === 0 ? 'high' : 'low'}
              decoding="async"
              className={`desktop-carousel-img ${index === currentSlide ? 'active' : ''}`}
              data-transition-ready={carouselTransitionReady ? 'true' : undefined}
              style={{
                objectFit: index === 3 || index === 5 ? 'cover' : 'contain',
                objectPosition: index === 3 ? 'center 76%' : index === 5 ? 'center 72%' : 'center',
                transform: `translate(${(carouselSettings[index]?.posX ?? 50) - 50}%, ${(carouselSettings[index]?.posY ?? 50) - 50}%) scale(${carouselSettings[index]?.zoom ?? 1})`,
                WebkitMaskImage: `linear-gradient(to right, black ${carouselSettings[index]?.maskRight ?? 100}%, transparent ${(carouselSettings[index]?.maskRight ?? 100) + 10}%)`,
                maskImage: `linear-gradient(to right, black ${carouselSettings[index]?.maskRight ?? 100}%, transparent ${(carouselSettings[index]?.maskRight ?? 100) + 10}%)`
              }}
            />
          ))}
        </div>

        {/* Screen-wide gradients */}
        <div className="desktop-carousel-gradient"></div>
        <div className="desktop-carousel-bottom-gradient"></div>

        {/* Bottom food image */}
        <div className="desktop-bottom-layer">
          <img src="/optimized/root/foto-comida.webp" alt="Platos Full China" className="desktop-food-img" loading="lazy" decoding="async" />
        </div>
      </div>

      <div className="login-layout">
        
        {/* LEFT COLUMN: Branding */}
        <div className="login-left">
          <div className="login-left-top">
            <img src="/optimized/root/logo.webp" alt="Full China" className="login-main-logo" decoding="async" />
          </div>
          
          <div className="login-left-bottom">
            <div className="login-hero-text">
              <h2>El auténtico sabor</h2>
              <h2><span className="text-highlight">chino</span> sobre ruedas</h2>
            </div>
            
            <p className="login-description">
              Gestiona tu negocio, controla tus ventas y haz crecer Full China cada día.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: Login Card */}
        <div className="login-right">
          <div className={`login-card animate-fade-in ${isPinMode ? 'pin-active' : ''}`}>
            {/* Logo */}
            <div className="card-logo-wrapper">
              <img src="/optimized/root/logo.webp" alt="Full China" className="card-logo-img" decoding="async" />
            </div>

            <div className="login-header">
              <h1 className="login-title">¡Bienvenido!</h1>
              <p className="login-subtitle">Inicia sesión para continuar</p>
            </div>

            <form onSubmit={handleSubmit} className="login-form" ref={formRef}>
              <div className="form-sections-container">
                {/* PIN MODE SECTION */}
                <div className={`form-section ${isPinMode ? 'active' : 'inactive-left'}`}>
                  <div className="field-group">
                    <label htmlFor="pin">PIN de acceso (mínimo 4 caracteres)</label>
                    <div className="input-wrapper">
                      <Grid3X3 className="input-icon" size={18} />
                      <input
                        id="pin"
                        type="password"
                        inputMode="text"
                        pattern="[0-9*#]{4,}"
                        placeholder="••••"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/[^0-9*#]/g, ''))}
                        minLength={4}
                        style={{ fontSize: '1.5rem', letterSpacing: '0.5rem', textAlign: 'center' }}
                        required={isPinMode}
                        disabled={!isPinMode}
                        readOnly={isTabletViewport}
                      />
                    </div>
                  </div>

                  <div className="pin-keypad">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                      <button
                        type="button"
                        key={digit}
                        className="keypad-btn"
                        onClick={() => setPin((p) => p + digit)}
                      >
                        {digit}
                      </button>
                    ))}
                    <button type="button" className="keypad-btn" onClick={() => setPin((p) => p + '*')}>*</button>
                    <button
                      type="button"
                      className="keypad-btn"
                      onClick={() => setPin((p) => p + '0')}
                    >
                      0
                    </button>
                    <button type="button" className="keypad-btn" onClick={() => setPin((p) => p + '#')}>#</button>
                    <button
                      type="button"
                      className="keypad-btn keypad-clear"
                      onClick={() => setPin('')}
                    >
                      Borrar
                    </button>
                    <button
                      type="button"
                      className="keypad-btn keypad-back"
                      onClick={() => setPin((p) => p.slice(0, -1))}
                      aria-label="Borrar último dígito"
                    >
                      ⌫
                    </button>
                  </div>
                </div>

                {/* EMAIL MODE SECTION */}
                <div className={`form-section ${!isPinMode ? 'active' : 'inactive-right'}`}>
                  <div className="field-group">
                    <label htmlFor="email">Correo electrónico</label>
                    <div className="input-wrapper">
                      <User className="input-icon" size={18} />
                      <input
                        id="email"
                        type="text"
                        placeholder="correo@ejemplo.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required={!isPinMode}
                        disabled={isPinMode}
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label htmlFor="password">Contraseña</label>
                    <div className="input-wrapper">
                      <Lock className="input-icon" size={18} />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required={!isPinMode}
                        disabled={isPinMode}
                      />
                      <button 
                        type="button" 
                        className="icon-btn"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>


              {error && <Toast type="error" message={error} onClose={() => setError('')} />}

              <button type="submit" className="btn-primary" disabled={authInitializing || loading || (isPinMode && pin.length < 4)}>
                {authInitializing ? 'Comprobando sesión...' : loading ? 'Ingresando...' : 'Iniciar sesión'}
                <ArrowRight size={18} />
              </button>

              <div className="divider-row">
                <span className="divider-line"></span>
                <span className="divider-text">o</span>
                <span className="divider-line"></span>
              </div>

              <button 
                type="button" 
                className="btn-secondary" 
                onClick={() => {
                  setIsPinMode(!isPinMode)
                  setError('')
                  setPin('')
                }}
              >
                {isPinMode ? (
                  <>
                    <User size={18} />
                    Ingresar con correo
                  </>
                ) : (
                  <>
                    <Grid3X3 size={18} />
                    Ingresar con PIN
                  </>
                )}
              </button>
            </form>

            <div className="login-footer">
              <ShieldCheck size={16} className="footer-icon" />
              <span>Sistema seguro para Full China</span>
            </div>
          </div>
        </div>

      </div>


    </div>
  )
}
