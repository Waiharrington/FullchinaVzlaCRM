import './NumberStepper.css'
import { DecimalInput } from './DecimalInput'

interface NumberStepperProps {
  value: string
  /** Recibe el valor con punto decimal, aunque el usuario escriba coma. */
  onChange: (value: string) => void
  step?: number
  min?: number
  max?: number
  placeholder?: string
  prefix?: string
  required?: boolean
  disabled?: boolean
  className?: string
  id?: string
  autoFocus?: boolean
  hideControls?: boolean
  /** Obsoleto: todos los campos aceptan coma y punto. */
  allowComma?: boolean
}

export default function NumberStepper({
  value, onChange, placeholder, prefix, required, disabled, className = '', id, autoFocus,
}: NumberStepperProps) {
  return (
    <div className={`num-stepper ${className}`}>
      {prefix && <span className="num-stepper-prefix">{prefix}</span>}
      <DecimalInput
        id={id}
        className="num-stepper-input"
        value={value}
        onValueChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
      />
    </div>
  )
}
