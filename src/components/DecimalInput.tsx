import { useState, type InputHTMLAttributes } from 'react'
import { normalizeDecimalText } from '../lib/money'

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'>

export interface DecimalInputProps extends NativeProps {
  value: string | number | null | undefined
  /** Recibe el número normalizado con punto decimal ("1.250,5" → "1250.5"). */
  onValueChange: (value: string) => void
}

/**
 * Campo numérico que acepta coma y punto. Muestra exactamente lo que el
 * usuario escribe, pero entrega al formulario el valor con punto decimal,
 * así parseFloat/Number siguen funcionando igual que con type="number".
 */
export function DecimalInput({ value, onValueChange, ...rest }: DecimalInputProps) {
  const external = value == null ? '' : String(value)
  const [display, setDisplay] = useState(external)
  const [lastExternal, setLastExternal] = useState(external)

  // Si el formulario cambia el valor por su cuenta (reset, "Poner resto"),
  // se muestra el nuevo; si es el eco de lo que se escribió, no se toca.
  if (external !== lastExternal) {
    setLastExternal(external)
    if (normalizeDecimalText(display) !== normalizeDecimalText(external)) setDisplay(external)
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete={rest.autoComplete ?? 'off'}
      value={display}
      onChange={(event) => {
        const raw = event.target.value
        setDisplay(raw)
        onValueChange(normalizeDecimalText(raw))
      }}
    />
  )
}

export default DecimalInput
