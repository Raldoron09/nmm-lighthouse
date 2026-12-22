import * as THREE from 'three'
import { fromLight, toLight } from './colorMath.js'

const NORMAL_RADIUS = 0.024 // how far around each point to look. Models are about 3 wide

// The colour for dark lines: a palette's deep shadow, but closer to black.
export const getRecessColor = (deepShadow) => fromLight(toLight(deepShadow).map((light) => light * 0.4))

// Recess shading: dark lines in gaps, grooves and joins.
// First it draws how far away everything is. The model's shader then looks around each point.
// Where the nearby surface rises on the other side, the point must lie in a recess.
// This also works where two separate pieces only touch or overlap.
export function setupRecess({ material, renderer, scene, camera, render, isNeeded }) {
  const onBox = document.querySelector('#recess-on')
  const width = document.querySelector('#recess-width')
  const detail = document.querySelector('#recess-detail')
  const options = document.querySelector('#recess-options')
  const { uniforms } = material
  let stageShows = true
  let marked = false // the guide marks the lines in pink

  const target = new THREE.WebGLRenderTarget(1, 1)
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType)
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false })
  const size = new THREE.Vector2()

  // Runs just before every picture is drawn.
  function update() {
    const show = onBox.checked && stageShows
    uniforms.recessOn.value = show
    if (!show && !isNeeded()) return // rust uses the recesses too
    renderer.getDrawingBufferSize(size)
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)

    const { background, overrideMaterial } = scene
    const layers = camera.layers.mask
    scene.background = null
    scene.overrideMaterial = depthOnly
    camera.layers.set(0) // only the model, not edge lines or beads
    uniforms.recessDepth.value = null // never read and draw the same picture at once
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    camera.layers.mask = layers
    scene.background = background
    scene.overrideMaterial = overrideMaterial

    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    uniforms.recessDepth.value = target.depthTexture
    uniforms.recessLens.value.set(tall * camera.aspect, tall, camera.near, camera.far)
    uniforms.recessSize.value.copy(size)
  }

  function refresh() {
    options.hidden = !onBox.checked
    document.querySelector('#recess-width-value').value = `${width.value}%`
    document.querySelector('#recess-detail-value').value = `${detail.value}%`
    uniforms.recessRadius.value = NORMAL_RADIUS * (width.valueAsNumber / 100)
    // More detail means that shallower dips count too.
    uniforms.recessLimit.value = 0.3 * (0.03 / 0.3) ** (detail.valueAsNumber / 100)
    uniforms.recessMarked.value = marked
    render()
  }
  onBox.addEventListener('change', refresh)
  for (const slider of [width, detail]) slider.addEventListener('input', refresh)
  refresh()

  return {
    update,
    isOn: () => onBox.checked,
    showStage(show, mark = false) {
      stageShows = show
      marked = mark
      refresh()
    },
  }
}
