import * as THREE from 'three'
import { createPartHighlight } from './partHighlight.js'
import { listPalettes, onPalettesChanged } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'

// Lets you give parts of the model their own material: metal, leather, cloth or gem.
// Every triangle has a "metal" number: 0 = the main palette, 1 = the first palette, and so on.
export function setupParts({ scene, render, stage, canvas, pickTriangle, getMeshes, getEveryMesh, isBusy, onStart, onChange }) {
  const startButton = document.querySelector('#paint-parts')
  const options = document.querySelector('#parts-options')
  const metalMenu = document.querySelector('#part-metal')
  const toolMenu = document.querySelector('#part-tools')
  const edgeSlider = document.querySelector('#part-edge')
  const brushSlider = document.querySelector('#part-brush')
  const clearButton = document.querySelector('#parts-clear')
  const message = document.querySelector('#parts-message')

  let active = false
  let press = null // where a click started, so a drag can still rotate the view
  let painting = false // true during a brush stroke
  const highlight = createPartHighlight(scene)
  let pointedAt = null // the part under the mouse, so we only work it out once
  let pointer = null // the latest mouse move, handled once per screen refresh

  function buildMenu() {
    const before = metalMenu.value
    metalMenu.replaceChildren(new Option('Main palette (erase)', 0))
    for (const id of surfaceIds) {
      const group = document.createElement('optgroup')
      group.label = surfaces[id].label
      for (const { slot, palette } of listPalettes()) {
        if (palette.surface === id) group.append(new Option(palette.name, slot + 1))
      }
      metalMenu.append(group)
    }
    metalMenu.value = before
    if (metalMenu.selectedIndex < 0) metalMenu.value = 0 // that palette was deleted
  }
  buildMenu()
  onPalettesChanged(buildMenu)
  metalMenu.value = listPalettes().find(({ palette }) => palette.name === 'Gold').slot + 1

  const tool = () => toolMenu.querySelector('input:checked').value

  function refresh() {
    options.hidden = !active
    startButton.textContent = active ? 'Stop painting parts' : 'Paint parts'
    startButton.classList.toggle('locked', active)
    document.querySelector('#part-edge-row').hidden = tool() !== 'area'
    document.querySelector('#part-brush-row').hidden = tool() !== 'brush'
    document.querySelector('#part-edge-value').value = `${edgeSlider.value}°`
    document.querySelector('#part-brush-value').value = `${brushSlider.value}%`
    canvas.style.cursor = active ? 'crosshair' : ''
    message.textContent =
      tool() === 'brush'
        ? 'Drag on the model to paint. Drag beside it to rotate.'
        : 'Click the model to paint. Drag to rotate.'
  }

  // ---------- Finding triangles ----------

  function findHit(event) {
    const box = canvas.getBoundingClientRect()
    return pickTriangle(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
      getMeshes(),
    )
  }

  // Start at one triangle and keep stepping to its neighbours while "allowed" says yes.
  function spread(mesh, first, allowed) {
    const { neighbours } = mesh.geometry.userData.surface
    const seen = new Uint8Array(neighbours.length / 3)
    const found = [first]
    seen[first] = 1
    for (let i = 0; i < found.length; i++) {
      for (let k = 0; k < 3; k++) {
        const next = neighbours[found[i] * 3 + k]
        if (next < 0 || seen[next] || !allowed(found[i], next)) continue
        seen[next] = 1
        found.push(next)
      }
    }
    return found
  }

  function pick(hit) {
    const mesh = hit.object
    if (tool() === 'piece') return spread(mesh, hit.faceIndex, () => true)

    const { direction } = mesh.geometry.userData.surface
    if (tool() === 'area') {
      const limit = Math.cos(THREE.MathUtils.degToRad(edgeSlider.valueAsNumber))
      return spread(mesh, hit.faceIndex, (f, g) => {
        const similar =
          direction[f * 3] * direction[g * 3] +
          direction[f * 3 + 1] * direction[g * 3 + 1] +
          direction[f * 3 + 2] * direction[g * 3 + 2]
        return similar >= limit
      })
    }

    // Brush: joined triangles whose middle is inside a ball around the mouse.
    const centre = mesh.worldToLocal(hit.point.clone())
    const radius = brushSlider.valueAsNumber / 100
    const points = mesh.geometry.attributes.position.array
    const inside = (f) => {
      let total = 0
      for (let n = 0; n < 3; n++) {
        const middle = (points[f * 9 + n] + points[f * 9 + 3 + n] + points[f * 9 + 6 + n]) / 3
        total += (middle - centre.getComponent(n)) ** 2
      }
      return total <= radius * radius
    }
    return spread(mesh, hit.faceIndex, (_, g) => inside(g))
  }

  // ---------- Changing metals ----------

  // Sends new metal numbers to the graphics card, for the surface and its edge lines.
  function send(mesh) {
    const metals = mesh.geometry.attributes.metal
    metals.needsUpdate = true
    for (const line of mesh.children) {
      const lineMetals = line.geometry.attributes.metal
      line.geometry.userData.faces.forEach((f, edge) => {
        lineMetals.array.fill(metals.array[f * 3], edge * 4, edge * 4 + 4)
      })
      lineMetals.needsUpdate = true
    }
  }

  function apply(mesh, faces, metal) {
    const metals = mesh.geometry.attributes.metal.array
    let changed = false
    for (const f of faces) {
      if (metals[f * 3] === metal) continue
      metals.fill(metal, f * 3, f * 3 + 3)
      changed = true
    }
    if (!changed) return
    send(mesh)
    onChange()
  }

  function clear() {
    for (const mesh of getMeshes()) {
      mesh.geometry.attributes.metal.array.fill(0)
      send(mesh)
    }
    onChange()
  }

  // ---------- Showing what a click would change ----------

  function hideHighlight() {
    if (highlight.hide()) render()
  }

  function forgetPointer() {
    pointer = null
    pointedAt = null
    hideHighlight()
  }

  function point() {
    const event = pointer
    pointer = null
    if (!event || !active || painting || press || isBusy()) return
    const hit = findHit(event)
    if (!hit) {
      pointedAt = null
      hideHighlight()
      return
    }
    // Still on the same part? Then there is nothing new to work out.
    const settings = `${tool()} ${edgeSlider.value}`
    if (tool() !== 'brush' && pointedAt?.mesh === hit.object && pointedAt.settings === settings && pointedAt.inside[hit.faceIndex]) return
    const faces = pick(hit)
    const inside = new Uint8Array(hit.object.geometry.attributes.metal.count / 3)
    for (const f of faces) inside[f] = 1
    pointedAt = { mesh: hit.object, settings, inside }
    highlight.show(hit.object, faces)
    render()
  }

  // ---------- Mouse ----------

  function paint(event) {
    const hit = findHit(event)
    if (hit) apply(hit.object, pick(hit), Number(metalMenu.value))
  }

  // "true" at the end means this runs first, before the controls that rotate the view.
  stage.addEventListener('pointerdown', (event) => {
    if (!active || isBusy() || event.target !== canvas || event.button !== 0 || !event.isPrimary) return
    hideHighlight() // so you can see the real colours
    if (tool() !== 'brush') {
      press = { x: event.clientX, y: event.clientY }
      return
    }
    if (!findHit(event)) return // beside the model: rotate as usual
    event.stopPropagation() // on the model: paint, do not rotate
    canvas.setPointerCapture(event.pointerId)
    painting = true
    paint(event)
  }, true)

  stage.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return
    if (painting) paint(event)
    else if (active && event.buttons === 0) {
      if (event.target !== canvas) {
        forgetPointer()
        return
      }
      if (!pointer) requestAnimationFrame(point)
      pointer = event
    }
  }, true)
  stage.addEventListener('pointerleave', forgetPointer)

  stage.addEventListener('pointerup', (event) => {
    painting = false
    if (!press) return
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    press = null
    if (moved > 4) pointedAt = null // that was a drag, not a click
    else paint(event)
  }, true)

  stage.addEventListener('pointercancel', () => {
    painting = false
    press = null
  }, true)

  function setActive(on) {
    active = on
    if (on) onStart()
    else forgetPointer()
    refresh()
  }

  startButton.addEventListener('click', () => setActive(!active))
  toolMenu.addEventListener('change', refresh)
  edgeSlider.addEventListener('input', refresh)
  brushSlider.addEventListener('input', refresh)
  clearButton.addEventListener('click', clear)
  refresh()

  return {
    stop: () => active && setActive(false),
    isPainting: () => painting,
    hideHighlight,
    // Which metal numbers are on screen now.
    usedMetals() {
      const used = [] // one tick for each number
      for (const mesh of getMeshes()) {
        const metals = mesh.geometry.attributes.metal.array
        for (let i = 0; i < metals.length; i += 3) used[metals[i]] = true
      }
      return Object.keys(used).map(Number)
    },
    // After a palette is deleted, nothing may still use its number, not even hidden shapes.
    forget(number) {
      for (const mesh of getEveryMesh()) {
        const metals = mesh.geometry.attributes.metal.array
        metals.forEach((metal, i) => metal === number && (metals[i] = 0))
        send(mesh)
      }
    },
    // Used when you save or load a project: one metal number for each triangle.
    getMetals(mesh) {
      const from = mesh.geometry.attributes.metal.array
      const metals = new Uint8Array(from.length / 3)
      for (let f = 0; f < metals.length; f++) metals[f] = from[f * 3]
      return metals
    },
    setMetals(list) {
      for (const { mesh, metals } of list) {
        const to = mesh.geometry.attributes.metal.array
        for (let i = 0; i < to.length; i++) to[i] = metals[Math.floor(i / 3)]
        send(mesh)
      }
      hideHighlight()
      onChange()
    },
    modelChanged() {
      painting = false
      press = null
      forgetPointer()
      refresh()
    },
  }
}
