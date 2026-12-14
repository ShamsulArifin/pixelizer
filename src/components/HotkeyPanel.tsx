import { useEffect, useState } from 'react'
import { Section } from './Controls'
import { eventToCombo, formatCombo, HOTKEY_LABELS, type HotkeyAction } from '../hotkeys'

export function HotkeyPanel({ hotkeys, onChange }: {
  hotkeys: Record<HotkeyAction, string>
  onChange: (action: HotkeyAction, combo: string) => void
}) {
  const [capturing, setCapturing] = useState<HotkeyAction | null>(null)

  useEffect(() => {
    if (!capturing) return
    const handler = (event: KeyboardEvent) => {
      event.preventDefault()
      const combo = eventToCombo(event)
      if (combo) onChange(capturing, combo)
      setCapturing(null)
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [capturing, onChange])

  return (
    <Section title="Hotkeys" defaultOpen={false}>
      <div className="hotkey-list">
        {(Object.keys(HOTKEY_LABELS) as HotkeyAction[]).map((action) => (
          <button key={action} type="button"
            className={`hotkey-row ${capturing === action ? 'active' : ''}`}
            onClick={() => setCapturing(action)}>
            <span>{HOTKEY_LABELS[action]}</span>
            <code>{capturing === action ? '…' : formatCombo(hotkeys[action])}</code>
          </button>
        ))}
      </div>
    </Section>
  )
}
