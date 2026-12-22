import * as THREE from 'three'
import { EXTRAS_LAYER } from './edges.js'
import { createGlowShadow } from './glowShadow.js'
import { MAX_GLOWS } from './nmmMaterial.js'
import { glowPalettes } from './palettes.js'

// OSL means "object source lighting": coloured light from something on the model,
// such as a glowing gem, an eye or a plasma gun.
const GLOW_ZONES = ['Faint glow', 'Middle glow', 'Bright glow', 'Hot centre'] // outside to inside
const NO_LIMIT = { layers: 4, blended: false }

export function setupGlow({ material, renderer, scene, camera, canvas, getMeshes, onPlacing, onChange, render }) {
  const { glowColors, glowPosition, glowReach, glowLayers, glowSoftness, glowShadow } = material.uniforms
  const onBox = document.querySelector('#glow-on')
  const options = document.querySelector('#glow-options')
  const glowMenu = document.querySelector('#glow-list')
  const addButton = document.querySelector('#add-glow')
  const removeButton = document.querySelector('#remove-glow')
  const colorMenu = document.querySelector('#glow-colors')
  const reach = document.querySelector('#glow-reach')
  const height = document.querySelector('#glow-height')
  const placeButton = document.querySelector('#place-glow')
  const message = document.querySelector('#glow-message')
  const shadowBox = document.querySelector('#glow-shadows')

  // "source" is which shape the glow sits on, and where on that shape.
  const makeGlow = (palette = 0) => ({ palette, reach: 130, height: 25, source: null })
  let glows = [makeGlow()]
  let selected = 0 // which glow the controls change
  let placing = false
  let stage = NO_LIMIT // the painting guide can show only some of the glow

  // A small bead shows where each light comes from. Beads are left out of saved pictures.
  const beadShape = new THREE.SphereGeometry(0.045, 24, 16)
  const beads = Array.from({ length: MAX_GLOWS }, () => {
    const bead = new THREE.Mesh(beadShape, new THREE.MeshBasicMaterial())
    bead.visible = false
    bead.layers.set(EXTRAS_LAYER)
    scene.add(bead)
    return bead
  })
  const shadows = [] // made only when needed, because each one uses graphics memory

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

  const placed = () => glows.filter(({ source }) => source !== null)
  const isOn = () => onBox.checked && placed().length > 0

  // Runs before every redraw, so each glow stays on its shape while the shape turns.
  function update() {
    const visible = isOn() && stage.layers > 0
    glowLayers.value = visible ? stage.layers : 0
    glowSoftness.value = stage.blended ? 0.08 : 0
    material.uniforms.glowShadowOn.value = shadowBox.checked
    if (visible) scene.updateMatrixWorld()
    for (let i = 0; i < MAX_GLOWS; i++) {
      const glow = glows[i]
      const shown = visible && Boolean(glow?.source)
      beads[i].visible = shown
      glowReach.value[i] = shown ? glow.reach / 100 : 0 // 0 switches this glow off
      if (!shown) continue
      const { mesh, point, normal } = glow.source
      const position = glowPosition.value[i]
      mesh.localToWorld(position.copy(normal).multiplyScalar(glow.height / 100).add(point))
      beads[i].position.copy(position)
      if (shadowBox.checked) {
        shadows[i] ??= createGlowShadow(renderer, scene)
        glowShadow.value[i] = shadows[i].texture
        shadows[i].update(position, getMeshes())
      }
    }
  }

  // Shows the selected glow's settings, and sends every glow's colours to the shader.
  function refresh() {
    const glow = glows[selected]
    options.hidden = !onBox.checked
    colorMenu.querySelector(`input[value="${glow.palette}"]`).checked = true
    reach.value = glow.reach
    height.value = glow.height
    document.querySelector('#glow-reach-value').value = `${reach.value}%`
    document.querySelector('#glow-height-value').value = `${height.value}%`
    glows.forEach(({ palette }, i) => {
      const { colors } = glowPalettes[palette]
      colors.forEach((color, layer) => glowColors.value[i * 4 + layer].set(color))
      beads[i].material.color.set(colors[3])
    })
    glowPalettes[glow.palette].colors.forEach((color, layer) => {
      swatches[layer].style.backgroundColor = color
    })

    glowMenu.replaceChildren(
      ...glows.map(({ palette }, index) => {
        const label = document.createElement('label')
        const choice = document.createElement('input')
        choice.type = 'radio'
        choice.name = 'glow-number'
        choice.value = index
        choice.checked = index === selected
        label.append(choice, `Glow ${index + 1}: ${glowPalettes[palette].name}`)
        return label
      }),
    )
    addButton.disabled = placing || glows.length === MAX_GLOWS
    addButton.textContent = glows.length === MAX_GLOWS ? `${MAX_GLOWS} glows is the limit` : 'Add another glow'
    removeButton.hidden = glows.length === 1
    render()
  }

  function remove(index) {
    glows.splice(index, 1)
    selected = Math.min(selected, glows.length - 1)
  }

  function setPlacing(active) {
    placing = active
    placeButton.textContent = active ? 'Cancel' : 'Place glow'
    message.textContent = active ? 'Now click on the model where the light should be.' : ''
    canvas.style.cursor = active ? 'crosshair' : ''
    // You cancelled a new glow before giving it a place.
    if (!active && glows.length > 1 && !glows[selected].source) remove(selected)
    onPlacing(active)
    refresh()
    onChange()
  }

  // Build the colour choices and the colour key.
  glowPalettes.forEach((palette, index) => {
    const label = document.createElement('label')
    const choice = document.createElement('input')
    choice.type = 'radio'
    choice.name = 'glow-palette'
    choice.value = index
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
    if (onBox.checked) glows[0].source ??= findStart()
    else if (placing) setPlacing(false)
    refresh()
  })
  glowMenu.addEventListener('change', (event) => {
    const glow = glows[Number(event.target.value)]
    if (placing) setPlacing(false) // this can remove an unplaced glow
    selected = Math.max(glows.indexOf(glow), 0)
    refresh()
    glowMenu.querySelector('input:checked').focus()
  })
  addButton.addEventListener('click', () => {
    glows.push(makeGlow((glows.at(-1).palette + 1) % glowPalettes.length))
    selected = glows.length - 1
    setPlacing(true)
  })
  removeButton.addEventListener('click', () => {
    const glow = glows[selected]
    if (placing) setPlacing(false)
    if (glows.includes(glow)) remove(glows.indexOf(glow))
    refresh()
    onChange()
  })
  colorMenu.addEventListener('change', (event) => {
    glows[selected].palette = Number(event.target.value)
    refresh()
  })
  shadowBox.addEventListener('change', refresh)
  reach.addEventListener('input', () => {
    glows[selected].reach = reach.valueAsNumber
    refresh()
  })
  height.addEventListener('input', () => {
    glows[selected].height = height.valueAsNumber
    refresh()
  })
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
    glows[selected].source = found
    setPlacing(false)
  })
  refresh()

  return {
    update,
    isOn,
    // One paint for each glow colour in use.
    getPaints(layer) {
      const used = [...new Set(placed().map(({ palette }) => glowPalettes[palette]))]
      return used.map(({ name, colors }) => ({
        name: used.length > 1 ? `${name} ${GLOW_ZONES[layer].toLowerCase()}` : GLOW_ZONES[layer],
        color: colors[layer],
      }))
    },
    showStage(newStage) {
      stage = newStage ?? NO_LIMIT
      render()
    },
    hideBeads: () => beads.forEach((bead) => (bead.visible = false)),
    isPlacing: () => placing,
    stopPlacing: () => placing && setPlacing(false),
    // Used when you save or load a project.
    save: () =>
      placed().map(({ palette, reach, height, source }) => ({
        palette: glowPalettes[palette].name,
        reach,
        height,
        shape: source.mesh.name,
        point: source.point.toArray(),
        normal: source.normal.toArray(),
      })),
    load(list) {
      glows = list.map(({ palette, reach, height, shape, point, normal }) => ({
        palette: glowPalettes.findIndex(({ name }) => name === palette),
        reach,
        height,
        source: {
          mesh: getMeshes().find((mesh) => mesh.name === shape),
          point: new THREE.Vector3(...point),
          normal: new THREE.Vector3(...normal).normalize(),
        },
      }))
      if (glows.length === 0) glows = [{ ...makeGlow(), source: onBox.checked ? findStart() : null }]
      selected = 0
      refresh()
    },
    // The old spots are meaningless on a different model, so start again with one glow.
    modelChanged() {
      if (placing) setPlacing(false)
      glows = [{ ...glows[0], source: onBox.checked ? findStart() : null }]
      selected = 0
      refresh()
    },
  }
}
