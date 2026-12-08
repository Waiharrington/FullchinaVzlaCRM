import { act } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { startAppUpdates } from './appUpdate'

afterEach(() => { vi.useRealTimers(); sessionStorage.clear() })

it('el aviso de actualización se va solo, sin tocar la X', async () => {
  vi.useFakeTimers()
  startAppUpdates()
  await act(async () => { window.dispatchEvent(new Event('fullchina:new-version')) })
  expect(document.body.textContent).toContain('Actualizando la app')
  await act(async () => { await vi.advanceTimersByTimeAsync(4500) })
  expect(document.body.textContent).not.toContain('Actualizando la app')
})
