import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SendButton } from './wow'

afterEach(cleanup)

describe('SendButton', () => {
  it('envía una vez al tocarlo', () => {
    const onSend = vi.fn()
    render(<SendButton submitting={false} onSend={onSend} />)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it('queda bloqueado mientras se envía', () => {
    const onSend = vi.fn()
    render(<SendButton submitting onSend={onSend} />)
    const button = screen.getByRole('button', { name: 'Enviando pedido…' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onSend).not.toHaveBeenCalled()
  })
})
