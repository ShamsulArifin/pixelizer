export interface Palette {
  name: string
  colors: string[]
  favorite: boolean
}

export interface ThemeData {
  slots: string[]
  themes: Record<string, string[]>
}

export type DitherMode = 'none' | 'bayer4' | 'bayer8' | 'floyd'
export type ModelExportFormat = 'glb' | 'gltf' | 'obj' | 'usdz'

export interface Settings {
  pixelSize: number
  pixelizationForce: number
  maxTextureSize: number
  paletteOn: boolean
  paletteImpact: number
  ditherMode: DitherMode
  ditherStrength: number
  ditherOnBlend: boolean
  brightness: number
  exposure: number
  contrast: number
  saturation: number
  colorTint: string
  blurRadius: number
  autoUpdate: boolean
  psxMode: boolean
  previewScale: number
  frameDither: number
  bakePreview: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  pixelSize: 1,
  pixelizationForce: 1,
  maxTextureSize: 256,
  paletteOn: true,
  paletteImpact: 1,
  ditherMode: 'bayer4',
  ditherStrength: 0.1,
  ditherOnBlend: true,
  brightness: 0,
  exposure: 0,
  contrast: 0,
  saturation: 0,
  colorTint: '#ffffff',
  blurRadius: 0,
  autoUpdate: true,
  psxMode: false,
  previewScale: 3,
  frameDither: 0,
  bakePreview: true,
}

export const DEFAULT_PALETTE = '15p-dx'

export interface ProcessRequest {
  id: number
  pixels: ArrayBuffer
  width: number
  height: number
  settings: Settings
  palette: string[]
}

export interface ProcessResponse {
  id: number
  pixels: ArrayBuffer
  width: number
  height: number
}

export interface TextureSlotInfo {
  id: string
  materialName: string
  slotLabel: string
  width: number
  height: number
  thumbnail: string
  placeholder: boolean
}
