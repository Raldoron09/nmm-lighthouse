import * as THREE from 'three'
import { listPalettes, onPalettesChanged } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'

const MAX_UNDO = 50

// Lets you give parts of the model their own material: metal, leather, cloth or gem.
// Every triangle has a "metal" number: 0 = the main palette, 1 = the first palette, and so on.
export function setupParts({ stage, canvas, camera, getMeshes, getEveryMesh, isBusy, onStart, onChange }) {
  const startButton = document.querySelector('#paint-parts')
  const options = document.querySelector('#parts-options')
  const metalMenu = document.querySelector('#part-metal')
  const toolMenu = document.querySelector('#part-tools')
  const edgeSlider = document.querySelector('#part-edge')
  const brushSlider = document.querySelector('#part-brush')
  const undoButton = document.querySelector('#parts-undo')
  const clearButton = document.querySelector('#parts-clear')
  const message = document.querySelector('#parts-message')

  let active = false
  let press = null // where a click started, so a drag can still rotate the view
  let stroke = null // the brush stroke being painted now
  let history = []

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
    undoButton.disabled = history.length === 0
    canvas.style.cursor = active ? 'crosshair' : ''
    message.textContent =
      tool() === 'brush'
        ? 'Drag on the model to paint. Drag beside it to rotate.'
        : 'Click the model to paint. Drag to rotate.'
  }

  // ---------- Finding triangles ----------

  const raycaster = new THREE.Raycaster()
  function findHit(event) {
    const box = canvas.getBoundingClientRect()
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      ),
      camera,
    )
    return raycaster.intersectObjects(getMeshes(), false)[0] ?? null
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

  // Returns what the triangles were before, so the change can be undone.
  function apply(mesh, faces, metal) {
    const metals = mesh.geometry.attributes.metal.array
    const changes = []
    for (const f of faces) {
      if (metals[f * 3] === metal) continue
      changes.push([f, metals[f * 3]])
      metals.fill(metal, f * 3, f * 3 + 3)
    }
    if (changes.length > 0) {
      send(mesh)
      onChange()
    }
    return changes
  }

  function remember(steps) {
    const changed = steps.filter(({ changes }) => changes.length > 0)
    if (changed.length > 0) history = [...history, changed].slice(-MAX_UNDO)
    refresh()
  }

  function undo() {
    const steps = history.pop() ?? []
    for (const { mesh, changes } of [...steps].reverse()) {
      const metals = mesh.geometry.attributes.metal.array
      for (let i = changes.length - 1; i >= 0; i--) metals.fill(changes[i][1], changes[i][0] * 3, changes[i][0] * 3 + 3)
      send(mesh)
    }
    onChange()
    refresh()
  }

  function clear() {
    remember(
      getMeshes().map((mesh) => {
        const count = mesh.geometry.attributes.metal.count / 3
        return { mesh, changes: apply(mesh, Array.from({ length: count }, (_, f) => f), 0) }
      }),
    )
  }

  // ---------- Mouse ----------

  function brush(event) {
    const hit = findHit(event)
    if (hit) stroke.push({ mesh: hit.object, changes: apply(hit.object, pick(hit), Number(metalMenu.value)) })
  }

  // "true" at the end means this runs first, before the controls that rotate the view.
  stage.addEventListener('pointerdown', (event) => {
    if (!active || isBusy() || event.target !== canvas || event.button !== 0 || !event.isPrimary) return
    if (tool() !== 'brush') {
      press = { x: event.clientX, y: event.clientY }
      return
    }
    if (!findHit(event)) return // beside the model: rotate as usual
    event.stopPropagation() // on the model: paint, do not rotate
    canvas.setPointerCapture(event.pointerId)
    stroke = []
    brush(event)
  }, true)

  stage.addEventListener('pointermove', (event) => {
    if (stroke && event.isPrimary) brush(event)
  }, true)

  stage.addEventListener('pointerup', (event) => {
    if (stroke) {
      remember(stroke)
      stroke = null
    }
    if (!press) return
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    press = null
    if (moved > 4) return // that was a drag, not a click
    const hit = findHit(event)
    if (hit) remember([{ mesh: hit.object, changes: apply(hit.object, pick(hit), Number(metalMenu.value)) }])
  }, true)

  stage.addEventListener('pointercancel', () => {
    if (stroke) remember(stroke)
    stroke = null
    press = null
  }, true)

  function setActive(on) {
    active = on
    if (on) onStart()
    refresh()
  }

  startButton.addEventListener('click', () => setActive(!active))
  toolMenu.addEventListener('change', refresh)
  edgeSlider.addEventListener('input', refresh)
  brushSlider.addEventListener('input', refresh)
  undoButton.addEventListener('click', undo)
  clearButton.addEventListener('click', clear)
  refresh()

  return {
    stop: () => active && setActive(false),
    // Which metal numbers are on screen now.
    usedMetals() {
      const used = [] // one tick for each number
      for (const mesh of getMeshes()) {
        const metals = mesh.geometry.attributes.metal.array
        for (let i = 0; i < metals.length; i += 3) used[metals[i]] = true
      }
      return Object.keys(used).map(Number)
    },
    // After a palette is deleted, nothing may still use its number, not even hidden shapes or Undo.
    forget(number) {
      history = []
      for (const mesh of getEveryMesh()) {
        const metals = mesh.geometry.attributes.metal.array
        metals.forEach((metal, i) => metal === number && (metals[i] = 0))
        send(mesh)
      }
      refresh()
    },
    // Used when you save or load a project: one metal number for each triangle.
    getMetals: (mesh) => mesh.geometry.attributes.metal.array.filter((_, i) => i % 3 === 0),
    setMetals(list) {
      const steps = []
      for (const { mesh, metals } of list) {
        const groups = new Map() // metal number -> its triangles
        metals.forEach((metal, f) => {
          if (!groups.has(metal)) groups.set(metal, [])
          groups.get(metal).push(f)
        })
        for (const [metal, faces] of groups) steps.push({ mesh, changes: apply(mesh, faces, metal) })
      }
      remember(steps) // so Undo can bring back the parts you had before
    },
    modelChanged() {
      history = []
      stroke = null
      press = null
      refresh()
    },
  }
}
