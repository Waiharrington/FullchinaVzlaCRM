import { afterEach, describe, expect, it, vi } from 'vitest'
import { OFFLINE_MESSAGE, UNREACHABLE_MESSAGE, passwordErrorMessage, pinErrorMessage } from './loginErrors'

describe('avisos del inicio de sesión', () => {
  afterEach(() => vi.restoreAllMocks())

  it('sin internet no culpa al PIN ni a la contraseña', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(pinErrorMessage({ name: 'FunctionsFetchError' })).toBe(OFFLINE_MESSAGE)
    expect(passwordErrorMessage({ message: 'Failed to fetch' })).toBe(OFFLINE_MESSAGE)
  })

  it('avisa cuando hay red pero el servidor no responde', () => {
    expect(pinErrorMessage({ name: 'FunctionsFetchError' })).toBe(UNREACHABLE_MESSAGE)
    expect(passwordErrorMessage({ name: 'AuthRetryableFetchError' })).toBe(UNREACHABLE_MESSAGE)
  })

  it('solo dice PIN incorrecto cuando el servidor lo rechaza', () => {
    expect(pinErrorMessage({ name: 'FunctionsHttpError' }, 'invalid_pin')).toBe('PIN incorrecto.')
    expect(pinErrorMessage({ name: 'FunctionsHttpError' }, 'login_unavailable')).not.toMatch(/incorrecto/)
    expect(pinErrorMessage(null)).not.toMatch(/incorrecto/)
  })

  it('distingue credenciales malas de otros fallos', () => {
    expect(passwordErrorMessage({ code: 'invalid_credentials' })).toBe('Correo o contraseña incorrectos.')
    expect(passwordErrorMessage({ status: 500, message: 'boom' })).not.toMatch(/incorrect/)
  })
})
