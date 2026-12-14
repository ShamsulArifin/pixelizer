# PSX Pixelizer

A browser-based tool for pixelating and color-grading the textures on 3D models in real time, inspired by Puck's Pixelizer. Everything runs locally in your browser — nothing is uploaded.

## Layout

The interface follows Puck's Pixelizer: a large **3D Preview** with **Texture Preview** beneath it on the left, settings in two columns on the right, and the **Export All · Export on All · Export · Apply on All · Apply & view** button row along the bottom. The original 11-slot themes drive the beige pixel-styled UI.

Drag the divider between the preview column and the settings to resize them, and the divider between the **3D Preview** and **Texture Preview** to change their heights (the 3D viewer re-renders automatically).

A **START HERE — Quick Guide** panel at the top of the settings explains the four-step workflow and which models/textures give the best result. **Simple mode** (on by default) shows only the essential controls; click the mode button in the header to reveal all advanced panels (Color, Blur, Preview, Theme Editor, Background/Skybox, Hotkeys).

## Run

```bash
npm install
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`). For a production build: `npm run build && npm run preview`.

A sample scene with two textured meshes loads immediately, so you can try the effects without importing anything.

## Features

- **Texture Preview panel** — shows the generated texture at its real output resolution with the theme's "Texture preview background" color, Fit/1×/2×/4× zoom, a refresh button, and an original/generated label that follows the Before toggle.
- **PSX preview mode** — the 3D viewport is rendered into a low-resolution framebuffer, upscaled with nearest-neighbour, then quantized to the active palette with ordered dithering across the whole frame. Flat shading, disabled specular/metalness, and a clean background complete the retro look. This is **off by default** — like the original tool, the PSX look comes mainly from palette quantization plus light dithering on the texture (`Pixelation Size 1`, `Palette Impact 100%`, `Dithering Strength 10%`). Turn it on only if you additionally want a chunky low-resolution framebuffer. **Bake look into texture** (on by default) applies the frame dither and 5-bit colour depth to the texture data itself, so the Texture Preview, the 3D render, and exported PNG/GLB files share the same look.
- **Live texture editing on 3D models** — changes appear on the model as you move sliders (auto-update, 90 ms debounce).
- **Materials / texturing** — multi-material model parsing, a material list with thumbnails, per-material texture selection, `+ Texture` to attach loose images, batch image import, drag-free manual texture assignment for exports that lost their material links, and **Apply to All** to push the current settings to every material.
- **Effects** — `Pixel Size`, `Pixelization` strength, `Max Texture Size` (typed input), palette quantization with `Palette Impact` and on/off toggle, ordered (Bayer 4×4 / 8×8) and Floyd–Steinberg dithering with strength, brightness, exposure, contrast, saturation, color tint, and blur radius.
- **131 palettes** — the original `.hex` palette library copied from the demo, with favorites, filtering, list/grid views, editor, **Recolor Settings** (hue/saturation/brightness), and `.hex` / `.pal` import.
- **Material management** — load model/textures, assign a texture to the selected slot, add empty materials, separate shared materials, remove materials, and handle multi-material/skinned meshes.
- **Animation playback** — clip list with play/pause/stop, speed, and timeline scrub for GLB/FBX/USD models with animation clips.
- **Background / Skybox** — load an equirectangular background image with exposure, or clear back to the theme color.
- **Languages & hotkeys** — English, Polish, Spanish, German UI; configurable keyboard shortcuts stored locally.
- **Animated GIF textures** — GIFs loaded as textures update frame-by-frame in the preview.
- **10 themes** — the original 11-slot theme format, live theme editor, `.txt` import, and localStorage persistence.
- **Camera** — orbit, zoom, pan, roll, perspective/orthographic toggle, reset, fullscreen, and before/after comparison.
- **Export** — *Current PNG* saves the selected processed texture as PNG; *All (ZIP)* saves every processed texture as PNGs in a ZIP (browsers cannot pick an arbitrary output folder). *↓ Model* exports the model with processed textures baked in, with a format picker: **GLB**, **glTF**, **OBJ+MTL** (ZIP with textures), and **USDZ** — all importable by Unreal Engine. FBX is not offered because browsers have no practical FBX exporter; re-export from Unreal if you need FBX specifically. With **Retro preview** on, exported materials are diffuse (`metallicFactor: 0`, `roughness: 1`) so they do not turn into bright metal in viewers with environment lighting. Online glTF viewers use their own lighting/exposure, so their brightness will not exactly match the editor's dark stylized viewport.

## Model formats

| Format | Loader | Notes |
|---|---|---|
| `.glb` / `.gltf` | `GLTFLoader` | **Recommended.** Textures embedded in `.glb`; sidecar textures resolved from the files you select. For a `.gltf` with `scene.bin` + `textures/` folder, use **Load Folder** and pick the whole folder (e.g. `medieval_sword`). |
| `.fbx` | `FBXLoader` | Static meshes with UVs and embedded/external textures. |
| `.obj` + `.mtl` | `OBJLoader` + `MTLLoader` | Textures referenced by the `.mtl` file; select all files together. |
| `.usd` / `.usda` / `.usdc` / `.usdz` | `USDLoader` | Best-effort (experimental in both Unreal and Three.js). |
| `.stl` | `STLLoader` | Geometry only (no UVs/materials); assign a texture manually. |
| Images | `TextureLoader` | PNG/JPG/BMP/WebP/GIF/TIFF — shown as textured planes. |

`public/test-assets/` contains a tiny OBJ + MTL + PNG set for verifying external texture loading, `plain.obj` (no texture — select it and use **Assign Texture** to put a texture on the model), and `Soldier.glb` (skinned character with 4 clips) for verifying skeletal mesh support.

### Best workflow from Unreal Engine

1. Enable **glTF Exporter** (`Edit → Plugins`).
2. Right-click the mesh → `Asset Actions → Export` → choose **glTF (.glb)**.
3. In the export options, enable **Bake Material Inputs** so Unreal material graphs become real texture maps.
4. Load the `.glb` here and start editing.

FBX and OBJ export natively, but Unreal material graphs generally do not survive the export. In that case, export the texture maps separately and use **Assign Texture** to attach them to the material slot in this tool. Materials with no embedded texture show as `NO TEXTURE — ASSIGN` and are skipped by the effects until you assign the original texture — exactly like the video's workflow of loading the texture separately with "Load Texture".

### Skeletal meshes

Skeletal characters load from **FBX** (native Unreal skeletal mesh + animation export) and **GLB/glTF** (glTF Exporter, Skeletal Mesh + Animation Sequence, ideally with *Bake Material Inputs*). They render in bind pose — there is no playback timeline, but the rig is preserved for export:

- A **Rig** badge in the Materials panel shows skinned mesh, bone, and clip counts.
- Textures on skinned materials are editable exactly like static meshes.
- **GLB / glTF** model export includes the skeleton and animation clips, ready to import back into Unreal.
- **OBJ+MTL** and **USDZ** are disabled while a skeleton is loaded, since those formats cannot store skinning.

## Processing details

The pipeline runs in a Web Worker so the UI stays responsive:

1. Resize to `Max Texture Size` with area averaging (nearest-neighbour upscale for pixel blocks).
2. Pixelation: block downscale + upscale, blended by `Pixelization` strength.
3. Box blur (if radius > 0).
4. Brightness / exposure / contrast / saturation / tint.
5. Palette quantization using a 5-bit-per-channel nearest-color lookup table (O(1) per pixel), with `Palette Impact` blending and the selected dithering algorithm.
6. Original alpha is preserved to avoid transparency artifacts.

Output becomes a `THREE.CanvasTexture` with nearest filtering, applied directly to the material.

## Project layout

```
src/
  processing/   pipeline, Web Worker, worker client + batch processing
  viewer/       Three.js scene, camera, model loaders, material/texture handling
  components/   toolbar, effect panels, material panel, palette/theme editors
  App.tsx       state, live updates, import/export orchestration
public/
  palettes.json   131 palettes extracted from the demo
  themes.json     10 themes + 11 slot names extracted from the demo
  test-assets/    minimal OBJ/MTL/PNG sample
```
