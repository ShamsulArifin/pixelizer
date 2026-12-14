import type { Settings } from '../types'

export interface ProcessedImage {
  data: Uint8ClampedArray
  width: number
  height: number
}

export function hexToRgb(hex: string): [number, number, number] {
  const s = hex.replace('#', '').trim()
  if (s.length === 3) {
    return [
      parseInt(s[0] + s[0], 16),
      parseInt(s[1] + s[1], 16),
      parseInt(s[2] + s[2], 16),
    ]
  }
  const n = parseInt(s.slice(0, 6) || 'ffffff', 16)
  if (Number.isNaN(n)) return [255, 255, 255]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)

/** Down/upscale with box-area averaging (proper downscale, no moire). */
function resizeArea(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh * 4)
  if (sw === dw && sh === dh) {
    out.set(src)
    return out
  }
  for (let y = 0; y < dh; y++) {
    const sy0 = Math.floor((y * sh) / dh)
    const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * sh) / dh))
    for (let x = 0; x < dw; x++) {
      const sx0 = Math.floor((x * sw) / dw)
      const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * sw) / dw))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let sy = sy0; sy < sy1 && sy < sh; sy++) {
        for (let sx = sx0; sx < sx1 && sx < sw; sx++) {
          const i = (sy * sw + sx) * 4
          r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]
          n++
        }
      }
      if (n === 0) {
        const i = (Math.min(sh - 1, sy0) * sw + Math.min(sw - 1, sx0)) * 4
        r = src[i]; g = src[i + 1]; b = src[i + 2]; a = src[i + 3]
        n = 1
      }
      const o = (y * dw + x) * 4
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n
    }
  }
  return out
}

/** Nearest-neighbour scale, used for crisp pixel blocks. */
function nearestScale(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh * 4)
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / dh))
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / dw))
      const i = (sy * sw + sx) * 4
      const o = (y * dw + x) * 4
      out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = src[i + 3]
    }
  }
  return out
}

/** Separable box blur. */
function boxBlur(data: Uint8ClampedArray, w: number, h: number, radius: number): void {
  if (radius < 1) return
  const r = Math.min(32, Math.floor(radius))
  const tmp = new Uint8ClampedArray(data.length)
  for (let y = 0; y < h; y++) {
    const row = y * w * 4
    let sr = 0, sg = 0, sb = 0, sa = 0
    for (let k = -r; k <= r; k++) {
      const i = row + Math.min(w - 1, Math.max(0, k)) * 4
      sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; sa += data[i + 3]
    }
    const count = 2 * r + 1
    for (let x = 0; x < w; x++) {
      const o = row + x * 4
      tmp[o] = sr / count; tmp[o + 1] = sg / count
      tmp[o + 2] = sb / count; tmp[o + 3] = sa / count
      const add = row + Math.min(w - 1, x + r + 1) * 4
      const sub = row + Math.max(0, x - r) * 4
      sr += data[add] - data[sub]
      sg += data[add + 1] - data[sub + 1]
      sb += data[add + 2] - data[sub + 2]
      sa += data[add + 3] - data[sub + 3]
    }
  }
  for (let x = 0; x < w; x++) {
    let sr = 0, sg = 0, sb = 0, sa = 0
    for (let k = -r; k <= r; k++) {
      const i = (Math.min(h - 1, Math.max(0, k)) * w + x) * 4
      sr += tmp[i]; sg += tmp[i + 1]; sb += tmp[i + 2]; sa += tmp[i + 3]
    }
    const count = 2 * r + 1
    for (let y = 0; y < h; y++) {
      const o = (y * w + x) * 4
      data[o] = sr / count; data[o + 1] = sg / count
      data[o + 2] = sb / count; data[o + 3] = sa / count
      const add = (Math.min(h - 1, y + r + 1) * w + x) * 4
      const sub = (Math.max(0, y - r) * w + x) * 4
      sr += tmp[add] - tmp[sub]
      sg += tmp[add + 1] - tmp[sub + 1]
      sb += tmp[add + 2] - tmp[sub + 2]
      sa += tmp[add + 3] - tmp[sub + 3]
    }
  }
}

function adjustColors(data: Uint8ClampedArray, s: Settings): void {
  const exp = Math.pow(2, Math.max(-4, Math.min(4, s.exposure)))
  const contrast = Math.max(0.05, 1 + s.contrast * 1.5)
  const sat = Math.max(0, 1 + s.saturation)
  const [tr, tg, tb] = hexToRgb(s.colorTint)
  const tint: [number, number, number] = [tr / 255, tg / 255, tb / 255]
  const bright = s.brightness * 255
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * exp + bright
    let g = data[i + 1] * exp + bright
    let b = data[i + 2] * exp + bright
    r = ((r / 255 - 0.5) * contrast + 0.5) * 255
    g = ((g / 255 - 0.5) * contrast + 0.5) * 255
    b = ((b / 255 - 0.5) * contrast + 0.5) * 255
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r = (lum + (r - lum) * sat) * tint[0]
    g = (lum + (g - lum) * sat) * tint[1]
    b = (lum + (b - lum) * sat) * tint[2]
    data[i] = clamp255(r); data[i + 1] = clamp255(g); data[i + 2] = clamp255(b)
  }
}

let lutCache: { key: string; data: Uint8Array } | null = null

/** 5-bit/channel lookup table mapping any colour to its nearest palette colour. */
function buildLut(palette: string[]): Uint8Array {
  const key = palette.join(',')
  if (lutCache && lutCache.key === key) return lutCache.data
  const colors = palette.map(hexToRgb)
  const lut = new Uint8Array(32768 * 3)
  for (let ri = 0; ri < 32; ri++) {
    const r = (ri << 3) | 4
    for (let gi = 0; gi < 32; gi++) {
      const g = (gi << 3) | 4
      for (let bi = 0; bi < 32; bi++) {
        const b = (bi << 3) | 4
        const idx = ((ri << 10) | (gi << 5) | bi) * 3
        let best = 0
        let bestDist = Infinity
        for (let c = 0; c < colors.length; c++) {
          const dr = r - colors[c][0]
          const dg = g - colors[c][1]
          const db = b - colors[c][2]
          const d = dr * dr * 2 + dg * dg * 4 + db * db * 3
          if (d < bestDist) { bestDist = d; best = c }
        }
        lut[idx] = colors[best][0]
        lut[idx + 1] = colors[best][1]
        lut[idx + 2] = colors[best][2]
      }
    }
  }
  lutCache = { key, data: lut }
  return lut
}

function makeBayer(n: number): number[] {
  let m = [0]
  let size = 1
  while (size < n) {
    const next = new Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y * size + x] * 4
        next[y * 2 * (size * 2) + x * 2] = v
        next[y * 2 * (size * 2) + x * 2 + 1] = v + 2
        next[(y * 2 + 1) * (size * 2) + x * 2] = v + 3
        next[(y * 2 + 1) * (size * 2) + x * 2 + 1] = v + 1
      }
    }
    m = next
    size *= 2
  }
  return m
}

const BAYER4 = makeBayer(4)
const BAYER8 = makeBayer(8)

function quantize(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  settings: Settings,
  lut: Uint8Array,
): void {
  const impact = Math.max(0, Math.min(1, settings.paletteImpact))
  const strength = Math.max(0, Math.min(1, settings.ditherStrength))
  const mode = !settings.ditherOnBlend && impact < 1 ? 'none' : settings.ditherMode
  const original = new Uint8ClampedArray(data)

  if (mode === 'floyd') {
    const buf = new Float32Array(w * h * 3)
    for (let i = 0, p = 0; i < data.length; i += 4, p += 3) {
      buf[p] = data[i]; buf[p + 1] = data[i + 1]; buf[p + 2] = data[i + 2]
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 3
        const r = Math.max(0, Math.min(255, buf[p]))
        const g = Math.max(0, Math.min(255, buf[p + 1]))
        const b = Math.max(0, Math.min(255, buf[p + 2]))
        const li = (((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)) * 3
        const pr = lut[li], pg = lut[li + 1], pb = lut[li + 2]
        const o = (y * w + x) * 4
        data[o] = original[o] * (1 - impact) + pr * impact
        data[o + 1] = original[o + 1] * (1 - impact) + pg * impact
        data[o + 2] = original[o + 2] * (1 - impact) + pb * impact
        const er = (r - pr) * strength
        const eg = (g - pg) * strength
        const eb = (b - pb) * strength
        const diffuse = (px: number, py: number, weight: number) => {
          if (px < 0 || px >= w || py >= h) return
          const q = (py * w + px) * 3
          buf[q] += er * weight; buf[q + 1] += eg * weight; buf[q + 2] += eb * weight
        }
        diffuse(x + 1, y, 7 / 16)
        diffuse(x - 1, y + 1, 3 / 16)
        diffuse(x, y + 1, 5 / 16)
        diffuse(x + 1, y + 1, 1 / 16)
      }
    }
    return
  }

  const matrix = mode === 'bayer8' ? BAYER8 : BAYER4
  const n = mode === 'bayer8' ? 8 : 4
  const divisor = n * n
  const ordered = mode !== 'none'
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4
      let r = data[o], g = data[o + 1], b = data[o + 2]
      if (ordered) {
        const offset = ((matrix[(y % n) * n + (x % n)] + 0.5) / divisor - 0.5) * strength * 255
        r += offset; g += offset; b += offset
      }
      const li = (((Math.max(0, Math.min(31, r >> 3)) << 10) |
        (Math.max(0, Math.min(31, g >> 3)) << 5) |
        Math.max(0, Math.min(31, b >> 3)))) * 3
      const pr = lut[li], pg = lut[li + 1], pb = lut[li + 2]
      data[o] = original[o] * (1 - impact) + pr * impact
      data[o + 1] = original[o + 1] * (1 - impact) + pg * impact
      data[o + 2] = original[o + 2] * (1 - impact) + pb * impact
    }
  }
}

/** Bake the viewport's frame-style dither and colour depth into the texture itself. */
function bakePreviewLook(data: Uint8ClampedArray, w: number, h: number, s: Settings): void {
  if (!s.bakePreview) return
  const strength = Math.max(0, Math.min(1, s.frameDither))
  const cell = Math.max(1, Math.floor(s.previewScale))
  const matrix = BAYER4
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const offset = (((matrix[(Math.floor(y / cell) % 4) * 4 + (Math.floor(x / cell) % 4)] + 0.5) / 16) - 0.5) * strength * 255
      const o = (y * w + x) * 4
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, Math.min(255, data[o + c] + offset))
        data[o + c] = clamp255(Math.floor((v / 255) * 31 + 0.5) * (255 / 31))
      }
    }
  }
}

export function processImage(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  settings: Settings,
  palette: string[],
): ProcessedImage {
  const maxSize = Math.max(8, Math.min(4096, Math.floor(settings.maxTextureSize)))
  const scale = Math.min(1, maxSize / Math.max(width, height))
  const dw = Math.max(1, Math.round(width * scale))
  const dh = Math.max(1, Math.round(height * scale))

  let data = resizeArea(src, width, height, dw, dh)

  const block = Math.max(1, Math.floor(settings.pixelSize))
  const force = Math.max(0, Math.min(1, settings.pixelizationForce))
  if (block > 1 && force > 0) {
    const bw = Math.max(1, Math.ceil(dw / block))
    const bh = Math.max(1, Math.ceil(dh / block))
    const small = resizeArea(data, dw, dh, bw, bh)
    const up = nearestScale(small, bw, bh, dw, dh)
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i] * (1 - force) + up[i] * force
      data[i + 1] = data[i + 1] * (1 - force) + up[i + 1] * force
      data[i + 2] = data[i + 2] * (1 - force) + up[i + 2] * force
    }
  }

  const alpha = new Uint8ClampedArray(dw * dh)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) alpha[p] = data[i + 3]

  if (settings.blurRadius > 0) boxBlur(data, dw, dh, settings.blurRadius)
  adjustColors(data, settings)

  if (settings.paletteOn && palette.length > 0) {
    quantize(data, dw, dh, settings, buildLut(palette))
  }

  bakePreviewLook(data, dw, dh, settings)

  for (let i = 0, p = 0; i < data.length; i += 4, p++) data[i + 3] = alpha[p]

  return { data, width: dw, height: dh }
}
