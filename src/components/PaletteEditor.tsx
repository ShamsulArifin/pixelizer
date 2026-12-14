import { useState } from 'react'
import { Button } from './Controls'
import type { Palette } from '../types'

export function PaletteEditor({ palette, onSave, onClose }: {
  palette: Palette | null
  onSave: (palette: Palette) => void
  onClose: () => void
}) {
  const [name, setName] = useState(palette?.name ?? 'My Palette')
  const [colors, setColors] = useState<string[]>(palette?.colors ?? ['#000000', '#ffffff'])
  const [draft, setDraft] = useState('#ffffff')

  const add = () => setColors([...colors, draft])
  const remove = (index: number) => setColors(colors.filter((_, i) => i !== index))
  const change = (index: number, value: string) =>
    setColors(colors.map((c, i) => (i === index ? value.toLowerCase() : c)))

  const importHex = async (files: FileList | null) => {
    if (!files?.length) return
    const text = await files[0].text()
    const parsed = text.split(/\r?\n/).map((line) => line.trim().replace(/^#/, ''))
      .filter((line) => /^[0-9a-fA-F]{6}$/.test(line)).map((line) => `#${line.toLowerCase()}`)
    if (parsed.length) setColors(parsed)
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Palette Editor</h2>
          <button className="modal-close" onClick={onClose} type="button">×</button>
        </div>
        <label className="control">
          <span className="control-head"><span>Name</span></span>
          <input className="text-field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="editor-colors">
          {colors.map((color, i) => (
            <div className="editor-color" key={i}>
              <input type="color" value={color} onChange={(e) => change(i, e.target.value)} />
              <input className="hex-field" value={color}
                onChange={(e) => change(i, e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)} />
              <button type="button" className="remove-btn" onClick={() => remove(i)}>×</button>
            </div>
          ))}
        </div>
        <div className="button-row">
          <input type="color" value={draft} onChange={(e) => setDraft(e.target.value)} className="draft-color" />
          <Button onClick={add}>Add color</Button>
          <Button onClick={() => document.getElementById('editor-hex')?.click()}>Import .hex</Button>
          <input id="editor-hex" hidden type="file" accept=".hex,.txt" onChange={(e) => importHex(e.target.files)} />
        </div>
        <div className="modal-footer">
          <Button variant="primary" onClick={() => {
            if (name.trim() && colors.length) {
              onSave({ name: name.trim(), colors, favorite: palette?.favorite ?? false })
              onClose()
            }
          }}>Save palette</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
