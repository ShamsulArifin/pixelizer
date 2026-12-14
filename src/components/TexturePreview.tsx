import { useEffect, useRef, useState } from 'react'

type Zoom = 'fit' | 1 | 2 | 4

export function TexturePreview({ getCanvas, getSourceCanvas, version, width, height, before, background, onRefresh, t, placeholder }: {
  getCanvas: () => HTMLCanvasElement | null
  getSourceCanvas: () => HTMLCanvasElement | null
  version: number
  width: number
  height: number
  before: boolean
  background: string
  onRefresh: () => void
  t: (text: string) => string
  placeholder: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sourceRef = useRef<HTMLCanvasElement>(null)
  const [zoom, setZoom] = useState<Zoom>('fit')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (placeholder) {
      canvas.width = 1
      canvas.height = 1
      return
    }
    const source = getCanvas()
    if (!source) {
      canvas.width = 1
      canvas.height = 1
      return
    }
    canvas.width = source.width
    canvas.height = source.height
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(source, 0, 0)

    const thumb = sourceRef.current
    const original = getSourceCanvas()
    if (thumb && original) {
      thumb.width = 40
      thumb.height = 40
      const tctx = thumb.getContext('2d')!
      tctx.imageSmoothingEnabled = true
      const scale = Math.min(40 / original.width, 40 / original.height)
      const w = original.width * scale
      const h = original.height * scale
      tctx.clearRect(0, 0, 40, 40)
      tctx.drawImage(original, (40 - w) / 2, (40 - h) / 2, w, h)
    }
  }, [getCanvas, getSourceCanvas, version, zoom, before, placeholder])

  const displayWidth = zoom === 'fit' ? '100%' : `${Math.max(1, width) * zoom}px`

  return (
    <div className="texture-preview">
      <div className="panel-heading">
        <h2>{t('Texture Preview')}</h2>
        <span className="badge" title="Source texture (Default Texture)">
          <canvas ref={sourceRef} className="source-thumb" /> {width}×{height}
        </span>
      </div>
      <div className="texture-preview-stage" style={{ background }}>
        <canvas ref={canvasRef} className="texture-preview-canvas"
          style={{ width: displayWidth }} />
        {placeholder && <div className="preview-hint">This material has no texture. Select it and click <strong>Assign Texture</strong> to load the original texture.</div>}
      </div>
      <div className="button-row texture-preview-controls">
        {(['fit', 1, 2, 4] as Zoom[]).map((level) => (
          <button key={String(level)} type="button"
            className={`btn ${zoom === level ? 'primary' : ''}`}
            onClick={() => setZoom(level)}>
            {level === 'fit' ? 'Fit' : `${level}×`}
          </button>
        ))}
        <button type="button" className="btn" onClick={onRefresh} title="Rebuild the texture">{t('Build Texture')}</button>
      </div>
      <div className="texture-preview-label">{before ? 'ORIGINAL' : 'GENERATED'}</div>
    </div>
  )
}
