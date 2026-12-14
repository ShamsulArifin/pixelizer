import { useMemo, useState } from 'react'
import { Button, Slider } from './Controls'
import type { Palette } from '../types'

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
    else if (max === g) h = ((b - r) / d + 2) / 6
    else h = ((r - g) / d + 4) / 6
  }
  return [h, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 1) + 1) % 1
  s = Math.max(0, Math.min(1, s))
  l = Math.max(0, Math.min(1, l))
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function RecolorModal({ palette, onSave, onClose }: {
  palette: Palette | null
  onSave: (palette: Palette) => void
  onClose: () => void
}) {
  const [name, setName] = useState(`${palette?.name ?? 'palette'}_recolor`)
  const [hue, setHue] = useState(0)
  const [saturation, setSaturation] = useState(1)
  const [brightness, setBrightness] = useState(0)

  const colors = useMemo(() => (palette?.colors ?? []).map((hex) => {
    const [h, s, l] = hexToHsl(hex)
    return hslToHex(h + hue / 360, s * saturation, l + brightness)
  }), [palette, hue, saturation, brightness])

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Recolor Settings</h2>
          <button className="modal-close" onClick={onClose} type="button">×</button>
        </div>
        <Slider label="Hue Shift" value={hue} min={-180} max={180} step={1} onChange={setHue} />
        <Slider label="Saturation" value={saturation} min={0} max={2} step={0.01} onChange={setSaturation} />
        <Slider label="Brightness" value={brightness} min={-0.5} max={0.5} step={0.01} onChange={setBrightness} />
        <label className="control">
          <span className="control-head"><span>Palette Name</span></span>
          <input className="text-field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="recolor-preview">
          {colors.map((color, i) => <i key={i} style={{ background: color }} title={color} />)}
        </div>
        <div className="modal-footer">
          <Button variant="primary" onClick={() => {
            if (colors.length) {
              onSave({ name: name.trim() || 'recolor', colors, favorite: false })
              onClose()
            }
          }}>Apply Recolor</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
