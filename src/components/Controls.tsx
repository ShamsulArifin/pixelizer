import { useState, type CSSProperties, type ReactNode } from 'react'

export function Section({ title, children, defaultOpen = true }: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="section">
      <button className="section-title" onClick={() => setOpen(!open)} type="button">
        <span className={`chevron ${open ? 'open' : ''}`}>▸</span>
        {title}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  )
}

export function Slider({ label, value, min, max, step, onChange, format, hint }: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  format?: (value: number) => string
  hint?: string
}) {
  const percent = ((value - min) / (max - min)) * 100
  return (
    <label className="control" title={hint}>
      <span className="control-head">
        <span>{label}</span>
        <span className="control-value">{format ? format(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${percent}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

export function NumberField({ label, value, min, max, onChange }: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="control">
      <span className="control-head"><span>{label}</span></span>
      <input
        className="number-field"
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (!Number.isNaN(n)) onChange(Math.max(min, Math.min(max, Math.round(n))))
        }}
      />
    </label>
  )
}

export function Toggle({ label, checked, onChange, hint }: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
}) {
  return (
    <label className="toggle-row" title={hint}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" />
    </label>
  )
}

export function Button({ children, onClick, variant = 'normal', title, disabled }: {
  children: ReactNode
  onClick: () => void
  variant?: 'normal' | 'primary' | 'danger'
  title?: string
  disabled?: boolean
}) {
  return (
    <button className={`btn ${variant}`} onClick={onClick} title={title} type="button" disabled={disabled}>
      {children}
    </button>
  )
}
