import { useState, useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthContext } from './auth-context'
import type { User } from './auth-context'
import { connectionProblemMessage, isOffline, OFFLINE_MESSAGE, passwordErrorMessage, pinErrorMessage } from '../lib/loginErrors'
import { startDataChangeFeed, stopDataChangeFeed, subscribeToDataChanges, supabase } from '../lib/supabase'

type Role = 'owner' | 'manager' | 'cashier'
interface Profile { role: Role; fullName: string; allowedModules: string[] | null }

async function queryUserProfile(userId: string): Promise<{ profile: Profile | null; failure: unknown }> {
  if (!supabase) return { profile: null, failure: null }
  const { data, error } = await supabase
    .from('profiles')
    .select('role,full_name,is_active,allowed_modules')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data?.is_active || !['owner', 'manager', 'cashier'].includes(data.role)) return { profile: null, failure: error }
  return {
    profile: {
      role: data.role as Role,
      fullName: String(data.full_name ?? ''),
      allowedModules: (data.allowed_modules as string[] | null) ?? null,
    },
    failure: null,
  }
}

async function fetchUserProfile(userId: string): Promise<Profile | null> {
  return (await queryUserProfile(userId)).profile
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [session, setSession] = useState<import('@supabase/supabase-js').Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const [splashDone, setSplashDone] = useState(false)

  useEffect(() => {
    const sb = supabase
    if (!sb) {
      setLoading(false)
      return
    }

    sb.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      setSession(currentSession)
      if (currentSession?.user) {
        const profile = await fetchUserProfile(currentSession.user.id)
        if (profile) {
          setUser({ id: currentSession.user.id, email: currentSession.user.email || '', fullName: profile.fullName, role: profile.role, allowedModules: profile.allowedModules })
          startDataChangeFeed(currentSession.user.id)
        } else {
          setSession(null)
          setUser(null)
          void sb.auth.signOut({ scope: 'local' })
        }
      }
      setLoading(false)
    })

    const { data: { subscription } } = sb.auth.onAuthStateChange(
      async (_event, currentSession) => {
        setSession(currentSession)
        if (currentSession?.user) {
          const profile = await fetchUserProfile(currentSession.user.id)
          if (profile) {
            setUser({ id: currentSession.user.id, email: currentSession.user.email || '', fullName: profile.fullName, role: profile.role, allowedModules: profile.allowedModules })
            startDataChangeFeed(currentSession.user.id)
          } else {
            setSession(null)
            setUser(null)
            stopDataChangeFeed()
            void sb.auth.signOut({ scope: 'local' })
          }
        } else {
          setUser(null)
          stopDataChangeFeed()
        }
      }
    )

    return () => {
      subscription.unsubscribe()
      stopDataChangeFeed()
    }
  }, [])

  useEffect(() => {
    const userId = session?.user.id
    if (!userId || !supabase) return
    let active = true
    let requestVersion = 0
    const unsubscribe = subscribeToDataChanges(table => {
      if (table !== 'profiles' && table !== '*') return
      const version = ++requestVersion
      void fetchUserProfile(userId).then(profile => {
        if (!active || version !== requestVersion) return
        if (!profile) {
          setUser(null)
          setSession(null)
          void supabase!.auth.signOut({ scope: 'local' })
          return
        }
        setUser(current => current?.id === userId ? {
          ...current,
          email: session.user.email || current.email,
          fullName: profile.fullName,
          role: profile.role,
          allowedModules: profile.allowedModules,
        } : current)
      }).catch(() => undefined)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [session?.user.email, session?.user.id])

  const signIn = async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase no está configurado (revisa el .env).' }

    if (isOffline()) return { error: OFFLINE_MESSAGE }

    // Prepara una nueva transición de entrada. En /login el splash no se
    // renderiza; aparecerá cuando la sesión redirija al área protegida.
    setSplashDone(false)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: passwordErrorMessage(error) }
    const { profile, failure } = data.user ? await queryUserProfile(data.user.id) : { profile: null, failure: null }
    if (!profile) {
      const connection = failure ? connectionProblemMessage(failure) : null
      await supabase.auth.signOut({ scope: 'local' })
      return { error: connection ?? 'Este usuario no está autorizado para FullChinaVzla.' }
    }
    setUser({ id: data.user.id, email: data.user.email || email, fullName: profile.fullName, role: profile.role, allowedModules: profile.allowedModules })
    return {}
  }

  const signInWithPin = async (pin: string) => {
    if (!supabase) return { error: 'Supabase no está configurado (revisa el .env).' }

    if (isOffline()) return { error: OFFLINE_MESSAGE }

    setSplashDone(false)
    const { data: pinData, error: pinError } = await supabase.functions.invoke('pin-login', {
      body: { pin },
    })

    if (pinError || !pinData?.token_hash || !pinData?.email) {
      const context = await pinError?.context?.json?.().catch(() => null)
      return { error: pinErrorMessage(pinError, context?.error) }
    }

    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: pinData.token_hash,
      type: 'magiclink',
    })
    if (error || !data.user) return { error: connectionProblemMessage(error) ?? 'No se pudo iniciar sesión con el PIN.' }

    const { profile, failure } = await queryUserProfile(data.user.id)
    if (!profile) {
      const connection = failure ? connectionProblemMessage(failure) : null
      await supabase.auth.signOut({ scope: 'local' })
      return { error: connection ?? 'Este usuario no está autorizado para FullChinaVzla.' }
    }

    setUser({ id: data.user.id, email: data.user.email || pinData.email, fullName: profile.fullName, role: profile.role, allowedModules: profile.allowedModules })
    return {}
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <AuthContext.Provider value={{ session, user, loading, signIn, signInWithPin, signOut, splashDone, setSplashDone }}>
      {children}
    </AuthContext.Provider>
  )
}
