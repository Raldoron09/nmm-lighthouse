import * as THREE from 'three'
import { createPartHighlight } from './partHighlight.js'
import { listPalettes, onPalettesChanged } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'

// Lets you give parts of the model their own material: metal, leather, cloth or gem.
// Every triangle has a "metal" number: 0 = the main palette, 1 = the first palette, and so on.
// It also has a "label" number: which named part it belongs to, for example the helmet. 0 = none.
const MAX_NAMES = 40
const MAX_NAME_LENGTH = 40

export function setupParts({ scene, render, stage, canvas, pickTriangle, getMeshes, getEveryMesh, isBusy, onStart, onChange, onFocus }) {
  const startButton = document.querySelector('#paint-parts')
  const options = document.querySelector('#parts-options')
  const metalMenu = document.querySelector('#part-metal')
  const toolMenu = document.querySelector('#part-tools')
  const edgeSlider = document.querySelector('#part-edge')
  const brushSlider = document.querySelector('#part-brush')
  const clearButton = document.querySelector('#parts-clear')
  const message = document.querySelector('#parts-message')

  const targetMenu = document.querySelector('#part-target')
  const nameMenu = document.querySelector('#part-name')
  const newName = document.querySelector('#part-new-name')

  let names = [] // for example { id: 1, name: 'Helmet' }
  let usage = null // which metals each named part has. Worked out only when needed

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
  const isNaming = () => targetMenu.querySelector('input:checked').value === 'label'

  function buildNames(chosen = Number(nameMenu.value)) {
    nameMenu.replaceChildren(new Option('No name (erase)', 0), ...names.map(({ id, name }) => new Option(name, id)))
    nameMenu.value = names.some(({ id }) => id === chosen) ? chosen : 0
  }
  buildNames()

  // Returns the number for a name, and makes one if it is new.
  function addName(text) {
    const name = text.trim().slice(0, MAX_NAME_LENGTH)
    if (!name) return 0
    const same = names.find((item) => item.name.toLowerCase() === name.toLowerCase())
    if (same) return same.id
    if (names.length >= MAX_NAMES) return 0
    let id = 1
    while (names.some((item) => item.id === id)) id++
    names.push({ id, name })
    return id
  }

  function refresh() {
    options.hidden = !active
    document.querySelector('#part-metal-row').hidden = isNaming()
    document.querySelector('#part-name-row').hidden = !isNaming()
    document.querySelector('#part-delete-name').disabled = nameMenu.value === '0'
    // While you paint a name, fade everything that does not have it.
    onFocus(active && isNaming() && nameMenu.value !== '0' ? Number(nameMenu.value) : -1)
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
    usage = null
    for (const kind of ['metal', 'label']) {
      const numbers = mesh.geometry.attributes[kind]
      numbers.needsUpdate = true
      for (const line of mesh.children) {
        const lineNumbers = line.geometry.attributes[kind]
        line.geometry.userData.faces.forEach((f, edge) => {
          lineNumbers.array.fill(numbers.array[f * 3], edge * 4, edge * 4 + 4)
        })
        lineNumbers.needsUpdate = true
      }
    }
  }

  // Changes one kind of number, "metal" or "label", for a list of triangles.
  function apply(mesh, faces, metal, kind = 'metal') {
    const metals = mesh.geometry.attributes[kind].array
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
      mesh.geometry.attributes[isNaming() ? 'label' : 'metal'].array.fill(0)
      send(mesh)
    }
    if (isNaming()) names = []
    buildNames()
    refresh()
    onChange()
  }

  // Which metals each named part uses.
  function getUsage() {
    if (usage) return usage
    const seen = new Uint8Array(256 * 256)
    for (const mesh of getMeshes()) {
      const { metal, label } = mesh.geometry.attributes
      for (let i = 0; i < metal.array.length; i += 3) seen[label.array[i] * 256 + metal.array[i]] = 1
    }
    usage = new Map()
    seen.forEach((used, n) => {
      if (!used) return
      const label = n >> 8
      if (!usage.has(label)) usage.set(label, [])
      usage.get(label).push(n & 255)
    })
    return usage
  }

  // One number for each triangle, for saving.
  function getNumbers(mesh, kind) {
    const from = mesh.geometry.attributes[kind].array
    const numbers = new Uint8Array(from.length / 3)
    for (let f = 0; f < numbers.length; f++) numbers[f] = from[f * 3]
    return numbers
  }
  function setNumbers(mesh, kind, numbers) {
    const to = mesh.geometry.attributes[kind].array
    for (let f = 0; f < to.length / 3; f++) to.fill(numbers ? numbers[f] : 0, f * 3, f * 3 + 3)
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
    if (hit && isNaming()) apply(hit.object, pick(hit), Number(nameMenu.value), 'label')
    else if (hit) apply(hit.object, pick(hit), Number(metalMenu.value))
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
  targetMenu.addEventListener('change', refresh)
  nameMenu.addEventListener('change', refresh)
  function addTyped() {
    const id = addName(newName.value)
    if (!id) return
    newName.value = ''
    buildNames(id)
    refresh()
  }
  document.querySelector('#part-add-name').addEventListener('click', addTyped)
  newName.addEventListener('keydown', ({ key }) => key === 'Enter' && addTyped())
  document.querySelector('#part-delete-name').addEventListener('click', () => {
    const gone = Number(nameMenu.value)
    names = names.filter(({ id }) => id !== gone)
    for (const mesh of getMeshes()) {
      const labels = mesh.geometry.attributes.label.array
      labels.forEach((label, i) => label === gone && (labels[i] = 0))
      send(mesh)
    }
    buildNames()
    refresh()
    onChange()
  })
  edgeSlider.addEventListener('input', refresh)
  brushSlider.addEventListener('input', refresh)
  clearButton.addEventListener('click', clear)
  refresh()

  return {
    stop: () => active && setActive(false),
    isPainting: () => painting,
    hideHighlight,
    // Which metal numbers are on screen now.
    usedMetals: () => [...new Set([...getUsage().values()].flat())].sort((a, b) => a - b),
    // The named parts that have something in them, and the metals of each.
    // Everything without a name comes last.
    listNamed() {
      const used = getUsage()
      const list = names.filter(({ id }) => used.has(id)).map(({ id, name }) => ({ id, name, metals: used.get(id) }))
      if (list.length > 0 && used.has(0)) list.push({ id: 0, name: 'Everything else', metals: used.get(0) })
      return list
    },
    getNames: () => names.map((item) => ({ ...item })),
    // Gives one whole shape a material.
    fill: (mesh, metal) => apply(mesh, Array.from({ length: mesh.geometry.attributes.metal.count / 3 }, (_, f) => f), metal),
    // Names whole shapes, for example after the files of a kit.
    nameWhole(list) {
      for (const { mesh, name } of list) {
        mesh.geometry.attributes.label.array.fill(addName(name))
        send(mesh)
      }
      buildNames()
      refresh()
      onChange()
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
    getMetals: (mesh) => getNumbers(mesh, 'metal'),
    getLabels: (mesh) => getNumbers(mesh, 'label'),
    setWork(mesh, metals, labels) {
      setNumbers(mesh, 'metal', metals)
      setNumbers(mesh, 'label', labels)
      send(mesh)
    },
    setMetals(list, newNames = []) {
      names = newNames.map(({ id, name }) => ({ id, name }))
      for (const { mesh, metals, labels } of list) {
        setNumbers(mesh, 'metal', metals)
        setNumbers(mesh, 'label', labels)
        send(mesh)
      }
      buildNames()
      refresh()
      hideHighlight()
      onChange()
    },
    modelChanged(keepNames) {
      usage = null
      if (!keepNames) names = []
      buildNames()
      painting = false
      press = null
      forgetPointer()
      refresh()
    },
  }
}
