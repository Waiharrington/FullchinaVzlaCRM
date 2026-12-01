import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DecimalInput } from './DecimalInput'
import { normalizeDecimalText } from '../lib/money'

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return <><DecimalInput aria-label="Monto" value={value} onValueChange={setValue} /><output>{value}</output><button type="button" onClick={() => setValue('99.5')}>Poner resto</button></>
}

describe('normalizeDecimalText', () => {
  it.each([
    ['25,50', '25.50'], ['25.50', '25.50'], ['1.250,50', '1250.50'], ['1,250.50', '1250.50'],
    ['1.250.000', '1250000'], ['12,', '12.'], ['Bs. 1.234,5', '1234.5'], ['-3,5', '-3.5'], ['', ''], ['abc', ''],
  ])('%s → %s', (typed, expected) => {
    expect(normalizeDecimalText(typed)).toBe(expected)
  })
})

describe('DecimalInput', () => {
  it('muestra lo escrito con coma y entrega el valor con punto', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Monto')
    fireEvent.change(input, { target: { value: '1.250,5' } })
    expect(input).toHaveValue('1.250,5')
    expect(screen.getByRole('status')).toHaveTextContent('1250.5')
  })

  it('acepta punto como decimal', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '7.25' } })
    expect(screen.getByRole('status')).toHaveTextContent('7.25')
  })

  it('muestra los cambios que hace el formulario por su cuenta', () => {
    render(<Harness initial="10" />)
    fireEvent.click(screen.getByRole('button', { name: 'Poner resto' }))
    expect(screen.getByLabelText('Monto')).toHaveValue('99.5')
  })
})
