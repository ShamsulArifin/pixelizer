import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import JSZip from 'jszip'
import { CameraBar, ExportBar } from './components/Toolbar'
import { MaterialPanel, HelpPanel, ThemePanel, BackgroundPanel } from './components/SidePanels'
import { EffectPanels } from './components/EffectPanels'
import { TexturePreview } from './components/TexturePreview'
import { PaletteEditor } from './components/PaletteEditor'
import { RecolorModal } from './components/RecolorModal'
import { AnimationPanel } from './components/AnimationPanel'
import { HotkeyPanel } from './components/HotkeyPanel'
import { GuidePanel } from './components/GuidePanel'
import { LANGUAGES, translate, type Lang } from './i18n'
import { DEFAULT_HOTKEYS, eventMatches, type HotkeyAction } from './hotkeys'
import { Processor } from './processing/processor'
import { Viewer3D } from './viewer/Viewer3D'
import { DEFAULT_PALETTE, DEFAULT_SETTINGS, type ModelExportFormat, type Palette, type Settings, type ThemeData, type TextureSlotInfo } from './types'

const CUSTOM_THEMES = 'pixelizer-themes'
const CUSTOM_PALETTES = 'pixelizer-palettes'
const FAVORITES = 'pixelizer-favorites'

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function parseHexLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim().replace(/^#/, ''))
    .filter((line) => /^[0-9a-fA-F]{6}$/.test(line)).map((line) => `#${line.toLowerCase()}`)
}

function parsePalFile(text: string): string[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (/^JASC-PAL/i.test(lines[0] ?? '')) {
    return lines.slice(2).map((line) => line.split(/\s+/).map(Number))
      .filter((parts) => parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n)))
      .map(([r, g, b]) => `#${[r, g, b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`)
  }
  const hex = text.split(/\r?\n/).map((line) => line.trim().replace(/^#/, ''))
    .filter((line) => /^[0-9a-fA-F]{6}$/.test(line)).map((line) => `#${line.toLowerCase()}`)
  if (hex.length) return hex
  const numbers = text.match(/\b\d{1,3}\b/g)?.map(Number) ?? []
  const colors: string[] = []
  for (let i = 0; i + 2 < numbers.length; i += 3) {
    colors.push(`#${[numbers[i], numbers[i + 1], numbers[i + 2]].map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('')}`)
  }
  return colors
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const leftColumnRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer3D | null>(null)
  const processorRef = useRef<Processor | null>(null)
  const timerRef = useRef<number | undefined>(undefined)

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [slots, setSlots] = useState<TextureSlotInfo[]>([])
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [palettes, setPalettes] = useState<Palette[]>([])
  const [selectedPalette, setSelectedPalette] = useState<string | null>(null)
  const [themeData, setThemeData] = useState<ThemeData | null>(null)
  const [customThemes, setCustomThemes] = useState<Record<string, string[]>>(() => readStorage(CUSTOM_THEMES, {}))
  const [activeTheme, setActiveTheme] = useState('default')
  const [themeColors, setThemeColors] = useState<string[]>([])
  const [before, setBefore] = useState(false)
  const [status, setStatus] = useState('Starting…')
  const [editorPalette, setEditorPalette] = useState<Palette | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [modelFormat, setModelFormat] = useState<ModelExportFormat>('glb')
  const [rigInfo, setRigInfo] = useState({ skinned: 0, bones: 0, clips: 0 })
  const [previewVersion, setPreviewVersion] = useState(0)
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('pixelizer-lang') as Lang) || 'en')
  const [hotkeys, setHotkeys] = useState<Record<HotkeyAction, string>>(() => {
    try { return { ...DEFAULT_HOTKEYS, ...JSON.parse(localStorage.getItem('pixelizer-hotkeys') || '{}') } }
    catch { return DEFAULT_HOTKEYS }
  })
  const [backgroundExposure, setBackgroundExposure] = useState(1)
  const [clipNames, setClipNames] = useState<string[]>([])
  const [recolorOpen, setRecolorOpen] = useState(false)
  const [simpleMode, setSimpleMode] = useState(true)
  const [leftWidth, setLeftWidth] = useState(42)
  const [previewHeight, setPreviewHeight] = useState<number | null>(null)

  const t = useCallback((text: string) => translate(lang, text), [lang])

  const startColumnResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const rect = workspaceRef.current?.getBoundingClientRect()
    if (!rect) return
    const move = (e: PointerEvent) => {
      const percent = ((e.clientX - rect.left) / rect.width) * 100
      setLeftWidth(Math.max(25, Math.min(70, percent)))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const startPreviewResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const rect = leftColumnRef.current?.getBoundingClientRect()
    if (!rect) return
    const start = previewHeight ?? event.currentTarget.previousElementSibling?.getBoundingClientRect().height ?? rect.height * 0.6
    const move = (e: PointerEvent) => {
      setPreviewHeight(Math.max(150, Math.min(rect.height - 170, start + e.clientY - event.clientY)))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const refreshSlots = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    const list: TextureSlotInfo[] = viewer.getSlots().map((record) => ({
      id: record.id,
      materialName: record.name,
      slotLabel: record.slot,
      width: record.width,
      height: record.height,
      thumbnail: record.thumb,
      placeholder: Boolean(record.placeholder),
    }))
    setSlots(list)
    setRigInfo(viewer.getRigInfo())
    setClipNames(viewer.getClipNames())
    setSelectedSlot((current) => (current && list.some((s) => s.id === current) ? current : list[0]?.id ?? null))
  }, [])

  const applyTheme = useCallback((name: string) => {
    const colors = themeData?.themes[name] ?? customThemes[name]
    if (!colors) return
    setActiveTheme(name)
    setThemeColors(colors)
    colors.forEach((color, i) => {
      document.documentElement.style.setProperty(`--t${i}`, color)
    })
    viewerRef.current?.setBackground(colors[5] ?? '#504f4b')
  }, [themeData, customThemes])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const viewer = new Viewer3D(container)
    viewerRef.current = viewer
    const processor = new Processor((result) => {
      const target = selectedSlotRef.current
      if (!target) return
      viewer.setProcessed(target, new Uint8ClampedArray(result.pixels), result.width, result.height)
      refreshSlots()
      setBefore(false)
      setPreviewVersion((v) => v + 1)
      setStatus(`Processed ${result.width}×${result.height} texture`)
    })
    processorRef.current = processor
    refreshSlots()
    setStatus('Ready — sample scene loaded')

    fetch('/palettes.json').then((r) => r.json()).then((data: Palette[]) => {
      const favorites = new Set(readStorage<string[]>(FAVORITES, []))
      const custom = readStorage<Palette[]>(CUSTOM_PALETTES, [])
      const all = [...data.map((p) => ({ ...p, favorite: favorites.has(p.name) || p.favorite })), ...custom]
      setPalettes(all)
      setSelectedPalette((current) => current ?? (all.some((p) => p.name === DEFAULT_PALETTE) ? DEFAULT_PALETTE : all[0]?.name ?? null))
    }).catch(() => setStatus('Could not load palettes'))

    fetch('/themes.json').then((r) => r.json()).then((data: ThemeData) => {
      setThemeData(data)
      const colors = data.themes['default'] ?? Object.values(data.themes)[0] ?? []
      setActiveTheme('default')
      setThemeColors(colors)
      colors.forEach((color, i) => document.documentElement.style.setProperty(`--t${i}`, color))
      viewerRef.current?.setBackground(colors[5] ?? '#504f4b')
    }).catch(() => setStatus('Could not load themes'))

    return () => {
      processor.dispose()
      viewer.dispose()
      viewerRef.current = null
      processorRef.current = null
    }
  }, [refreshSlots])

  const selectedSlotRef = useRef(selectedSlot)
  selectedSlotRef.current = selectedSlot
  useEffect(() => {
    if (rigInfo.skinned > 0 && (modelFormat === 'obj' || modelFormat === 'usdz')) setModelFormat('glb')
  }, [rigInfo.skinned, modelFormat])

  const getPreviewCanvas = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer || !selectedSlot) return null
    return before ? viewer.getSourceCanvas(selectedSlot) : viewer.getProcessedCanvas(selectedSlot)
  }, [selectedSlot, before])

  const getSourcePreviewCanvas = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer || !selectedSlot) return null
    return viewer.getSourceCanvas(selectedSlot)
  }, [selectedSlot])

  const patch = useCallback((changes: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...changes }))
  }, [])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.setPreview(settings.psxMode, settings.previewScale, settings.bakePreview ? 0 : settings.frameDither, false)
    viewer.setRetroShading(settings.psxMode)
    viewer.setRenderPalette(palettes.find((p) => p.name === selectedPalette)?.colors ?? [])
  }, [settings.psxMode, settings.previewScale, settings.frameDither, settings.bakePreview, selectedPalette, palettes])

  const runProcess = useCallback(() => {
    const viewer = viewerRef.current
    const processor = processorRef.current
    const id = selectedSlotRef.current
    if (!viewer || !processor || !id) return
    if (viewer.getSlot(id)?.placeholder) return
    const source = viewer.getSourcePixels(id)
    if (!source) return
    const palette = palettes.find((p) => p.name === selectedPalette)?.colors ?? []
    setBefore(false)
    viewer.setCompare(false)
    processor.process(source.data, source.width, source.height, settings, palette)
  }, [palettes, selectedPalette, settings])

  useEffect(() => {
    if (!settings.autoUpdate || !selectedSlot) return
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(runProcess, 90)
    return () => window.clearTimeout(timerRef.current)
  }, [settings, selectedPalette, selectedSlot, runProcess])

  const applyAll = async () => {
    const viewer = viewerRef.current
    const processor = processorRef.current
    if (!viewer || !processor) return
    const items = viewer.getSlots().flatMap((record) => {
      if (record.placeholder) return []
      const source = viewer.getSourcePixels(record.id)
      return source ? [{ id: record.id, pixels: source.data, width: source.width, height: source.height }] : []
    })
    if (!items.length) return
    const palette = palettes.find((p) => p.name === selectedPalette)?.colors ?? []
    setBefore(false)
    viewer.setCompare(false)
    setStatus(`Applying to ${items.length} materials…`)
    await processor.processBatch(items, settings, palette, (id, result) => {
      viewer.setProcessed(id, new Uint8ClampedArray(result.pixels), result.width, result.height)
    })
    refreshSlots()
    setPreviewVersion((v) => v + 1)
    setStatus(`Applied to ${items.length} materials`)
  }

  const handleLoadModel = async (files: FileList | null) => {
    if (!files?.length || !viewerRef.current) return
    setStatus('Loading model…')
    try {
      const message = await viewerRef.current.loadFiles(Array.from(files))
      refreshSlots()
      setStatus(message)
    } catch (error) {
      setStatus(`Load failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const handleAddImages = async (files: FileList | null) => {
    if (!files?.length || !viewerRef.current) return
    setStatus('Adding images…')
    try {
      await viewerRef.current.addImages(Array.from(files))
      refreshSlots()
      setStatus(`Added ${files.length} image(s)`)
    } catch (error) {
      setStatus(`Image load failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const toggleFavorite = (name: string) => {
    const next = palettes.map((p) => (p.name === name ? { ...p, favorite: !p.favorite } : p))
    setPalettes(next)
    localStorage.setItem(FAVORITES, JSON.stringify(next.filter((p) => p.favorite).map((p) => p.name)))
  }

  const importPalettes = async (files: FileList | null) => {
    if (!files?.length) return
    const added: Palette[] = []
    for (const file of Array.from(files)) {
      const text = await file.text()
      const colors = /\.pal$/i.test(file.name) ? parsePalFile(text) : parseHexLines(text)
      if (colors.length) added.push({ name: file.name.replace(/\.[^.]+$/, ''), colors, favorite: false })
    }
    if (!added.length) return
    const custom = readStorage<Palette[]>(CUSTOM_PALETTES, [])
    localStorage.setItem(CUSTOM_PALETTES, JSON.stringify([...custom, ...added]))
    setPalettes((current) => [...current, ...added])
    setSelectedPalette(added[0].name)
    patch({ paletteOn: true })
    setStatus(`Imported ${added.length} palette(s)`)
  }

  const savePalette = (palette: Palette) => {
    const custom = readStorage<Palette[]>(CUSTOM_PALETTES, [])
    const index = custom.findIndex((p) => p.name === palette.name)
    const next = index >= 0 ? custom.map((p, i) => (i === index ? palette : p)) : [...custom, palette]
    localStorage.setItem(CUSTOM_PALETTES, JSON.stringify(next))
    setPalettes((current) => current.some((p) => p.name === palette.name)
      ? current.map((p) => (p.name === palette.name ? palette : p))
      : [...current, palette])
    setSelectedPalette(palette.name)
    patch({ paletteOn: true })
    setStatus(`Saved palette ${palette.name}`)
  }

  const importThemes = async (files: FileList | null) => {
    if (!files?.length) return
    const added: Record<string, string[]> = {}
    for (const file of Array.from(files)) {
      const colors = parseHexLines(await file.text())
      if (colors.length >= 11) added[file.name.replace(/\.[^.]+$/, '')] = colors.slice(0, 11)
    }
    if (!Object.keys(added).length) return
    const next = { ...readStorage<Record<string, string[]>>(CUSTOM_THEMES, {}), ...added }
    localStorage.setItem(CUSTOM_THEMES, JSON.stringify(next))
    setCustomThemes(next)
    setThemeData((current) => current ? { ...current, themes: { ...current.themes, ...added } } : current)
    applyTheme(Object.keys(added)[0])
    setStatus(`Imported ${Object.keys(added).length} theme(s)`)
  }

  const saveTheme = (name: string) => {
    if (!name.trim() || themeColors.length < 11) return
    const next = { ...customThemes, [name.trim()]: themeColors.slice(0, 11) }
    localStorage.setItem(CUSTOM_THEMES, JSON.stringify(next))
    setCustomThemes(next)
    setThemeData((current) => current ? { ...current, themes: { ...current.themes, [name.trim()]: themeColors.slice(0, 11) } } : current)
    applyTheme(name.trim())
  }

  const updateThemeColor = (index: number, color: string) => {
    const next = [...themeColors]
    next[index] = color
    setThemeColors(next)
    document.documentElement.style.setProperty(`--t${index}`, color)
    if (index === 5) viewerRef.current?.setBackground(color)
  }

  const exportCurrent = () => {
    const id = selectedSlotRef.current
    const viewer = viewerRef.current
    if (!id || !viewer) return
    const canvas = viewer.getProcessedCanvas(id)
    if (!canvas) return
    canvas.toBlob((blob) => {
      if (blob) {
        const record = viewer.getSlot(id)
        download(blob, `${record?.name ?? 'texture'}_${record?.slot ?? 'map'}.png`)
        setStatus('Exported current texture as PNG')
      }
    }, 'image/png')
  }

  const exportAll = async () => {
    const viewer = viewerRef.current
    if (!viewer) return
    const zip = new JSZip()
    let count = 0
    for (const record of viewer.getSlots()) {
      const canvas = viewer.getProcessedCanvas(record.id)
      if (!canvas) continue
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (blob) {
        zip.file(`${record.name}_${record.slot}.png`, blob)
        count++
      }
    }
    if (!count) return
    download(await zip.generateAsync({ type: 'blob' }), 'pixelizer-textures.zip')
    setStatus(`Exported ${count} textures as ZIP`)
  }

  const exportModel = async () => {
    const viewer = viewerRef.current
    if (!viewer) return
    setStatus('Exporting model as GLB…')
    try {
      const result = await viewer.exportModel(modelFormat)
      download(result.blob, result.filename)
      setStatus(`Exported model as ${modelFormat.toUpperCase()} with processed textures`)
    } catch (error) {
      setStatus(`Model export failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const exportOnAll = async () => {
    await applyAll()
    await exportAll()
  }

  const handleRemoveMaterial = (id: string) => {
    viewerRef.current?.removeSlot(id)
    refreshSlots()
    setStatus('Material removed')
  }

  const handleSeparate = () => {
    const changed = viewerRef.current?.separateMaterials() ?? 0
    refreshSlots()
    setStatus(`Separated ${changed} materials`)
  }

  const handleAssign = async (files: FileList | null) => {
    const file = files?.[0]
    const id = selectedSlotRef.current
    if (!file || !id || !viewerRef.current) return
    try {
      await viewerRef.current.assignTexture(id, file)
      setPreviewVersion((v) => v + 1)
      refreshSlots()
      setStatus(`Assigned ${file.name}`)
    } catch (error) {
      setStatus(`Assign failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const changeLang = (next: Lang) => {
    setLang(next)
    localStorage.setItem('pixelizer-lang', next)
  }

  const changeHotkey = (action: HotkeyAction, combo: string) => {
    const next = { ...hotkeys, [action]: combo }
    setHotkeys(next)
    localStorage.setItem('pixelizer-hotkeys', JSON.stringify(next))
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const viewer = viewerRef.current
      if (eventMatches(event, hotkeys.before)) {
        setBefore((current) => {
          const next = !current
          viewer?.setCompare(next)
          return next
        })
      } else if (eventMatches(event, hotkeys.perspective)) {
        viewer?.togglePerspective()
      } else if (eventMatches(event, hotkeys.reset)) {
        viewer?.resetCamera()
      } else if (eventMatches(event, hotkeys.apply)) {
        runProcess()
      } else if (eventMatches(event, hotkeys.exportAll)) {
        exportAll()
      } else if (eventMatches(event, hotkeys.export)) {
        exportCurrent()
      } else if (eventMatches(event, hotkeys.playPause) && viewer && clipNames.length) {
        const state = viewer.getAnimationState()
        if (state.duration === 0) viewer.playClip(0)
        else viewer.setPlaying(!state.playing)
      } else {
        return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [hotkeys, runProcess, exportAll, exportCurrent, clipNames.length])

  const canExport = Boolean(selectedSlot)
  const themeNames = themeData
    ? [...Object.keys(themeData.themes), ...Object.keys(customThemes).filter((n) => !themeData.themes[n])]
    : Object.keys(customThemes)

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark"><img src="/icon.svg" alt="" /></span>
          <span><strong>PSX Pixelizer</strong><small>retro texture studio</small></span>
        </div>
        <button type="button" className={`mode-btn ${simpleMode ? 'simple' : ''}`}
          onClick={() => setSimpleMode(!simpleMode)}
          title="Switch between the simplified workflow and all advanced controls">
          {simpleMode ? 'SIMPLE MODE — click for advanced' : 'ADVANCED MODE — click for simple'}
        </button>
        <select className="lang-select" value={lang}
          onChange={(e) => changeLang(e.target.value as Lang)} title="Language">
          {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <CameraBar
          t={t}
          before={before}
          onToggleBefore={() => {
            const next = !before
            setBefore(next)
            viewerRef.current?.setCompare(next)
          }}
          onPerspective={() => viewerRef.current?.togglePerspective()}
          onRoll={(direction) => viewerRef.current?.roll(direction * (Math.PI / 36))}
          onResetCamera={() => viewerRef.current?.resetCamera()}
          onFullscreen={() => containerRef.current?.requestFullscreen()}
        />
      </header>

      <div className="workspace" ref={workspaceRef}
        style={{ gridTemplateColumns: `${leftWidth}% 7px 1fr` }}>
        <div className="left-column" ref={leftColumnRef}
          style={previewHeight ? { gridTemplateRows: `${previewHeight}px 7px auto` } : undefined}>
          <section className="panel preview-panel">
            <div className="panel-bar">3D Preview</div>
            <div className="viewport-wrap">
              <div ref={containerRef} className="viewport" />
              <div className="viewport-overlay">
                <span>{before ? 'ORIGINAL' : 'EDITED'}</span>
                <span>{selectedSlot ? slots.find((s) => s.id === selectedSlot)?.materialName : 'No material'}</span>
              </div>
            </div>
          </section>
          <div className="resize-handle vertical" onPointerDown={startPreviewResize}
            title="Drag to resize the 3D and texture previews" />
          <TexturePreview
            getCanvas={getPreviewCanvas}
            getSourceCanvas={getSourcePreviewCanvas}
            version={previewVersion}
            width={slots.find((s) => s.id === selectedSlot)?.width ?? 0}
            height={slots.find((s) => s.id === selectedSlot)?.height ?? 0}
            before={before}
            background={themeColors[6] ?? '#504f4b'}
            onRefresh={runProcess}
            t={t}
            placeholder={Boolean(slots.find((s) => s.id === selectedSlot)?.placeholder)}
          />
        </div>

        <div className="resize-handle horizontal" onPointerDown={startColumnResize}
          title="Drag to resize the preview and settings columns" />
        <div className="right-column">
          <div className="settings-column">
            <GuidePanel advanced={!simpleMode} />
            <EffectPanels
              side="left"
              simple={simpleMode}
              t={t}
              onRecolor={() => setRecolorOpen(true)}
              settings={settings}
              patch={patch}
              palettes={palettes}
              selected={selectedPalette}
              onSelect={(name) => { setSelectedPalette(name); patch({ paletteOn: true }) }}
              onToggleFavorite={toggleFavorite}
              onEdit={() => {
                setEditorPalette(palettes.find((p) => p.name === selectedPalette) ?? null)
                setEditorOpen(true)
              }}
              onImport={importPalettes}
              onApply={runProcess}
            />
          </div>
          <div className="settings-column">
            <EffectPanels
              side="right"
              simple={simpleMode}
              t={t}
              onRecolor={() => setRecolorOpen(true)}
              settings={settings}
              patch={patch}
              palettes={palettes}
              selected={selectedPalette}
              onSelect={(name) => { setSelectedPalette(name); patch({ paletteOn: true }) }}
              onToggleFavorite={toggleFavorite}
              onEdit={() => {
                setEditorPalette(palettes.find((p) => p.name === selectedPalette) ?? null)
                setEditorOpen(true)
              }}
              onImport={importPalettes}
              onApply={runProcess}
            />
            <MaterialPanel
              slots={slots}
              selected={selectedSlot}
              rigInfo={rigInfo}
              t={t}
              onSelect={(id) => { setSelectedSlot(id); viewerRef.current?.setCompare(false); setBefore(false) }}
              onRemove={handleRemoveMaterial}
              onSeparate={handleSeparate}
              onAssign={handleAssign}
              onLoadModel={handleLoadModel}
              onAddImages={handleAddImages}
              onClear={() => {
                viewerRef.current?.resetScene()
                refreshSlots()
                setStatus('Sample scene restored')
              }}
            />
            <ThemePanel
              names={themeNames}
              active={activeTheme}
              slots={themeData?.slots ?? []}
              colors={themeColors}
              onSelect={applyTheme}
              onColorChange={updateThemeColor}
              onSave={saveTheme}
              onImport={importThemes}
              t={t}
              simple={simpleMode}
            />
            <AnimationPanel
              clips={clipNames}
              getState={() => viewerRef.current?.getAnimationState() ?? { playing: false, time: 0, duration: 0, speed: 1 }}
              onPlay={(index) => viewerRef.current?.playClip(index)}
              onTogglePlay={() => {
                const viewer = viewerRef.current
                if (!viewer) return
                const state = viewer.getAnimationState()
                if (state.duration === 0 && clipNames.length) viewer.playClip(0)
                else viewer.setPlaying(!state.playing)
              }}
              onStop={() => viewerRef.current?.stopAnimation()}
              onSpeed={(speed) => viewerRef.current?.setAnimationSpeed(speed)}
              onSeek={(time) => viewerRef.current?.seekAnimation(time)}
            />
            {!simpleMode && <>
            <BackgroundPanel
              exposure={backgroundExposure}
              onLoad={(file) => {
                if (!file) return
                viewerRef.current?.setBackgroundImage(file)
                setStatus(`Loaded skybox image: ${file.name}`)
              }}
              onClear={() => {
                viewerRef.current?.setBackground(themeColors[5] ?? '#504f4b')
                setStatus('Background cleared')
              }}
              onExposure={(value) => {
                setBackgroundExposure(value)
                viewerRef.current?.setBackgroundExposure(value)
              }}
            />
            <HotkeyPanel hotkeys={hotkeys} onChange={changeHotkey} />
            <HelpPanel />
            </>}
          </div>
        </div>
      </div>

      <footer className="statusbar"><span>{status}</span><span>v1.0 · local browser tool</span></footer>
      <ExportBar
        modelFormat={modelFormat}
        onModelFormatChange={setModelFormat}
        onExportModel={exportModel}
        onExportAll={exportAll}
        onExportOnAll={exportOnAll}
        onExportCurrent={exportCurrent}
        onApplyAll={applyAll}
        onApply={runProcess}
        hasSkeleton={rigInfo.skinned > 0}
        canExport={canExport}
        t={t}
      />

      {editorOpen && (
        <PaletteEditor
          palette={editorPalette}
          onSave={savePalette}
          onClose={() => setEditorOpen(false)}
        />
      )}
      {recolorOpen && (
        <RecolorModal
          palette={palettes.find((p) => p.name === selectedPalette) ?? null}
          onSave={savePalette}
          onClose={() => setRecolorOpen(false)}
        />
      )}
    </div>
  )
}
