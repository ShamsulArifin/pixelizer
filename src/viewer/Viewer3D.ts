import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { USDLoader } from 'three/addons/loaders/USDLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js'
import JSZip from 'jszip'
import { hexToRgb } from '../processing/pipeline'
import type { ModelExportFormat } from '../types'

const POST_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const POST_FRAG = `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tLut;
uniform float uUsePalette;
uniform float uDither;
uniform vec2 uResolution;
uniform vec3 uBackground;
varying vec2 vUv;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  if (length(c.rgb - uBackground) < 0.06) {
    gl_FragColor = vec4(c.rgb, 1.0);
    return;
  }
  vec3 col = c.rgb;
  float m = bayer4(vUv * uResolution);
  col = clamp(col + (m - 0.5) * uDither, 0.0, 1.0);
  if (uUsePalette > 0.5) {
    float ri = floor(col.r * 31.0 + 0.5);
    float gi = floor(col.g * 31.0 + 0.5);
    float bi = floor(col.b * 31.0 + 0.5);
    vec2 uv = vec2((ri * 32.0 + gi + 0.5) / 1024.0, (bi + 0.5) / 32.0);
    col = texture2D(tLut, uv).rgb;
  } else {
    col = floor(col * 31.0 + 0.5) / 31.0;
  }
  gl_FragColor = vec4(col, c.a);
}
`

function buildFrameLut(colors: string[]): Uint8Array {
  const data = new Uint8Array(1024 * 32 * 4)
  const rgbs = colors.length ? colors.map(hexToRgb) : [[0, 0, 0], [255, 255, 255]]
  for (let ri = 0; ri < 32; ri++) {
    const r = (ri << 3) | 4
    for (let gi = 0; gi < 32; gi++) {
      const g = (gi << 3) | 4
      for (let bi = 0; bi < 32; bi++) {
        const b = (bi << 3) | 4
        let best = rgbs[0]
        let bestDist = Infinity
        for (const candidate of rgbs) {
          const dr = r - candidate[0]
          const dg = g - candidate[1]
          const db = b - candidate[2]
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3
          if (dist < bestDist) { bestDist = dist; best = candidate }
        }
        const o = (bi * 1024 + ri * 32 + gi) * 4
        data[o] = best[0]; data[o + 1] = best[1]; data[o + 2] = best[2]; data[o + 3] = 255
      }
    }
  }
  return data
}

export interface SlotRecord {
  id: string
  name: string
  slot: string
  material: THREE.Material & Record<string, unknown>
  original: THREE.Texture
  current: THREE.Texture
  canvas?: HTMLCanvasElement
  width: number
  height: number
  thumb: string
  placeholder?: boolean
}

const SLOT_NAMES = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap',
  'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap', 'envMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'iridescenceMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap',
]

const COLOR_SLOTS = new Set(['map', 'emissiveMap', 'specularMap', 'sheenColorMap'])

function imageDataToCanvas(data: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
  return canvas
}

function textureToCanvas(texture: THREE.Texture, maxSize = 2048): HTMLCanvasElement | null {
  const image = texture.image as unknown
  if (!image) return null
  const canvas = document.createElement('canvas')
  if (image instanceof HTMLCanvasElement || image instanceof HTMLImageElement || image instanceof ImageBitmap) {
    const source = image as CanvasImageSource
    const iw = (image as HTMLImageElement).naturalWidth || (image as HTMLCanvasElement).width || (image as ImageBitmap).width
    const ih = (image as HTMLImageElement).naturalHeight || (image as HTMLCanvasElement).height || (image as ImageBitmap).height
    if (!iw || !ih) return null
    const scale = Math.min(1, maxSize / Math.max(iw, ih))
    canvas.width = Math.max(1, Math.round(iw * scale))
    canvas.height = Math.max(1, Math.round(ih * scale))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    if (scale < 1) ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas
  }
  if (typeof image === 'object' && image !== null && 'data' in image && 'width' in image && 'height' in image) {
    const typed = image as { data: ArrayLike<number>; width: number; height: number }
    canvas.width = typed.width
    canvas.height = typed.height
    const ctx = canvas.getContext('2d')!
    ctx.putImageData(new ImageData(new Uint8ClampedArray(typed.data), typed.width, typed.height), 0, 0)
    return canvas
  }
  return null
}

function makeThumbnail(canvas: HTMLCanvasElement): string {
  const size = 64
  const thumb = document.createElement('canvas')
  thumb.width = size
  thumb.height = size
  const ctx = thumb.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  const scale = Math.min(size / canvas.width, size / canvas.height)
  const w = canvas.width * scale
  const h = canvas.height * scale
  ctx.drawImage(canvas, (size - w) / 2, (size - h) / 2, w, h)
  return thumb.toDataURL('image/png')
}

function makePlaceholderTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 16
  const ctx = canvas.getContext('2d')!
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#9a9a9a' : '#6e6e6e'
      ctx.fillRect(x * 8, y * 8, 8, 8)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  return texture
}

function makeProceduralTexture(kind: number): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const dark = kind % 2 === 0 ? '#3b3542' : '#30413a'
  const mid = kind % 2 === 0 ? '#9a8792' : '#769185'
  const light = kind % 2 === 0 ? '#e6d4c8' : '#c7d9c4'

  const gradient = ctx.createLinearGradient(0, 0, size, size)
  gradient.addColorStop(0, dark)
  gradient.addColorStop(0.55, mid)
  gradient.addColorStop(1, light)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)

  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(18, 16, 20, 0.75)'
  for (let py = 0; py < 4; py++) {
    for (let px = 0; px < 4; px++) {
      const x = px * 64
      const y = py * 64
      ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.06})`
      ctx.fillRect(x + 3, y + 3, 58, 58)
      ctx.strokeRect(x + 2, y + 2, 60, 60)
      ctx.fillStyle = 'rgba(15, 13, 18, 0.8)'
      for (const [rx, ry] of [[x + 9, y + 9], [x + 55, y + 9], [x + 9, y + 55], [x + 55, y + 55]]) {
        ctx.beginPath()
        ctx.arc(rx, ry, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.rotate(kind % 2 === 0 ? -Math.PI / 8 : Math.PI / 10)
  for (let i = -9; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(215, 170, 70, 0.35)' : 'rgba(28, 24, 26, 0.35)'
    ctx.fillRect(i * 16, -size, 16, size * 2)
  }
  ctx.restore()

  for (let i = 0; i < 900; i++) {
    const v = Math.random()
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${v * 0.08})` : `rgba(0,0,0,${(1 - v) * 0.1})`
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  return texture
}

export class Viewer3D {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  private perspective: THREE.PerspectiveCamera
  private orthographic: THREE.OrthographicCamera
  private camera: THREE.Camera
  private controls: OrbitControls
  private modelRoot = new THREE.Group()
  private imageRoot = new THREE.Group()
  private resizeObserver: ResizeObserver
  private frame = 0
  private records = new Map<string, SlotRecord>()
  private objectUrls: string[] = []
  private backgroundTexture?: THREE.Texture
  private renderTarget: THREE.WebGLRenderTarget
  private postScene = new THREE.Scene()
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private postMaterial: THREE.ShaderMaterial
  private lutTexture: THREE.DataTexture
  private psxEnabled = true
  private retroEnabled = true
  private framePalette = false
  private previewScale = 4
  private clips: THREE.AnimationClip[] = []
  private animatedTextures: THREE.Texture[] = []
  private mixer: THREE.AnimationMixer | null = null
  private action: THREE.AnimationAction | null = null
  private animationRoot: THREE.Object3D | null = null
  private playing = false
  private animationSpeed = 1
  private clock = new THREE.Clock()
  private retroApplied = new WeakMap<THREE.Material, boolean>()
  private originalMaterialProps = new WeakMap<THREE.Material, {
    roughness: number
    metalness: number
    flatShading: boolean
    envMapIntensity: number
  }>()

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(this.renderer.domElement)

    this.renderTarget = new THREE.WebGLRenderTarget(320, 240, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    })
    this.lutTexture = new THREE.DataTexture(buildFrameLut([]), 1024, 32, THREE.RGBAFormat)
    this.lutTexture.magFilter = THREE.NearestFilter
    this.lutTexture.minFilter = THREE.NearestFilter
    this.lutTexture.generateMipmaps = false
    this.lutTexture.needsUpdate = true
    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        tLut: { value: this.lutTexture },
        uUsePalette: { value: 1 },
        uDither: { value: 0.65 },
        uResolution: { value: new THREE.Vector2(320, 240) },
        uBackground: { value: new THREE.Color('#504f4b') },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    })
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial))

    this.scene.background = new THREE.Color('#504f4b')
    this.scene.add(this.modelRoot, this.imageRoot)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.3))
    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(4, 6, 5)
    this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xffffff, 0.5)
    fill.position.set(-4, 2, -3)
    this.scene.add(fill)

    const aspect = container.clientWidth / Math.max(1, container.clientHeight)
    this.perspective = new THREE.PerspectiveCamera(45, aspect, 0.01, 1000)
    this.perspective.position.set(2.9, 1.9, 3.8)
    this.orthographic = new THREE.OrthographicCamera(-3 * aspect, 3 * aspect, 3, -3, 0.01, 1000)
    this.orthographic.position.copy(this.perspective.position)
    this.camera = this.perspective
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.target.set(0, 0, 0)
    this.controls.update()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.animate()

    this.createSample()
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    const aspect = w / h
    this.perspective.aspect = aspect
    this.perspective.updateProjectionMatrix()
    this.orthographic.left = -3 * aspect
    this.orthographic.right = 3 * aspect
    this.orthographic.top = 3
    this.orthographic.bottom = -3
    this.orthographic.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    if (this.psxEnabled) {
      const scale = this.previewScale
      const tw = Math.max(64, Math.round(w / scale))
      const th = Math.max(48, Math.round(h / scale))
      this.renderTarget.setSize(tw, th)
      this.postMaterial.uniforms.uResolution.value.set(tw, th)
    }
  }

  private animate = (): void => {
    this.frame = requestAnimationFrame(this.animate)
    for (const texture of this.animatedTextures) texture.needsUpdate = true
    if (this.playing && this.mixer) this.mixer.update(this.clock.getDelta() * this.animationSpeed)
    else this.clock.getDelta()
    this.controls.update()
    if (!this.psxEnabled) {
      this.renderer.setRenderTarget(null)
      this.renderer.render(this.scene, this.camera)
      return
    }
    this.renderer.setRenderTarget(this.renderTarget)
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.postScene, this.postCamera)
  }

  private createSample(): void {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.7, 1.7),
      new THREE.MeshStandardMaterial({ map: makeProceduralTexture(0), roughness: 0.85, name: 'Sample Cube' }),
    )
    cube.position.set(-0.95, 0, 0)
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 32, 24),
      new THREE.MeshStandardMaterial({ map: makeProceduralTexture(1), roughness: 0.9, name: 'Sample Sphere' }),
    )
    sphere.position.set(1.05, 0, 0)
    this.modelRoot.add(cube, sphere)
    this.collectMaterials('sample')
    this.resetCamera()
  }

  private clearRoot(root: THREE.Group): void {
    while (root.children.length) root.remove(root.children[0])
  }

  private collectMaterials(prefix: string): void {
    this.records.clear()
    const seen = new Set<string>()
    for (const root of [this.modelRoot, this.imageRoot]) {
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) {
          if (!material) continue
          const mat = material as THREE.Material & Record<string, unknown>
          for (const slot of SLOT_NAMES) {
            const texture = mat[slot]
            if (!(texture instanceof THREE.Texture)) continue
            const canvas = textureToCanvas(texture)
            if (!canvas) continue
            const id = `${mat.uuid}:${slot}`
            if (seen.has(id)) continue
            seen.add(id)
            const baseName = mat.name || object.name || prefix
            this.records.set(id, {
              id,
              name: baseName,
              slot,
              material: mat,
              original: texture,
              current: texture,
              width: canvas.width,
              height: canvas.height,
              thumb: makeThumbnail(canvas),
            })
          }
          if (!(mat.map instanceof THREE.Texture)) {
            const id = `${mat.uuid}:map`
            if (!seen.has(id)) {
              seen.add(id)
              const placeholder = makePlaceholderTexture()
              const canvas = textureToCanvas(placeholder)!
              this.records.set(id, {
                id,
                name: mat.name || object.name || prefix,
                slot: 'map',
                material: mat,
                original: placeholder,
                current: placeholder,
                width: canvas.width,
                height: canvas.height,
                thumb: makeThumbnail(canvas),
                placeholder: true,
              })
            }
          }
        }
      })
    }
    this.setRetroShading(this.retroEnabled)
  }

  private findRecord(id: string): SlotRecord | undefined {
    return this.records.get(id)
  }

  getSlots(): SlotRecord[] {
    return Array.from(this.records.values())
  }

  getSlot(id: string): SlotRecord | undefined {
    return this.findRecord(id)
  }

  getRigInfo(): { skinned: number; bones: number; clips: number } {
    let skinned = 0
    let bones = 0
    for (const root of [this.modelRoot, this.imageRoot]) {
      root.traverse((object) => {
        if (object instanceof THREE.SkinnedMesh) {
          skinned++
          bones += object.skeleton?.bones.length ?? 0
        }
      })
    }
    return { skinned, bones, clips: this.clips.length }
  }

  hasSkeleton(): boolean {
    return this.getRigInfo().skinned > 0
  }

  getClipNames(): string[] {
    return this.clips.map((clip) => clip.name)
  }

  private setupAnimation(): void {
    this.mixer?.stopAllAction()
    this.action = null
    this.playing = false
    this.mixer = this.animationRoot && this.clips.length
      ? new THREE.AnimationMixer(this.animationRoot)
      : null
  }

  playClip(index: number): void {
    if (!this.mixer || !this.clips[index]) return
    this.action?.stop()
    this.action = this.mixer.clipAction(this.clips[index])
    this.action.reset().play()
    this.playing = true
  }

  setPlaying(playing: boolean): void {
    if (!this.action) return
    this.playing = playing
    this.action.paused = !playing
  }

  setAnimationSpeed(speed: number): void {
    this.animationSpeed = Math.max(0, Math.min(4, speed))
    if (this.mixer) this.mixer.timeScale = this.animationSpeed
  }

  seekAnimation(time: number): void {
    if (!this.action) return
    this.action.time = Math.max(0, Math.min(this.action.getClip().duration, time))
    this.mixer?.update(0)
  }

  stopAnimation(): void {
    this.action?.stop()
    this.action = null
    this.playing = false
  }

  getAnimationState(): { playing: boolean; time: number; duration: number; speed: number } {
    return {
      playing: this.playing,
      time: this.action?.time ?? 0,
      duration: this.action?.getClip().duration ?? 0,
      speed: this.animationSpeed,
    }
  }

  getSourcePixels(id: string): { data: Uint8ClampedArray; width: number; height: number } | null {
    const record = this.findRecord(id)
    if (!record) return null
    const canvas = textureToCanvas(record.original)
    if (!canvas) return null
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    return {
      data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      width: canvas.width,
      height: canvas.height,
    }
  }

  setProcessed(id: string, data: Uint8ClampedArray, width: number, height: number): void {
    const record = this.findRecord(id)
    if (!record) return
    const canvas = imageDataToCanvas(data, width, height)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = COLOR_SLOTS.has(record.slot) ? THREE.SRGBColorSpace : THREE.NoColorSpace
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    record.canvas = canvas
    record.current = texture
    record.width = width
    record.height = height
    record.thumb = makeThumbnail(canvas)
    record.material[record.slot] = texture
    record.material.needsUpdate = true
  }

  getProcessedCanvas(id: string): HTMLCanvasElement | null {
    const record = this.findRecord(id)
    if (record?.canvas) return record.canvas
    if (!record) return null
    return textureToCanvas(record.current)
  }

  getSourceCanvas(id: string): HTMLCanvasElement | null {
    const record = this.records.get(id)
    if (!record) return null
    return textureToCanvas(record.original)
  }

  setCompare(before: boolean): void {
    for (const record of this.records.values()) {
      record.material[record.slot] = before ? record.original : record.current
      record.material.needsUpdate = true
    }
  }

  setBackground(color: string): void {
    this.backgroundTexture?.dispose()
    this.backgroundTexture = undefined
    this.scene.background = new THREE.Color(color)
    this.postMaterial.uniforms.uBackground.value.set(color)
  }

  setBackgroundExposure(value: number): void {
    this.scene.backgroundIntensity = Math.max(0, value)
  }

  setBackgroundImage(file: File): void {
    const url = URL.createObjectURL(file)
    this.objectUrls.push(url)
    new THREE.TextureLoader().load(url, (texture) => {
      this.backgroundTexture?.dispose()
      texture.colorSpace = THREE.SRGBColorSpace
      texture.mapping = THREE.EquirectangularReflectionMapping
      this.backgroundTexture = texture
      this.scene.background = texture
    })
  }

  togglePerspective(): boolean {
    if (this.camera === this.perspective) {
      this.camera = this.orthographic
      this.orthographic.position.copy(this.perspective.position)
      this.orthographic.quaternion.copy(this.perspective.quaternion)
    } else {
      this.camera = this.perspective
      this.perspective.position.copy(this.orthographic.position)
      this.perspective.quaternion.copy(this.orthographic.quaternion)
    }
    this.controls.object = this.camera
    this.controls.update()
    return this.camera === this.orthographic
  }

  roll(radians: number): void {
    this.camera.rotateZ(radians)
    this.controls.update()
  }

  resetCamera(): void {
    this.perspective.position.set(2.9, 1.9, 3.8)
    this.orthographic.position.set(2.9, 1.9, 3.8)
    this.controls.target.set(0, 0, 0)
    this.controls.object = this.camera
    this.controls.update()
  }

  private buildManager(files: File[]): { manager: THREE.LoadingManager; urls: Map<string, string> } {
    const urls = new Map<string, string>()
    for (const file of files) urls.set(file.name.toLowerCase(), URL.createObjectURL(file))
    const manager = new THREE.LoadingManager()
    manager.setURLModifier((url) => {
      const clean = decodeURIComponent(url.split('/').pop()?.split('?')[0] ?? '').toLowerCase()
      return urls.get(clean) ?? url
    })
    return { manager, urls }
  }

  private fitModel(object: THREE.Object3D): void {
    object.updateMatrixWorld(true)
    const box = new THREE.Box3()
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      const geometry = child.geometry
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      if (!geometry.boundingBox) return
      box.union(geometry.boundingBox.clone().applyMatrix4(child.matrixWorld))
    })
    if (box.isEmpty()) return
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const max = Math.max(size.x, size.y, size.z) || 1
    const scale = 2.4 / max
    object.scale.setScalar(scale)
    object.position.sub(center.multiplyScalar(scale))
    object.position.y += size.y * scale * 0.05
  }

  async loadFiles(files: File[]): Promise<string> {
    const { manager, urls } = this.buildManager(files)
    const find = (ext: string) => files.find((f) => f.name.toLowerCase().endsWith(ext))
    const gltf = find('.glb') ?? find('.gltf')
    const fbx = find('.fbx')
    const obj = find('.obj')
    const usd = find('.usdz') ?? find('.usda') ?? find('.usdc') ?? find('.usd')
    const stl = find('.stl')

    this.clearRoot(this.modelRoot)
    this.clearRoot(this.imageRoot)
    this.animatedTextures = []
    this.clips = []
    this.animationRoot = null

    try {
      if (gltf) {
        const loader = new GLTFLoader(manager)
        const gltfData = await loader.loadAsync(urls.get(gltf.name.toLowerCase())!)
        this.modelRoot.add(gltfData.scene)
        this.fitModel(gltfData.scene)
        this.clips = gltfData.animations ?? []
        this.animationRoot = gltfData.scene
      } else if (fbx) {
        const loader = new FBXLoader(manager)
        const object = await loader.loadAsync(urls.get(fbx.name.toLowerCase())!)
        this.modelRoot.add(object)
        this.fitModel(object)
        this.clips = object.animations ?? []
        this.animationRoot = object
      } else if (obj) {
        const mtl = find('.mtl')
        const objLoader = new OBJLoader(manager)
        if (mtl) {
          const mtlLoader = new MTLLoader(manager)
          const materials = await mtlLoader.loadAsync(urls.get(mtl.name.toLowerCase())!)
          materials.preload()
          objLoader.setMaterials(materials)
        }
        const object = await objLoader.loadAsync(urls.get(obj.name.toLowerCase())!)
        this.modelRoot.add(object)
        this.fitModel(object)
      } else if (usd) {
        const loader = new USDLoader(manager)
        const object = await loader.loadAsync(urls.get(usd.name.toLowerCase())!)
        this.modelRoot.add(object)
        this.fitModel(object)
        this.clips = object.animations ?? []
        this.animationRoot = object
      } else if (stl) {
        const loader = new STLLoader(manager)
        const geometry = await loader.loadAsync(urls.get(stl.name.toLowerCase())!)
        const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#cccccc', name: 'STL Mesh' }))
        this.modelRoot.add(mesh)
        this.fitModel(mesh)
      }

      const hasModel = Boolean(gltf || fbx || obj || usd || stl)
      const images = hasModel ? [] : files.filter((f) => /\.(png|jpe?g|bmp|tga|webp|gif|tiff?)$/i.test(f.name))
      if (images.length) await this.addImages(images)

      this.collectMaterials('model')
      this.setupAnimation()
      this.resetCamera()
      return `Loaded ${gltf?.name ?? fbx?.name ?? obj?.name ?? usd?.name ?? stl?.name ?? 'images'}${images.length ? ` + ${images.length} image(s)` : ''}`
    } finally {
      // Keep object URLs alive for textures that may still be decoding.
    }
  }

  async addImages(files: File[]): Promise<void> {
    const textures = await Promise.all(files.map((file) => new Promise<THREE.Texture>((resolve, reject) => {
      const url = URL.createObjectURL(file)
      this.objectUrls.push(url)
      if (/\.gif$/i.test(file.name)) {
        const image = new Image()
        image.onload = () => {
          const texture = new THREE.Texture(image)
          texture.colorSpace = THREE.SRGBColorSpace
          texture.magFilter = THREE.NearestFilter
          texture.needsUpdate = true
          this.animatedTextures.push(texture)
          resolve(texture)
        }
        image.onerror = reject
        image.src = url
        return
      }
      new THREE.TextureLoader().load(url, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.magFilter = THREE.NearestFilter
        resolve(texture)
      }, undefined, reject)
    })))
    const spacing = 1.8
    textures.forEach((texture, index) => {
      const material = new THREE.MeshStandardMaterial({
        map: texture,
        side: THREE.DoubleSide,
        roughness: 1,
        name: files[index]?.name.replace(/\.[^.]+$/, '') || `Image ${index + 1}`,
      })
      const geometry = new THREE.PlaneGeometry(1.6, 1.6)
      const plane = new THREE.Mesh(geometry, material)
      const columns = Math.ceil(Math.sqrt(textures.length))
      plane.position.set(
        ((index % columns) - (columns - 1) / 2) * spacing,
        (Math.floor(index / columns) - (Math.ceil(textures.length / columns) - 1) / 2) * spacing,
        0,
      )
      this.imageRoot.add(plane)
    })
    this.collectMaterials('image')
  }

  async exportModel(format: ModelExportFormat): Promise<{ blob: Blob; filename: string }> {
    this.setCompare(false)
    const root = this.modelRoot.children.length ? this.modelRoot : this.imageRoot

    if (format === 'glb') {
      const result = await new GLTFExporter().parseAsync(root, {
        binary: true, onlyVisible: true, animations: this.clips,
      })
      return {
        blob: new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' }),
        filename: 'pixelizer-model.glb',
      }
    }

    if (format === 'gltf') {
      const result = await new GLTFExporter().parseAsync(root, {
        binary: false, onlyVisible: true, embedImages: true, animations: this.clips,
      })
      return {
        blob: new Blob([JSON.stringify(result)], { type: 'model/gltf+json' }),
        filename: 'pixelizer-model.gltf',
      }
    }

    if (format === 'obj') {
      const obj = new OBJExporter().parse(root)
      const zip = new JSZip()
      zip.file('pixelizer-model.obj', obj)
      const materials: THREE.MeshStandardMaterial[] = []
      const seen = new Set<string>()
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const list = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of list) {
          if (material instanceof THREE.MeshStandardMaterial && !seen.has(material.uuid)) {
            seen.add(material.uuid)
            materials.push(material)
          }
        }
      })
      let mtl = ''
      for (const material of materials) {
        const name = material.name || 'material'
        const file = name.replace(/[^\w-]/g, '_')
        mtl += `newmtl ${name}\nKd 1 1 1\n`
        const canvas = material.map ? textureToCanvas(material.map) : null
        if (canvas) {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
          if (blob) {
            zip.file(`${file}.png`, blob)
            mtl += `map_Kd ${file}.png\n`
          }
        }
        mtl += '\n'
      }
      zip.file('pixelizer-model.mtl', mtl)
      return {
        blob: await zip.generateAsync({ type: 'blob' }),
        filename: 'pixelizer-model-obj.zip',
      }
    }

    const buffer = await new USDZExporter().parseAsync(root)
    return {
      blob: new Blob([buffer], { type: 'model/vnd.usdz+zip' }),
      filename: 'pixelizer-model.usdz',
    }
  }

  setPreview(enabled: boolean, scale: number, dither: number, usePalette: boolean): void {
    this.psxEnabled = enabled
    this.framePalette = usePalette
    this.previewScale = Math.max(1, Math.min(8, Math.round(scale)))
    this.postMaterial.uniforms.uDither.value = Math.max(0, Math.min(1, dither))
    this.postMaterial.uniforms.uUsePalette.value = enabled && usePalette ? 1 : 0
    this.resize()
  }

  setRenderPalette(colors: string[]): void {
    const old = this.lutTexture
    const texture = new THREE.DataTexture(buildFrameLut(colors), 1024, 32, THREE.RGBAFormat)
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.lutTexture = texture
    this.postMaterial.uniforms.tLut.value = texture
    this.postMaterial.uniforms.uUsePalette.value = this.psxEnabled && this.framePalette && colors.length > 0 ? 1 : 0
    old.dispose()
  }

  setRetroShading(enabled: boolean): void {
    for (const root of [this.modelRoot, this.imageRoot]) {
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of materials) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue
          if (this.retroApplied.get(material) === enabled) continue
          if (!this.originalMaterialProps.has(material)) {
            this.originalMaterialProps.set(material, {
              roughness: material.roughness,
              metalness: material.metalness,
              flatShading: material.flatShading,
              envMapIntensity: material.envMapIntensity,
            })
          }
          if (enabled) {
            material.roughness = 1
            material.metalness = 0
            material.flatShading = true
            material.envMapIntensity = 0
          } else {
            const original = this.originalMaterialProps.get(material)!
            material.roughness = original.roughness
            material.metalness = original.metalness
            material.flatShading = original.flatShading
            material.envMapIntensity = original.envMapIntensity
          }
          material.needsUpdate = true
          this.retroApplied.set(material, enabled)
        }
      })
    }
    this.retroEnabled = enabled
  }

  removeSlot(id: string): void {
    const record = this.records.get(id)
    if (!record) return
    record.material[record.slot] = null
    record.material.needsUpdate = true
    this.records.delete(id)
  }

  separateMaterials(): number {
    let changed = 0
    for (const root of [this.modelRoot, this.imageRoot]) {
      const seen = new Map<THREE.Material, THREE.Mesh[]>()
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material, index) => {
          if (!material) return
          const list = seen.get(material) ?? []
          list.push(object)
          seen.set(material, list)
          if (list.length === 2) {
            for (const mesh of list) {
              const clone = material.clone()
              if (Array.isArray(mesh.material)) mesh.material[index] = clone
              else mesh.material = clone
              changed++
            }
          } else if (list.length > 2) {
            const mesh = list[list.length - 1]
            const clone = material.clone()
            if (Array.isArray(mesh.material)) mesh.material[index] = clone
            else mesh.material = clone
            changed++
          }
        })
      })
    }
    return changed
  }

  assignTexture(id: string, file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const record = this.records.get(id)
      if (!record) { resolve(); return }
      const url = URL.createObjectURL(file)
      this.objectUrls.push(url)
      const loader = new THREE.TextureLoader()
      loader.load(url, (texture) => {
        texture.colorSpace = COLOR_SLOTS.has(record.slot) ? THREE.SRGBColorSpace : THREE.NoColorSpace
        texture.magFilter = THREE.NearestFilter
        const canvas = textureToCanvas(texture)
        record.original = texture
        record.current = texture
        record.canvas = canvas ?? undefined
        record.width = canvas?.width ?? 1
        record.height = canvas?.height ?? 1
        record.thumb = canvas ? makeThumbnail(canvas) : record.thumb
        record.material[record.slot] = texture
        record.material.needsUpdate = true
        record.placeholder = false
        resolve()
      }, undefined, reject)
    })
  }

  resetScene(): void {
    this.clearRoot(this.modelRoot)
    this.clearRoot(this.imageRoot)
    this.animatedTextures = []
    this.clips = []
    this.animationRoot = null
    this.createSample()
    this.collectMaterials('sample')
    this.setupAnimation()
  }

  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.controls.dispose()
    this.renderer.dispose()
    for (const url of this.objectUrls) URL.revokeObjectURL(url)
    this.renderer.domElement.remove()
  }
}
