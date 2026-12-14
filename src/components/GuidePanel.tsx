import { Section } from './Controls'

export function GuidePanel({ advanced }: { advanced: boolean }) {
  return (
    <div className="guide-wrap">
    <Section title={advanced ? 'START HERE — Quick Guide' : 'START HERE — Quick Guide (click to read)'} defaultOpen={false}>
      <div className="guide">
        <div className="guide-steps">
          <div className="guide-step"><b>1</b><span><strong>Load your asset.</strong> Use <em>Load Model</em> for GLB / FBX / OBJ / USD / STL, or <em>Load Textures</em> for a loose image. Use <em>Load Folder</em> if your .gltf has a <code>scene.bin</code> and <code>textures/</code> folder.</span></div>
          <div className="guide-step"><b>2</b><span><strong>Attach the texture.</strong> If a material says <code>NO TEXTURE — ASSIGN</code>, select it and click <em>Assign Texture</em>, then pick the original texture file. Effects are skipped until a real texture is attached.</span></div>
          <div className="guide-step"><b>3</b><span><strong>Pick a palette and tune.</strong> A good starting point is <code>Pixel size 1</code>, <code>Palette impact 100%</code>, <code>Dither 10%</code>. Use <em>Before</em> to compare.</span></div>
          <div className="guide-step"><b>4</b><span><strong>Export.</strong> <em>Export</em> saves the selected texture as PNG, <em>Export All</em> saves every texture as a ZIP, and <em>Export Model</em> writes a GLB/glTF/OBJ/USDZ with the processed textures baked in.</span></div>
        </div>

        <div className="guide-subtitle">WHAT GIVES THE BEST RESULT</div>
        <ul className="guide-list">
          <li><strong>Textured models, not flat-color ones.</strong> The effect works on existing texture detail. Flat-colored low-poly assets only change color, which can look plain.</li>
          <li><strong>Source textures 512–2048 px</strong> with painted detail (scratches, panels, noise, gradients). Very small or perfectly smooth textures give nothing to dither.</li>
          <li><strong>Use a base-color / diffuse map.</strong> Normal, roughness and metallic maps are data, not color — don't run the palette over them.</li>
          <li><strong>From Unreal:</strong> export <code>.glb</code> with the glTF Exporter and <em>Bake Material Inputs</em> enabled. FBX/OBJ usually lose material graphs, so attach the texture maps manually.</li>
          <li><strong>Palettes:</strong> <code>15p-dx</code> or <code>zughy-32</code> are good general PSX palettes. Dither 5–20% is usually enough; more becomes noisy.</li>
          <li><strong>Pixel size 1</strong> keeps fine detail. Raise it only if you want chunky blocks. The resolution slider controls the final texture size.</li>
        </ul>

        <div className="guide-subtitle">IF SOMETHING LOOKS WRONG</div>
        <ul className="guide-list">
          <li>Model is white/blocky → its material has no texture; use <em>Assign Texture</em>.</li>
          <li>Texture is too noisy → lower <em>Dithering Strength</em> or set <em>Dither mode</em> to Off.</li>
          <li>Dither does nothing → raise <em>Palette Impact</em> or use a larger texture / Max Texture Size.</li>
          <li>Export looks brighter than the editor → online viewers use their own lighting/exposure; the texture data is the same.</li>
        </ul>
      </div>
    </Section>
    </div>
  )
}
