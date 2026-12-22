import * as THREE from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { EXTRAS_LAYER } from './layers.js'
import { listPalettes, onPalettesChanged } from './paletteLibrary.js'
import { placeSideBySide } from './sideBySide.js'

const GAP = 0.25 // room between parts when they are spread out

// Several STL files shown together. Each one can be hidden, coloured, moved and turned.
export function setupKit({ scene, camera, canvas, render, parts, getPieces, onDragging, onStart, onMoved, onResize, onChange }) {
  const get = (id) => document.querySelector(`#${id}`)
  const list = get('kit-list')
  const chosen = get('kit-chosen')
  const materialMenu = get('kit-material')
  const [moveButton, turnButton] = [get('kit-move'), get('kit-turn')]
  let selected = null // the part that the controls change
  let mode = '' // '', 'translate' or 'rotate'
  let size = null // the space the parts need after spreading them out

  // Coloured arrows and rings from Three.js, for dragging a part.
  const tool = new TransformControls(camera, canvas)
  tool.setSize(0.8)
  tool.getRaycaster().layers.set(EXTRAS_LAYER)
  const handles = tool.getHelper()
  handles.traverse((item) => item.layers.set(EXTRAS_LAYER))
  scene.add(handles)
  tool.addEventListener('dragging-changed', ({ value }) => onDragging(value))
  tool.addEventListener('objectChange', onMoved)
  tool.addEventListener('change', render)

  const isKit = () => getPieces().length > 1

  function stop() {
    if (!mode) return
    mode = ''
    tool.detach()
    refresh()
  }

  function start(newMode) {
    if (mode === newMode) {
      stop()
      return
    }
    onStart()
    mode = newMode
    selected.visible = true
    tool.setMode(mode)
    tool.setSpace(mode === 'rotate' ? 'local' : 'world')
    tool.attach(selected)
    refresh()
  }

  function buildMaterials() {
    materialMenu.replaceChildren(new Option('Choose…', ''), new Option('Main palette', 0))
    for (const { slot, palette } of listPalettes()) materialMenu.append(new Option(palette.name, slot + 1))
  }

  function refresh() {
    const pieces = getPieces()
    if (!pieces.includes(selected)) selected = pieces[0] ?? null
    get('kit-options').hidden = !isKit()
    get('kit-help').hidden = isKit()
    moveButton.classList.toggle('locked', mode === 'translate')
    turnButton.classList.toggle('locked', mode === 'rotate')
    moveButton.textContent = mode === 'translate' ? 'Stop moving' : 'Move'
    turnButton.textContent = mode === 'rotate' ? 'Stop turning' : 'Turn'
    if (isKit()) {
      list.replaceChildren(...pieces.map(makeRow))
      chosen.textContent = `Change ${selected.userData.title}`
      materialMenu.value = ''
    }
    render()
  }

  function makeRow(piece) {
    const row = document.createElement('li')
    const show = document.createElement('input')
    show.type = 'checkbox'
    show.checked = piece.visible
    show.setAttribute('aria-label', `Show ${piece.userData.title}`)
    show.title = 'Show or hide'
    show.addEventListener('change', () => {
      piece.visible = show.checked
      if (!show.checked && piece === selected) stop()
      render()
    })
    const label = document.createElement('label')
    const choice = document.createElement('input')
    choice.type = 'radio'
    choice.name = 'kit-piece'
    choice.checked = piece === selected
    choice.addEventListener('change', () => {
      selected = piece
      if (mode) tool.attach(piece)
      refresh()
      list.querySelector('input[type=radio]:checked')?.focus()
    })
    const name = document.createElement('span')
    name.textContent = piece.userData.title // plain text, so a file name can never act as code
    label.append(choice, name)
    row.append(show, label)
    return row
  }

  function putBack(pieces) {
    for (const piece of pieces) {
      piece.position.copy(piece.userData.home)
      piece.quaternion.identity()
    }
    onMoved()
  }

  // Lays the parts side by side in rows, so that you can see each one.
  function spreadOut() {
    const pieces = getPieces()
    const boxes = pieces.map(({ geometry }) => {
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      return geometry.boundingBox.getSize(new THREE.Vector3())
    })
    const { places, width, height } = placeSideBySide(boxes, GAP)
    pieces.forEach((piece, n) => {
      piece.position.set(places[n].x, places[n].y, 0)
      piece.quaternion.identity()
    })
    onMoved()
    setSize({ width: width + GAP, height: height + GAP * 2 }) // a little extra, to stay clear of the buttons
  }

  function setSize(newSize) {
    size = newSize
    onResize(size)
  }

  moveButton.addEventListener('click', () => start('translate'))
  turnButton.addEventListener('click', () => start('rotate'))
  materialMenu.addEventListener('change', () => {
    if (materialMenu.value !== '') parts.fill(selected, Number(materialMenu.value))
    materialMenu.value = ''
  })
  get('kit-reset').addEventListener('click', () => {
    putBack([selected])
    render()
  })
  get('kit-reset-all').addEventListener('click', () => {
    stop()
    putBack(getPieces())
    setSize(null)
  })
  get('kit-spread').addEventListener('click', () => {
    stop()
    spreadOut()
  })
  get('kit-names').addEventListener('click', () => {
    parts.nameWhole(getPieces().map((mesh) => ({ mesh, name: mesh.userData.title })))
    onChange()
  })
  window.addEventListener('keydown', ({ key }) => key === 'Escape' && stop())
  onPalettesChanged(buildMaterials)
  buildMaterials()
  refresh()

  return {
    stop,
    refresh,
    getSelected: () => (isKit() ? selected : null),
    isGrabbing: () => mode !== '' && tool.axis !== null,
    showTools: (show) => (handles.visible = show && mode !== ''),
    modelChanged() {
      mode = ''
      tool.detach()
      size = null
      refresh()
    },
    // Used when you save or load a project.
    save: () =>
      isKit()
        ? {
            size,
            pieces: Object.fromEntries(
              getPieces().map((piece) => [
                piece.name,
                { place: piece.position.toArray(), turn: piece.quaternion.toArray(), shown: piece.visible },
              ]),
            ),
          }
        : null,
    load(saved) {
      if (!saved) return
      stop()
      for (const piece of getPieces()) {
        const { place, turn, shown } = saved.pieces[piece.name]
        piece.position.fromArray(place)
        piece.quaternion.fromArray(turn).normalize()
        piece.visible = shown
      }
      onMoved()
      if (JSON.stringify(size) !== JSON.stringify(saved.size)) setSize(saved.size)
      refresh()
    },
    // Used when you add or remove a file: remembers each part's own work.
    collect: () =>
      getPieces().map((piece) => ({
        key: piece.userData.key,
        moved: piece.position.clone().sub(piece.userData.home).divideScalar(piece.userData.scale),
        turn: piece.quaternion.clone(),
        shown: piece.visible,
        metals: parts.getMetals(piece),
        labels: parts.getLabels(piece),
      })),
    // Gives it back. The scale can be different now, because the whole kit is resized to fit.
    handOut(kept, isWhole) {
      for (const piece of getPieces()) {
        const old = kept.find(({ key }) => key === piece.userData.key)
        if (!old) continue
        parts.setWork(piece, old.metals, old.labels)
        if (isWhole) continue // a single model turns as a whole, so it has no place of its own
        piece.position.copy(old.moved).multiplyScalar(piece.userData.scale).add(piece.userData.home)
        piece.quaternion.copy(old.turn)
        piece.visible = old.shown
      }
      onMoved()
    },
  }
}
