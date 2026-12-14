import { useState, type CSSProperties } from 'react'
import { Button, Section } from './Controls'
import type { TextureSlotInfo } from '../types'

export function MaterialPanel({ slots, selected, rigInfo, onSelect, onLoadModel, onAddImages, onClear,
  onRemove, onSeparate, onAssign, t }: {
  slots: TextureSlotInfo[]
  selected: string | null
  rigInfo: { skinned: number; bones: number; clips: number }
  t: (text: string) => string
  onSelect: (id: string) => void
  onLoadModel: (files: FileList | null) => void
  onAddImages: (files: FileList | null) => void
  onClear: () => void
  onRemove: (id: string) => void
  onSeparate: () => void
  onAssign: (files: FileList | null) => void
}) {
  return (
    <div className="material-panel">
      <div className="panel-heading">
        <h2>{t('Materials')}</h2>
        <span className="badge">{slots.length}</span>
      </div>
      {rigInfo.skinned > 0 && (
        <div className="rig-info">
          Rig: {rigInfo.skinned} skinned {rigInfo.skinned === 1 ? 'mesh' : 'meshes'} · {rigInfo.bones} bones · {rigInfo.clips} clips
        </div>
      )}
      <div className="button-row wrap">
        <Button variant="primary" onClick={() => document.getElementById('model-import')?.click()}>{t('Load Model')}</Button>
        <Button onClick={() => document.getElementById('folder-import')?.click()} title="Load a whole model folder with its .bin and textures">Load Folder</Button>
        <Button onClick={() => document.getElementById('image-import')?.click()}>{t('Load Textures')}</Button>
      </div>
      <div className="button-row wrap">
        <Button onClick={() => document.getElementById('assign-import')?.click()} disabled={!selected}>{t('Assign Texture')}</Button>
        <Button onClick={onSeparate} title="Give each mesh its own material copy">{t('Separate')}</Button>
        <Button onClick={onClear} variant="danger" title="Reset to the sample scene">{t('Reset')}</Button>
      </div>
      <input id="model-import" hidden type="file" multiple
        accept=".glb,.gltf,.fbx,.obj,.mtl,.usd,.usda,.usdc,.usdz,.stl,.bin,.png,.jpg,.jpeg,.bmp,.gif,.webp"
        onChange={(e) => onLoadModel(e.target.files)} />
      <input id="folder-import" hidden type="file" multiple
        {...{ webkitdirectory: '', directory: '' }}
        onChange={(e) => onLoadModel(e.target.files)} />
      <input id="image-import" hidden type="file" multiple accept="image/*"
        onChange={(e) => onAddImages(e.target.files)} />
      <input id="assign-import" hidden type="file" accept="image/*"
        onChange={(e) => { onAssign(e.target.files); e.target.value = '' }} />
      <div className="material-list">
        {slots.map((slot) => (
          <div key={slot.id} className={`material-item ${selected === slot.id ? 'selected' : ''}`}>
            <button type="button" className="material-pick" onClick={() => onSelect(slot.id)}>
              <img src={slot.thumbnail} alt="" />
              <span className="material-meta">
                <span className="material-name">{slot.materialName}</span>
                <span className="material-slot">{slot.placeholder ? 'NO TEXTURE — ASSIGN' : `${slot.slotLabel} · ${slot.width}×${slot.height}`}</span>
              </span>
            </button>
            <button type="button" className="material-remove" title="Remove material"
              onClick={() => onRemove(slot.id)}>×</button>
          </div>
        ))}
        {slots.length === 0 && <div className="empty-note">No materials loaded</div>}
      </div>
    </div>
  )
}

export function ThemePanel({ names, active, slots, colors, onSelect, onColorChange, onSave, onImport, t, simple }: {
  names: string[]
  active: string
  slots: string[]
  colors: string[]
  onSelect: (name: string) => void
  onColorChange: (index: number, color: string) => void
  onSave: (name: string) => void
  onImport: (files: FileList | null) => void
  t: (text: string) => string
  simple: boolean
}) {
  const [name, setName] = useState('custom')
  return (
    <>
      <Section title={t('Theme')}>
        <div className="theme-grid">
          {names.map((theme) => (
            <button key={theme} type="button"
              className={`theme-chip ${active === theme ? 'active' : ''}`}
              onClick={() => onSelect(theme)}>{theme}</button>
          ))}
        </div>
        <div className="button-row">
          <Button onClick={() => document.getElementById('theme-import')?.click()}>Import .txt</Button>
        </div>
        <input id="theme-import" hidden type="file" accept=".txt" multiple
          onChange={(e) => onImport(e.target.files)} />
      </Section>
      {!simple && <Section title={t('Theme Editor')} defaultOpen={false}>
        <div className="theme-editor">
          {slots.map((slot, i) => (
            <label className="theme-row" key={slot}>
              <input type="color" value={colors[i] ?? '#ffffff'}
                onChange={(e) => onColorChange(i, e.target.value)} />
              <span>{slot}</span>
              <code>{colors[i]}</code>
            </label>
          ))}
        </div>
        <div className="button-row">
          <input className="text-field" value={name} onChange={(e) => setName(e.target.value)} />
          <Button variant="primary" onClick={() => onSave(name)}>Save</Button>
        </div>
      </Section>}
    </>
  )
}

export function BackgroundPanel({ exposure, onLoad, onClear, onExposure }: {
  exposure: number
  onLoad: (file: File | undefined) => void
  onClear: () => void
  onExposure: (value: number) => void
}) {
  return (
    <Section title="Background / Skybox" defaultOpen={false}>
      <div className="button-row">
        <Button onClick={() => document.getElementById('skybox-import')?.click()}>Load Image</Button>
        <Button onClick={onClear}>Clear</Button>
      </div>
      <input id="skybox-import" hidden type="file" accept="image/*"
        onChange={(e) => { onLoad(e.target.files?.[0]); e.target.value = '' }} />
      <label className="control">
        <span className="control-head"><span>Exposure</span><span className="control-value">{exposure.toFixed(2)}</span></span>
        <input type="range" min={0} max={3} step={0.01} value={exposure}
          style={{ '--fill': `${(exposure / 3) * 100}%` } as CSSProperties}
          onChange={(e) => onExposure(Number(e.target.value))} />
      </label>
    </Section>
  )
}

export function HelpPanel() {
  return (
    <Section title="How to use" defaultOpen={false}>
      <div className="help-text">
        <p>Load a model (GLB/glTF, FBX, OBJ+MTL, USD/USDZ or STL) or add loose texture images. Select a material on the left, then tune the effects on the right — changes appear live on the model.</p>
        <p><strong>Unreal export tip:</strong> use <em>glTF Exporter</em> with <em>Bake Material Inputs</em> enabled and export as <code>.glb</code>. This keeps textures self-contained. FBX/OBJ often lose material-graph textures — use <em>+ Texture</em> to attach PNGs manually.</p>
        <p><strong>Skeletal meshes:</strong> FBX and GLB characters load with their rigs and render in bind pose; textures can be edited and exported normally. GLB/glTF model export keeps the skeleton and animation clips; OBJ/USDZ are disabled for rigged models.</p>
        <p>Export the current texture as PNG, or export all processed textures as a ZIP. Everything runs locally in your browser.</p>
        <p><strong>Camera:</strong> drag to orbit · scroll to zoom · right-drag to pan · use the toolbar to roll or toggle perspective.</p>
      </div>
    </Section>
  )
}
