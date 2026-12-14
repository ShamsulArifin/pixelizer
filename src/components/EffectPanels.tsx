import { useMemo, useState } from 'react'
import { Button, NumberField, Section, Slider, Toggle } from './Controls'
import type { DitherMode, Palette, Settings } from '../types'

interface Props {
  side: 'left' | 'right'
  simple: boolean
  t: (text: string) => string
  onRecolor: () => void
  settings: Settings
  patch: (patch: Partial<Settings>) => void
  palettes: Palette[]
  selected: string | null
  onSelect: (name: string) => void
  onToggleFavorite: (name: string) => void
  onEdit: () => void
  onImport: (files: FileList | null) => void
  onApply: () => void
}

const percent = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`

export function EffectPanels(props: Props) {
  const { settings, patch } = props
  const [query, setQuery] = useState('')
  const [favOnly, setFavOnly] = useState(false)
  const [showFavorites, setShowFavorites] = useState(true)
  const [paletteView, setPaletteView] = useState<'list' | 'grid'>('grid')
  const left = props.side === 'left'

  const current = useMemo(
    () => props.palettes.find((p) => p.name === props.selected) ?? null,
    [props.palettes, props.selected],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return props.palettes.filter((p) => (!favOnly || p.favorite) && (!q || p.name.includes(q)))
  }, [props.palettes, query, favOnly])

  return (
    <>
      {left && (
        <>
          <Section title={props.t('Pixelation Settings')}>
            <Slider label="Pixel Size" value={settings.pixelSize} min={1} max={32} step={1}
              onChange={(v) => patch({ pixelSize: v })} hint="Size of each pixel block" />
            <Slider label="Pixelization Strength" value={settings.pixelizationForce} min={0} max={1} step={0.01}
              format={percent} onChange={(v) => patch({ pixelizationForce: v })} />
            <NumberField label="Max Texture Size" value={settings.maxTextureSize} min={8} max={4096}
              onChange={(v) => patch({ maxTextureSize: v })} />
          </Section>

          <Section title={props.t('Palette Settings')}>
            <Toggle label={props.t('Color palette on')} checked={settings.paletteOn}
              onChange={(v) => patch({ paletteOn: v })} />
            <Slider label="Palette Impact" value={settings.paletteImpact} min={0} max={1} step={0.01}
              format={percent} onChange={(v) => patch({ paletteImpact: v })} />
            <div className="palette-tools">
              <input className="search" placeholder="Search palettes…" value={query}
                onChange={(e) => setQuery(e.target.value)} />
              <div className="palette-tool-row">
                <label className="mini-check">
                  <input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} />
                  Favorites
                </label>
                <div className="segmented tiny">
                  <button type="button" className={paletteView === 'grid' ? 'active' : ''}
                    onClick={() => setPaletteView('grid')}>Grid</button>
                  <button type="button" className={paletteView === 'list' ? 'active' : ''}
                    onClick={() => setPaletteView('list')}>List</button>
                </div>
              </div>
            </div>
            <div className={paletteView === 'grid' ? 'palette-grid' : 'palette-list'}>
              {filtered.map((p) => (
                paletteView === 'grid' ? (
                  <button key={p.name} type="button" title={p.name}
                    className={`palette-tile ${props.selected === p.name ? 'selected' : ''}`}
                    onClick={() => props.onSelect(p.name)}
                    onDoubleClick={() => props.onToggleFavorite(p.name)}>
                    <span className="palette-dots">
                      {p.colors.slice(0, 8).map((c, i) => <i key={i} style={{ background: c }} />)}
                    </span>
                    <span className="palette-name">{p.name}</span>
                  </button>
                ) : (
                  <div key={p.name} className={`palette-row ${props.selected === p.name ? 'selected' : ''}`}>
                    <button className="star" type="button" title="Toggle favorite"
                      onClick={() => props.onToggleFavorite(p.name)}>{p.favorite ? '★' : '☆'}</button>
                    <button className="palette-pick" type="button" onClick={() => props.onSelect(p.name)}>
                      <span className="palette-dots">
                        {p.colors.slice(0, 8).map((c, i) => <i key={i} style={{ background: c }} />)}
                      </span>
                      <span className="palette-name">{p.name}</span>
                      <span className="palette-count">{p.colors.length}</span>
                    </button>
                  </div>
                )
              ))}
              {filtered.length === 0 && <div className="empty-note">No palettes found</div>}
            </div>
            {current && (
              <div className="current-palette">
                <div className="current-palette-head">
                  <span>{current.name} · {current.colors.length} colors</span>
                  <label className="mini-check">
                    <input type="checkbox" checked={showFavorites}
                      onChange={(e) => setShowFavorites(e.target.checked)} /> Swatches
                  </label>
                </div>
                {showFavorites && (
                  <div className="swatch-grid">
                    {current.colors.map((c, i) => <i key={i} style={{ background: c }} title={c} />)}
                  </div>
                )}
              </div>
            )}
            <div className="button-row">
              <Button onClick={props.onEdit}>Edit palette</Button>
              <Button onClick={props.onRecolor}>Recolor</Button>
              <Button onClick={() => document.getElementById('palette-import')?.click()}>Import .hex/.pal</Button>
            </div>
            <input id="palette-import" type="file" accept=".hex,.txt,.pal" multiple hidden
              onChange={(e) => props.onImport(e.target.files)} />
          </Section>

          <Section title={props.t('Dithering')}>
            <div className="segmented">
              {(['none', 'bayer4', 'bayer8', 'floyd'] as DitherMode[]).map((mode) => (
                <button key={mode} type="button"
                  className={settings.ditherMode === mode ? 'active' : ''}
                  onClick={() => patch({ ditherMode: mode })}>
                  {mode === 'none' ? 'Off' : mode === 'floyd' ? 'Diffusion' : `Bayer ${mode.slice(5)}`}
                </button>
              ))}
            </div>
            <Slider label="Dithering Strength" value={settings.ditherStrength} min={0} max={1} step={0.01}
              format={percent} onChange={(v) => patch({ ditherStrength: v })} />
            <Toggle label={props.t('Apply dither on blend')} checked={settings.ditherOnBlend}
              onChange={(v) => patch({ ditherOnBlend: v })}
              hint="Keep dithering when the palette is blended with the original" />
          </Section>

          {!props.simple && <Section title={props.t('Preview Settings')}>
            <Toggle label="Retro preview" checked={settings.psxMode}
              onChange={(v) => patch({ psxMode: v })} />
            <Slider label="Frame Pixel Size" value={settings.previewScale} min={1} max={8} step={1}
              onChange={(v) => patch({ previewScale: v })} />
            <Slider label="Frame Dither" value={settings.frameDither} min={0} max={1} step={0.01}
              format={percent} onChange={(v) => patch({ frameDither: v })} />
            <Toggle label={props.t('Bake look into texture')} checked={settings.bakePreview}
              onChange={(v) => patch({ bakePreview: v })} />
          </Section>}
        </>
      )}

      {!left && (
        <>
          {!props.simple && (<>
          <Section title={props.t('Color Settings')}>
            <Slider label="Brightness" value={settings.brightness} min={-1} max={1} step={0.01}
              format={signed} onChange={(v) => patch({ brightness: v })} />
            <Slider label="Exposure" value={settings.exposure} min={-2} max={2} step={0.01}
              format={signed} onChange={(v) => patch({ exposure: v })} />
            <Slider label="Contrast" value={settings.contrast} min={-1} max={1} step={0.01}
              format={signed} onChange={(v) => patch({ contrast: v })} />
            <Slider label="Saturation" value={settings.saturation} min={-1} max={1} step={0.01}
              format={signed} onChange={(v) => patch({ saturation: v })} />
            <label className="control">
              <span className="control-head"><span>Color Tint</span>
                <span className="control-value">{settings.colorTint}</span></span>
              <input className="color-field" type="color" value={settings.colorTint}
                onChange={(e) => patch({ colorTint: e.target.value })} />
            </label>
          </Section>

          <Section title={props.t('Blur Settings')}>
            <Slider label="Blur Radius" value={settings.blurRadius} min={0} max={8} step={1}
              onChange={(v) => patch({ blurRadius: v })} />
          </Section>
          </>)}

          <Section title={props.t('Auto Update')}>
            <Toggle label={props.t('Auto update')} checked={settings.autoUpdate}
              onChange={(v) => patch({ autoUpdate: v })} />
            <div className="button-row">
              <Button variant="primary" onClick={props.onApply}>{props.t('Apply Modifications')}</Button>
            </div>
            <div className="button-row">
              <Button onClick={() => patch({ pixelizationForce: settings.pixelizationForce > 0 ? 0 : 1 })}>
                {settings.pixelizationForce > 0 ? 'Disable Pixelation' : 'Apply Pixelation'}
              </Button>
              {!props.simple && <Button onClick={() => patch({
                saturation: settings.saturation === 0 && settings.colorTint === '#ffffff' ? 0.35 : 0,
                colorTint: settings.saturation === 0 && settings.colorTint === '#ffffff' ? '#ffd9a0' : '#ffffff',
              })}>Saturation &amp; Tint</Button>}
            </div>
          </Section>
        </>
      )}
    </>
  )
}
