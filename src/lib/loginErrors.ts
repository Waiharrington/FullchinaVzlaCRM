// Traduce cada fallo del inicio de sesión a su causa real.
export const OFFLINE_MESSAGE = 'No tienes conexión a internet. Revisa tu conexión e inténtalo de nuevo.'
export const UNREACHABLE_MESSAGE = 'No pudimos conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.'

type AuthFailure = { name?: string; message?: string; code?: string; status?: number } | null | undefined

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** Devuelve el aviso de conexión que corresponde, o `null` si el fallo no es de red. */
export function connectionProblemMessage(failure?: unknown): string | null {
  if (isOffline()) return OFFLINE_MESSAGE
  const { name = '', message = '' } = (failure ?? {}) as NonNullable<AuthFailure>
  if (name === 'FunctionsFetchError' || name === 'FunctionsRelayError' || name === 'AuthRetryableFetchError'
    || /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out/i.test(message)) {
    return UNREACHABLE_MESSAGE
  }
  return null
}

/** `serverCode` es el campo `error` que responde la función `pin-login`. */
export function pinErrorMessage(failure: unknown, serverCode?: string): string {
  if (serverCode === 'invalid_pin') return 'PIN incorrecto.'
  if (serverCode === 'temporarily_locked') return 'Demasiados intentos. Espera 15 minutos antes de volver a intentar.'
  return connectionProblemMessage(failure) ?? 'El acceso por PIN no está disponible en este momento.'
}

export function passwordErrorMessage(failure: AuthFailure): string {
  const connection = connectionProblemMessage(failure)
  if (connection) return connection
  if (failure?.code === 'invalid_credentials' || /invalid login credentials/i.test(failure?.message ?? '')) return 'Correo o contraseña incorrectos.'
  if (failure?.status === 429) return 'Demasiados intentos. Espera unos minutos antes de volver a intentar.'
  return 'No pudimos iniciar sesión. Inténtalo de nuevo en unos segundos.'
}
