import * as THREE from 'three'
import { EXTRAS_LAYER } from './edges.js'
import { createGlowShadow } from './glowShadow.js'
import { glowPalettes } from './palettes.js'

// OSL means "object source lighting": coloured light from something on the model,
// such as a glowing gem, an eye or a plasma gun.
const GLOW_ZONES = ['Faint glow', 'Middle glow', 'Bright glow', 'Hot centre'] // outside to inside
const NO_LIMIT = { layers: 4, blended: false }

export function setupGlow({ material, renderer, scene, camera, canvas, getMeshes, onPlacing, render }) {
  const { glowColors, glowPosition, glowReach, glowLayers, glowSoftness } = material.uniforms
  const menu = document.querySelector('#glow-menu')
  const onBox = document.querySelector('#glow-on')
  const options = document.querySelector('#glow-options')
  const colorMenu = document.querySelector('#glow-colors')
  const reach = document.querySelector('#glow-reach')
  const height = document.querySelector('#glow-height')
  const placeButton = document.querySelector('#place-glow')
  const message = document.querySelector('#glow-message')
  const shadowBox = document.querySelector('#glow-shadows')
  const shadow = createGlowShadow(renderer, scene)
  material.uniforms.glowShadow.value = shadow.texture

  let source = null // which shape the glow sits on, and where on that shape
  let placing = false
  let stage = NO_LIMIT // the painting guide can show only some of the glow

  // A small bead shows where the light comes from. It is left out of saved pictures.
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 16), new THREE.MeshBasicMaterial())
  bead.visible = false
  bead.layers.set(EXTRAS_LAYER)
  scene.add(bead)

  const raycaster = new THREE.Raycaster()
  function findSurface(x, y) {
    // Fire an invisible straight line from your eye. x and y go from -1 to 1 across the view.
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera)
    const [hit] = raycaster.intersectObjects(getMeshes(), false)
    if (!hit) return null
    return { mesh: hit.object, point: hit.object.worldToLocal(hit.point.clone()), normal: hit.face.normal.clone() }
  }

  // Look for a starting spot near the middle of the view.
  function findStart() {
    camera.updateMatrixWorld()
    for (const mesh of getMeshes()) mesh.updateMatrixWorld()
    const spots = []
    for (let x = -4; x <= 4; x++) for (let y = -2; y <= 2; y++) spots.push([x / 6, y / 6])
    spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    for (const [x, y] of spots) {
      const found = findSurface(x, y)
      if (found) return found
    }
    return null
  }

  const colors = () => glowPalettes[colorMenu.querySelector('input:checked').value].colors
  const isOn = () => onBox.checked && source !== null

  // Runs before every redraw, so the glow stays on its shape while the shape turns.
  function update() {
    const visible = isOn() && stage.layers > 0
    glowLayers.value = visible ? stage.layers : 0
    glowSoftness.value = stage.blended ? 0.08 : 0
    bead.visible = visible
    if (!visible) return
    scene.updateMatrixWorld()
    glowPosition.value.copy(source.normal).multiplyScalar(height.valueAsNumber / 100).add(source.point)
    source.mesh.localToWorld(glowPosition.value)
    bead.position.copy(glowPosition.value)
    material.uniforms.glowShadowOn.value = shadowBox.checked
    if (shadowBox.checked) shadow.update(glowPosition.value, getMeshes())
  }

  function refresh() {
    options.hidden = !onBox.checked
    glowReach.value = reach.valueAsNumber / 100
    document.querySelector('#glow-reach-value').value = `${reach.value}%`
    document.querySelector('#glow-height-value').value = `${height.value}%`
    colors().forEach((color, index) => {
      glowColors.value[index].set(color)
      swatches[index].style.backgroundColor = color
    })
    bead.material.color.set(colors()[3])
    render()
  }

  function setPlacing(active) {
    placing = active
    placeButton.textContent = active ? 'Cancel' : 'Place glow'
    message.textContent = active ? 'Now click on the model where the light should be.' : ''
    canvas.style.cursor = active ? 'crosshair' : ''
    onPlacing(active)
  }

  // Build the colour choices and the colour key.
  glowPalettes.forEach((palette, index) => {
    const label = document.createElement('label')
    const choice = document.createElement('input')
    choice.type = 'radio'
    choice.name = 'glow-palette'
    choice.value = index
    choice.checked = index === 0
    label.append(choice, palette.name)
    colorMenu.append(label)
  })
  const swatches = GLOW_ZONES.map((name) => {
    const item = document.createElement('li')
    const swatch = document.createElement('span')
    swatch.className = 'swatch'
    item.append(swatch, name)
    document.querySelector('#glow-key').prepend(item) // brightest first
    return swatch
  })

  onBox.addEventListener('change', () => {
    if (onBox.checked) source ??= findStart()
    else if (placing) setPlacing(false)
    refresh()
  })
  colorMenu.addEventListener('change', refresh)
  shadowBox.addEventListener('change', refresh)
  reach.addEventListener('input', refresh)
  height.addEventListener('input', refresh)
  placeButton.addEventListener('click', () => setPlacing(!placing))
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && placing) setPlacing(false)
  })
  canvas.addEventListener('pointerdown', (event) => {
    if (!placing || event.button !== 0) return
    const box = canvas.getBoundingClientRect()
    const found = findSurface(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    )
    if (!found) {
      message.textContent = 'That missed the model. Try again.'
      return
    }
    source = found
    setPlacing(false)
    render()
  })
  refresh()

  return {
    update,
    isOn,
    getPaint: (number) => ({ name: GLOW_ZONES[number], color: colors()[number] }),
    showStage(newStage) {
      stage = newStage ?? NO_LIMIT
      render()
    },
    hideBead: () => (bead.visible = false),
    isPlacing: () => placing,
    stopPlacing: () => placing && setPlacing(false),
    // The old spot is meaningless on a different model, so find a new one.
    modelChanged() {
      if (placing) setPlacing(false)
      source = onBox.checked ? findStart() : null
      render()
    },
  }
}
