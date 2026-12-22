import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EXTRAS_LAYER, setupEdges } from './edges.js'
import { setupGlow } from './glow.js'
import { setupModelDrop } from './modelDrop.js'
import { setupGreyView } from './greyView.js'
import { createNmmMaterial } from './nmmMaterial.js'
import { setupPaintGuide } from './paintGuide.js'
import { setupPaintRack } from './paintRack.js'
import { setupPaints } from './paints.js'
import { setupPaintSearch } from './paintSearch.js'
import { onPalettesChanged } from './paletteLibrary.js'
import { setupPaletteEditor } from './paletteEditor.js'
import { setupParts } from './parts.js'
import { createPicker } from './picker.js'
import { setupPrintGuide } from './printGuide.js'
import { setupProject } from './project.js'
import { setupRecess } from './recess.js'
import { setupSections } from './sections.js'
import { setupAutosave } from './autosave.js'
import { setupHistory } from './history.js'
import { setupPaintingMode } from './paintingMode.js'
import { setupShortcuts } from './shortcuts.js'
import { setupTabs } from './tabs.js'
import { createShapes } from './shapes.js'
import { analyseSurface, prepareParts } from './surface.js'
import { setupWetPalette } from './wetPalette.js'
import { setupZoneControls } from './zoneControls.js'
import './style.css'

const stage = document.querySelector('#stage')
const canvas = document.querySelector('#view')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })

const scene = new THREE.Scene()
scene.background = new THREE.Color('#24272c')

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
camera.layers.enable(EXTRAS_LAYER) // edge highlights and the glow bead

// Our own shader works out the light, so the scene needs no Three.js lights.
const material = createNmmMaterial()
const shapes = createShapes(material)
scene.add(shapes)

let model = null // your own STL model, once you load one
let lightLock = null // while the light is locked: your viewpoint at that moment
let viewSize = { width: 9, height: 3.5 } // space needed by whatever is on screen

// Three.js runs this just before it draws each shape.
function preparePaint(_renderer, _scene, _camera, _geometry, currentMaterial) {
  const shape = this.userData.owner ?? this // edge highlights follow the shape they sit on
  const { eyePosition, paintMatrix } = material.uniforms
  eyePosition.value.copy(lightLock ?? camera.position)
  paintMatrix.value.copy(lightLock ? shape.userData.lockedMatrix : shape.matrixWorld)
  currentMaterial.uniformsNeedUpdate = true // all shapes share one material, so send the new values
}
for (const shape of shapes.children) shape.onBeforeRender = preparePaint

let glow = null // the OSL tool, set up near the end of this file
let recess = null // recess shading, also set up later
let guide = null // the painting guide, also set up later

let changing = false // true while a project loads, so we draw once instead of many times

function render() {
  if (changing) return
  glow?.update()
  recess?.update()
  renderer.render(scene, camera)
}

// --- Rotating the view ---
// OrbitControls comes with Three.js. It turns mouse movement into camera movement.
const controls = new OrbitControls(camera, canvas)
controls.addEventListener('change', render) // redraw only when the view changes

let fitDistance = 0 // how far back the camera must be to fit the whole row

function resetView() {
  controls.target.set(0, 0, 0)
  camera.position.set(0, 0.15, 1).setLength(fitDistance)
  controls.update()
  for (const shape of shapes.children) shape.quaternion.identity() // undo any turning
  model?.quaternion.identity()
  render()
}

function resize() {
  const width = stage.clientWidth
  const height = stage.clientHeight
  if (width === 0 || height === 0) return

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()

  const halfView = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const oldFitDistance = fitDistance
  fitDistance = Math.max(
    viewSize.height / 2 / halfView,
    viewSize.width / 2 / (halfView * camera.aspect),
  )
  controls.minDistance = 1.6
  controls.maxDistance = fitDistance * 2

  if (oldFitDistance === 0) {
    resetView()
    return
  }
  // Keep your chosen angle and zoom, adjusted to the new window size.
  camera.position
    .sub(controls.target)
    .multiplyScalar(fitDistance / oldFitDistance)
    .add(controls.target)
  controls.update()
  render()
}

// --- Rotating only the ticked shapes ---
const shapeMenu = document.querySelector('#shape-menu')
let selectedShapes = []
let drag = null // remembers the mouse position while you drag

let viewLocked = false

function updateSelection() {
  // Only count ticks for things that are on screen now.
  const ticked = [...shapeMenu.querySelectorAll('label:not([hidden]) input:checked')]
  selectedShapes = ticked.map((box) => scene.getObjectByName(box.value))
  controls.enableRotate = selectedShapes.length === 0
}

const sideways = new THREE.Vector3()
const upwards = new THREE.Vector3()

function rotateSelected(moveX, moveY) {
  // Use the camera's own directions, so shapes always follow the mouse.
  sideways.set(1, 0, 0).applyQuaternion(camera.quaternion)
  upwards.set(0, 1, 0).applyQuaternion(camera.quaternion)
  const speed = (2 * Math.PI) / stage.clientHeight

  for (const shape of selectedShapes) {
    shape.rotateOnWorldAxis(upwards, moveX * speed)
    shape.rotateOnWorldAxis(sideways, moveY * speed)
  }
  render()
}

canvas.addEventListener('pointerdown', (event) => {
  drag = null
  // Ctrl, Shift or Cmd + drag slides the view, so leave those to OrbitControls.
  const slidesView = event.ctrlKey || event.shiftKey || event.metaKey
  if (viewLocked || glow?.isPlacing() || selectedShapes.length === 0 || event.button !== 0 || !event.isPrimary || slidesView) return
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  canvas.setPointerCapture(event.pointerId) // keep going if the mouse leaves the view
})

canvas.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return
  rotateSelected(event.clientX - drag.x, event.clientY - drag.y)
  drag.x = event.clientX
  drag.y = event.clientY
})

for (const name of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(name, () => {
    drag = null
  })
}

// --- Locking the view ---
const lockButton = document.querySelector('#lock-view')
const resetButton = document.querySelector('#reset-view')

function setLocked(locked) {
  viewLocked = locked
  drag = null
  controls.enabled = !locked && !glow?.isPlacing() // stops rotating, zooming and sliding
  resetButton.disabled = locked
  for (const button of viewButtons) button.disabled = locked
  lockButton.textContent = locked ? 'Unlock view' : 'Lock view'
  lockButton.classList.toggle('locked', locked)
}

// --- Looking from the front, back and so on ---
// Each arrow points from the middle of the view towards the camera.
const viewArrows = {
  front: [0, 0.15, 1],
  back: [0, 0.15, -1],
  left: [-1, 0.15, 0],
  right: [1, 0.15, 0],
  top: [0, 1, 0.001], // a tiny bit forwards, so the camera knows which way is up
}
const viewButtons = [...document.querySelectorAll('#views button')]
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    controls.target.set(0, 0, 0)
    camera.position.fromArray(viewArrows[button.dataset.view]).setLength(fitDistance)
    controls.update()
    render()
  })
}

// --- Locking the light onto the model ---
const lockLightButton = document.querySelector('#lock-light')

function setLightLocked(locked) {
  // Remember where you are looking from, and how each shape is turned right now.
  scene.updateMatrixWorld()
  for (const mesh of [...shapes.children, model]) {
    if (mesh) mesh.userData.lockedMatrix = mesh.matrixWorld.clone()
  }
  lightLock = locked ? camera.position.clone() : null

  lightSide.disabled = locked
  lightHeight.disabled = locked
  lockLightButton.textContent = locked ? 'Unlock light' : 'Lock light'
  lockLightButton.classList.toggle('locked', locked)
  render()
}

// --- Saving and loading your view, for project files ---
const allMeshes = () => (model ? [model] : shapes.children)
const eachTurn = (getTurn) => Object.fromEntries(allMeshes().map((mesh) => [mesh.name, getTurn(mesh).toArray()]))

const view = {
  save: () => ({
    // Saved as a share of the fitting distance, so it also suits another window size.
    camera: camera.position.clone().sub(controls.target).divideScalar(fitDistance).toArray(),
    target: controls.target.toArray(),
    turns: eachTurn((mesh) => mesh.quaternion),
    lightLock: lightLock && {
      eye: lightLock.toArray(),
      turns: eachTurn((mesh) => new THREE.Quaternion().setFromRotationMatrix(mesh.userData.lockedMatrix)),
    },
  }),
  load(saved) {
    const turnAll = (turns) => {
      for (const mesh of allMeshes()) mesh.quaternion.fromArray(turns[mesh.name]).normalize()
    }
    setLocked(false)
    setLightLocked(false)
    if (saved.lightLock) {
      // Go back to where the light was locked, lock it, then move to the saved view.
      turnAll(saved.lightLock.turns)
      camera.position.fromArray(saved.lightLock.eye)
      setLightLocked(true)
    }
    turnAll(saved.turns)
    controls.target.fromArray(saved.target)
    camera.position.fromArray(saved.camera).multiplyScalar(fitDistance).add(controls.target)
    controls.update()
  },
}

// --- Saving a picture ---
const PNG_LONG_SIDE = 2400 // pixels
const saveMessage = document.querySelector('#save-message')

function savePng() {
  // Draw one large picture, copy it, then go back to the normal size.
  const longSide = Math.max(stage.clientWidth, stage.clientHeight)
  renderer.setPixelRatio(Math.max(renderer.getPixelRatio(), PNG_LONG_SIDE / longSide))
  parts.hideHighlight()
  glow.update()
  recess.update()
  glow.hideBeads()
  renderer.render(scene, camera)
  canvas.toBlob((blob) => {
    if (!blob) {
      saveMessage.textContent = 'Could not save the picture.'
      return
    }
    // The picture is only in memory. This link asks the browser to save it as a file.
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `nmm-guide-${Date.now()}.png` // the time keeps every name different
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000) // free the memory
    saveMessage.textContent = 'Picture saved to your downloads.'
    setTimeout(() => (saveMessage.textContent = ''), 4000)
  }, 'image/png')
  resize()
}

// Draws several large pictures of the current view, for the printed guide.
// "work" gets a function that draws the model as it is at that moment.
function takePictures({ size, background }, work) {
  const oldBackground = scene.background
  const { greyView } = material.uniforms
  const wasGrey = greyView.value
  parts.hideHighlight()
  renderer.setPixelRatio(size / Math.max(stage.clientWidth, stage.clientHeight))
  scene.background = new THREE.Color(background)
  greyView.value = false // the paper needs the real colours
  changing = true // do not also draw on screen after every change
  try {
    work(() => {
      glow.update()
      recess.update()
      glow.hideBeads()
      renderer.render(scene, camera)
      return canvas
    })
  } finally {
    changing = false
    scene.background = oldBackground
    greyView.value = wasGrey
    resize() // back to the normal size
  }
}

// --- Swapping between your model and the example shapes ---
function showOnly(showingModel) {
  shapes.visible = !showingModel
  viewSize = showingModel ? { width: 3.1, height: 3.1 } : { width: 9, height: 3.5 }
  for (const box of shapeMenu.querySelectorAll('input')) {
    box.closest('label').hidden = (box.value === 'model') !== showingModel
  }
  setLocked(false) // a new model needs a new view and new light
  setLightLocked(false)
  updateSelection()
  resize()
  resetView()
  glow.modelChanged()
  parts.modelChanged()
  guide.setDone([]) // a new model starts with no ticks
  materialsChanged()
  project.modelChanged()
  history.modelChanged()
  autosave.modelChanged()
}

// Save any last changes while the old model is still here.
function finishWork() {
  history.finish()
  autosave.finish()
}

function removeModel() {
  if (!model) return
  edges.detach(model)
  scene.remove(model)
  model.geometry.dispose() // free the graphics memory
  model = null
}

function showModel(geometry, edgeGeometry, file) {
  finishWork()
  removeModel()
  model = new THREE.Mesh(geometry, material)
  model.name = 'model'
  model.userData.file = file // its name and fingerprint, for project files
  model.onBeforeRender = preparePaint
  scene.add(model)
  edges.attach(model, edgeGeometry)
  showOnly(true)
}

function showExamples() {
  finishWork()
  removeModel()
  showOnly(false)
}

// --- Moving the light ---
const lightSide = document.querySelector('#light-side')
const lightHeight = document.querySelector('#light-height')

function updateLight() {
  const side = THREE.MathUtils.degToRad(lightSide.valueAsNumber)
  const height = THREE.MathUtils.degToRad(lightHeight.valueAsNumber)

  // Turn the two angles into an arrow that points towards the light.
  material.uniforms.lightDirection.value.set(
    Math.sin(side) * Math.cos(height),
    Math.sin(height),
    Math.cos(side) * Math.cos(height),
  )

  document.querySelector('#light-side-value').value = `${lightSide.value}°`
  document.querySelector('#light-height-value').value = `${lightHeight.value}°`
  render()
}

lightSide.addEventListener('input', updateLight)
lightHeight.addEventListener('input', updateLight)
resetButton.addEventListener('click', resetView)
lockButton.addEventListener('click', () => setLocked(!viewLocked))
lockLightButton.addEventListener('click', () => setLightLocked(!lightLock))
document.querySelector('#save-png').addEventListener('click', savePng)
shapeMenu.addEventListener('change', updateSelection)


resize()
updateLight()
updateSelection()
const zoneControls = setupZoneControls(material, render)
const edges = setupEdges({ material, preparePaint, render })
for (const shape of shapes.children) {
  if (shape.geometry.index) shape.geometry = shape.geometry.toNonIndexed()
  const { edges: edgeGeometry, surface } = analyseSurface(shape.geometry.attributes.position.array)
  prepareParts(shape.geometry, surface)
  edges.attach(shape, edgeGeometry)
}
edges.refresh()
recess = setupRecess({ material, renderer, scene, camera, render })
const pickTriangle = createPicker(renderer, scene, camera)
glow = setupGlow({
  material,
  renderer,
  scene,
  camera,
  canvas,
  pickTriangle,
  getMeshes: allMeshes,
  onPlacing: (placing) => {
    controls.enabled = !placing && !viewLocked
    if (placing) parts.stop() // one click tool at a time
  },
  onChange: () => guide?.refresh(),
  render,
})
const parts = setupParts({
  scene,
  render,
  stage,
  canvas,
  pickTriangle,
  getMeshes: allMeshes,
  getEveryMesh: () => [...shapes.children, ...(model ? [model] : [])],
  isBusy: () => glow.isPlacing(),
  onStart: () => glow.stopPlacing(),
  onChange: () => {
    materialsChanged()
    render()
  },
})

// The palettes on screen now, for the paint list and the contrast check.
const getMaterials = () => zoneControls.getMaterials(parts.usedMetals())
const { zoneName } = zoneControls
const paints = setupPaints({ getMaterials, zoneName, onChange: () => guide.refresh() })
setupPaintSearch(paints)
const greyView = setupGreyView({ material, getMaterials, zoneName, render })
guide = setupPaintGuide(zoneControls, glow, edges, recess, parts, paints)

function materialsChanged() {
  if (changing) return
  paints.refresh()
  greyView.refresh()
  guide.refresh()
}
document.querySelector('#palette-menu').addEventListener('change', materialsChanged)
onPalettesChanged(materialsChanged)
const paletteEditor = setupPaletteEditor({ zoneControls, parts })
const { findLabel } = setupPaintRack({ paints, zoneName, showPalette: paletteEditor.show })
const wetPalette = setupWetPalette({ paints, guide, glow, recess, getMaterials, zoneName, findLabel })
setupPrintGuide({
  guide,
  takePictures,
  getModelName: () => model?.userData.file.name.replace(/\.stl$/i, '') ?? 'example shapes',
  hasPaints: paints.hasPaints,
})
const sections = setupSections()
setupTabs({ onChange: sections.refresh })
materialsChanged()
const project = setupProject({
  getMeshes: allMeshes,
  getModelFile: () => model?.userData.file ?? null,
  view,
  zoneControls,
  glow,
  parts,
  paints,
  guide,
  changeTogether(change) {
    changing = true
    try {
      change()
    } finally {
      changing = false
    }
    materialsChanged()
    render()
  },
  onLoaded: () => history.checkSoon(),
})
const history = setupHistory({
  getState: project.getState,
  restore: (state) => project.restore(state, { keepView: true }),
  isBusy: () => parts.isPainting(),
  onAction: (state) => autosave.note(state),
})
const autosave = setupAutosave({
  getState: project.getState,
  restore: (state) => {
    project.restore(state)
    history.checkSoon()
  },
})
history.modelChanged()
autosave.modelChanged()
setupShortcuts({ guide, wetPalette, paintingMode: setupPaintingMode({ guide }), history, isPlacingGlow: glow.isPlacing })
setupModelDrop(stage, showModel, showExamples)
new ResizeObserver(resize).observe(stage) // runs when the 3D view changes size
