import type { ReactNode } from 'react'
import type { ModelExportFormat } from '../types'

function ToolButton({ children, onClick, title, active }: {
  children: ReactNode
  onClick: () => void
  title?: string
  active?: boolean
}) {
  return (
    <button type="button" className={`tool-btn ${active ? 'active' : ''}`} onClick={onClick} title={title}>
      {children}
    </button>
  )
}

export function CameraBar({ before, onToggleBefore, onPerspective, onRoll, onResetCamera, onFullscreen, t }: {
  before: boolean
  onToggleBefore: () => void
  onPerspective: () => void
  onRoll: (direction: number) => void
  onResetCamera: () => void
  onFullscreen: () => void
  t: (text: string) => string
}) {
  return (
    <div className="camera-tools">
      <ToolButton onClick={onToggleBefore} title="Compare original / edited" active={before}>◑ {t('Before')}</ToolButton>
      <ToolButton onClick={onPerspective} title="Toggle perspective / orthographic">◇ {t('View')}</ToolButton>
      <ToolButton onClick={() => onRoll(-1)} title="Roll camera left">↶</ToolButton>
      <ToolButton onClick={() => onRoll(1)} title="Roll camera right">↷</ToolButton>
      <ToolButton onClick={onResetCamera} title="Reset camera">⌂ {t('Reset')}</ToolButton>
      <ToolButton onClick={onFullscreen} title="Fullscreen preview">⛶</ToolButton>
    </div>
  )
}

export function ExportBar({ modelFormat, onModelFormatChange, onExportModel, onExportAll, onExportOnAll,
  onExportCurrent, onApplyAll, onApply, hasSkeleton, canExport, t }: {
  modelFormat: ModelExportFormat
  onModelFormatChange: (format: ModelExportFormat) => void
  onExportModel: () => void
  onExportAll: () => void
  onExportOnAll: () => void
  onExportCurrent: () => void
  onApplyAll: () => void
  onApply: () => void
  hasSkeleton: boolean
  canExport: boolean
  t: (text: string) => string
}) {
  return (
    <footer className="export-bar">
      <div className="export-group">
        <button type="button" className="export-btn" onClick={onExportAll}>{t('Export All')}</button>
        <button type="button" className="export-btn" onClick={onExportOnAll}>{t('Export on All')}</button>
        <button type="button" className="export-btn" onClick={onExportCurrent} disabled={!canExport}>{t('Export')}</button>
        <button type="button" className="export-btn" onClick={onApplyAll}>{t('Apply on All')}</button>
        <button type="button" className="export-btn primary" onClick={onApply}>{t('Apply & view')}</button>
      </div>
      <div className="export-group right">
        <select className="tool-select" value={modelFormat}
          onChange={(e) => onModelFormatChange(e.target.value as ModelExportFormat)}
          title="Model export format">
          <option value="glb">GLB</option>
          <option value="gltf">glTF</option>
          <option value="obj" disabled={hasSkeleton}>OBJ+MTL</option>
          <option value="usdz" disabled={hasSkeleton}>USDZ</option>
        </select>
        <button type="button" className="export-btn" onClick={onExportModel}>{t('Export Model')}</button>
      </div>
    </footer>
  )
}
