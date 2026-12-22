import { MAX_GLOWS } from './nmmMaterial.js'
import { cleanMix } from './paints.js'
import { cleanPalette, getPalette, isOwn, listPalettes, planPalettes } from './paletteLibrary.js'
import { getRecessColor } from './recess.js'
import { glowPalettes } from './palettes.js'
import { getSkyColors } from './skyEarth.js'
import { RUST_COLORS } from './weathering.js'

const APP = 'nmm-lighthouse'
const VERSION = 1
const MAX_MEGABYTES = 20
const EXAMPLES = 'examples'

const damaged = () => new Error('This project file is damaged, so nothing was changed.')

// ---------- Checking what is in a file ----------
// A file can contain anything, so check every value before using it.

function check(ok) {
  if (!ok) throw damaged()
}

function checkNumbers(list, length) {
  check(Array.isArray(list) && list.length === length)
  check(list.every((value) => Number.isFinite(value) && Math.abs(value) <= 1000))
  return list
}

// A direction or a turn with no length means nothing.
function checkDirection(list, length) {
  checkNumbers(list, length)
  check(Math.hypot(...list) > 0.0001)
  return list
}

function checkTurns(turns, meshes) {
  return Object.fromEntries(meshes.map(({ name }) => [name, checkDirection(turns?.[name], 4)]))
}

// ---------- Part metals ----------
// Neighbouring triangles often share a metal, so save "metal, how many" pairs.
// For example 0,500,4,20 means 500 triangles of metal 0, then 20 of metal 4.

function packMetals(metals) {
  const pairs = []
  for (const metal of metals) {
    if (pairs.length > 0 && pairs[pairs.length - 2] === metal) pairs[pairs.length - 1] += 1
    else pairs.push(metal, 1)
  }
  return pairs
}

function unpackMetals(pairs, count, numbers) {
  check(Array.isArray(pairs) && pairs.length % 2 === 0)
  const metals = new Uint8Array(count)
  let end = 0
  for (let i = 0; i < pairs.length; i += 2) {
    const metal = numbers[pairs[i]]
    const amount = pairs[i + 1]
    check(metal !== undefined && Number.isInteger(amount) && amount > 0 && end + amount <= count)
    metals.fill(metal, end, end + amount)
    end += amount
  }
  check(end === count)
  return metals
}

// Reads the place, turn and visibility of every part of a kit.
function readKit(kit, pieces) {
  const { size } = kit ?? {}
  if (size !== null) {
    checkNumbers([size?.width, size?.height], 2)
    check(size.width > 0.1 && size.height > 0.1)
  }
  return {
    size: size && { width: size.width, height: size.height },
    pieces: Object.fromEntries(
      pieces.map(({ name }) => {
        const { place, turn, shown } = kit.pieces?.[name] ?? {}
        check(typeof shown === 'boolean')
        return [name, { place: checkNumbers(place, 3), turn: checkDirection(turn, 4), shown }]
      }),
    ),
  }
}

// Projects from before these settings existed do not have them.
const NEWER = /^(recess-|sky-|wear-|edge-stages$|guide-by-part$)/
function getOldValue(control) {
  if (control.id === 'edge-stages') return false // older projects had one simple line
  return isTickBox(control) ? control.defaultChecked : Number(control.defaultValue)
}

// ---------- Your own paint mixes ----------

// Every colour that a project paints with, without repeats.
function listColors(palettes, glows, skyTint) {
  const glowColors = glows.flatMap(({ palette }) => glowPalettes.find(({ name }) => name === palette).colors)
  return [...new Set([...palettes.flatMap(({ colors }) => [...colors, getRecessColor(colors[0]), ...getSkyColors(colors, skyTint)]), ...glowColors, ...RUST_COLORS.map(({ color }) => color)])]
}

// ---------- Sliders, tick boxes and palettes ----------

const getControls = () => [
  ...document.querySelectorAll(
    ['#light-side', '#light-height', '#zone-list input', '#sky-menu input', '#recess-menu input', '#edge-menu input', '#wear-menu input', '#glow-on', '#glow-shadows', '#guide-by-part'].join(),
  ),
]
const isTickBox = (control) => control.type === 'checkbox'

// Change a control, then tell the rest of the app, just as if you had moved it yourself.
function setControl(control, value) {
  if (isTickBox(control)) control.checked = value
  else control.value = value
  control.dispatchEvent(new Event(isTickBox(control) ? 'change' : 'input', { bubbles: true }))
}

function choosePalette(slot) {
  const choice = document.querySelector(`#palette-menu input[value="${slot}"]`)
  choice.checked = true
  choice.dispatchEvent(new Event('change', { bubbles: true }))
}

// ---------- The two buttons ----------

export function setupProject({ getMeshes, getTurning, getModelFile, view, zoneControls, glow, parts, kit, paints, guide, changeTogether, onLoaded }) {
  const picker = document.querySelector('#project-file')
  const message = document.querySelector('#project-message')

  function say(text, isError = false) {
    message.textContent = text
    message.classList.toggle('error', isError)
  }

  // Everything a project holds. Autosave and undo use this too.
  function getState() {
    const file = getModelFile() // null while the example shapes are showing
    // Palettes are saved by name, so adding new ones later will not mix up old projects.
    // Your own palettes are saved with their colours, in case you delete them.
    const mainSlot = zoneControls.getMainSlot()
    const used = new Set([mainSlot, ...parts.usedMetals().map((metal) => metal - 1)])
    const slots = listPalettes().filter(({ slot }) => used.has(slot))
    const saved = slots.map(({ slot, palette }) => (isOwn(slot) ? palette : { name: palette.name }))
    const numbers = new Map(slots.map(({ slot }, index) => [slot + 1, index + 1])) // number here -> number in the file

    const glows = glow.save()
    const names = parts.getNames()
    const skyTint = document.querySelector('#sky-tint').valueAsNumber

    return {
      app: APP,
      version: VERSION,
      model: file ?? { name: 'the example shapes', fingerprint: EXAMPLES },
      palettes: saved,
      mainPalette: numbers.get(mainSlot + 1),
      controls: Object.fromEntries(
        getControls().map((control) => [control.id, isTickBox(control) ? control.checked : control.valueAsNumber]),
      ),
      glows,
      mixes: paints.saveMixes(listColors(slots.map(({ palette }) => palette), glows, skyTint)),
      kit: kit.save(),
      names,
      labels: names.length === 0 ? null : Object.fromEntries(getMeshes().map((mesh) => [mesh.name, packMetals(parts.getLabels(mesh))])),
      view: view.save(),
      doneSteps: guide.getDone(),
      parts: Object.fromEntries(getMeshes().map((mesh) => [mesh.name, packMetals(parts.getMetals(mesh).map((metal) => numbers.get(metal) ?? 0))])),
    }
  }

  function save() {
    const file = getModelFile()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(getState())], { type: 'application/json' }))
    const name = file ? file.name.replace(/\.stl$/i, '').replace(/:.*/, '') : 'example-shapes'
    link.download = `${name}-nmm-project-${Date.now()}.json` // the time keeps every name different
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000) // free the memory
    say('Project saved to your downloads.')
  }

  function parse(text) {
    try {
      return JSON.parse(text)
    } catch {
      throw damaged()
    }
  }

  // Checks everything in a project. Nothing on screen changes here.
  function readProject(data, replacePalettes) {
    if (data?.app !== APP) throw new Error('This is not an NMM Lighthouse project file.')
    if (data.version !== VERSION) throw new Error('This project was made by a different version of the app.')

    // Part metals belong to exact triangles, so the model must be the very same file.
    const wanted = data.model
    check(typeof wanted?.fingerprint === 'string' && typeof wanted.name === 'string')
    if (wanted.fingerprint !== (getModelFile()?.fingerprint ?? EXAMPLES)) {
      throw new Error(
        wanted.fingerprint === EXAMPLES
          ? 'This project uses the example shapes. Go back to them, then load the project again.'
          : `This project belongs to ${wanted.name.slice(0, 400)}. Load exactly that first, then load the project again.`,
      )
    }

    const meshes = getMeshes()
    const controls = getControls().map((control) => {
      let value = data.controls?.[control.id]
      if (value === undefined && NEWER.test(control.id)) value = getOldValue(control)
      check(isTickBox(control) ? typeof value === 'boolean' : Number.isFinite(value))
      return [control, value]
    })

    // A palette with colours is one of your own. One without is built in.
    check(Array.isArray(data.palettes) && data.palettes.length <= 100)
    const palettes = data.palettes.map((palette) => {
      const builtIn = listPalettes().find(({ slot, palette: { name } }) => !isOwn(slot) && name === palette?.name)
      const found = palette?.colors ? cleanPalette(palette) : builtIn && getPalette(builtIn.slot)
      check(found)
      return found
    })
    const plan = planPalettes(palettes, replacePalettes)
    const mainSlot = plan.slots[data.mainPalette - 1]
    check(mainSlot !== undefined)
    const numbers = [0, ...plan.slots.map((slot) => slot + 1)]

    check(Array.isArray(data.glows) && data.glows.length <= MAX_GLOWS)
    for (const spot of data.glows) {
      check(glowPalettes.some(({ name }) => name === spot?.palette))
      check(meshes.some(({ name }) => name === spot.shape))
      checkNumbers([spot.reach, spot.height], 2)
      check(spot.reach >= 20 && spot.reach <= 300 && spot.height >= 5 && spot.height <= 100) // same as the sliders
      checkNumbers(spot.point, 3)
      checkDirection(spot.normal, 3)
    }

    const mixes = data.mixes ?? [] // older projects do not have this
    check(Array.isArray(mixes) && mixes.length <= 200 && mixes.every(cleanMix))

    const doneSteps = data.doneSteps ?? [] // older projects do not have this
    check(Array.isArray(doneSteps) && doneSteps.length <= 200)
    check(doneSteps.every((key) => typeof key === 'string' && key.length <= 200))

    const names = data.names ?? [] // older projects do not have this
    check(Array.isArray(names) && names.length <= 255)
    const nameNumbers = [0]
    for (const item of names) {
      check(Number.isInteger(item?.id) && item.id > 0 && item.id < 256 && nameNumbers[item.id] === undefined)
      check(typeof item.name === 'string' && item.name.trim() && item.name.length <= 100)
      nameNumbers[item.id] = item.id
    }

    const { camera, target, turns, lightLock } = data.view ?? {}
    const turning = getTurning()
    const skyTint = controls.find(([control]) => control.id === 'sky-tint')[1]
    return {
      controls,
      plan,
      mainSlot,
      glows: data.glows,
      mixes,
      colors: listColors(palettes, data.glows, skyTint),
      kit: kit.save() ? readKit(data.kit, meshes) : null, // only a kit of several files has places to read
      names,
      doneSteps,
      view: {
        camera: checkDirection(camera, 3),
        target: checkNumbers(target, 3),
        turns: checkTurns(turns, turning),
        lightLock: lightLock && {
          eye: checkDirection(lightLock.eye, 3),
          turns: checkTurns(lightLock.turns, turning),
        },
      },
      parts: meshes.map((mesh) => ({
        mesh,
        metals: unpackMetals(data.parts?.[mesh.name], mesh.geometry.attributes.metal.count / 3, numbers),
        labels: names.length > 0 ? unpackMetals(data.labels?.[mesh.name], mesh.geometry.attributes.label.count / 3, nameNumbers) : null,
      })),
    }
  }

  // Checks a project, then shows it. "keepView" is for undo, which should not move your view.
  function restore(data, { keepView = false } = {}) {
    const project = readProject(keepView ? { ...data, view: view.save() } : data, keepView)
    changeTogether(() => {
      glow.stopPlacing()
      kit.load(project.kit) // first, because it decides how much room the view needs
      if (!keepView) view.load(project.view) // before the controls, because it also unlocks the light sliders
      for (const [control, value] of project.controls) setControl(control, value)
      project.plan.apply() // adds the project's own palettes to yours, if you do not have them
      choosePalette(project.mainSlot)
      glow.load(project.glows)
      // Undo puts every mix back exactly. A project file only adds its own mixes to yours.
      paints.loadMixes(project.mixes, keepView ? project.colors : [])
      parts.setMetals(project.parts, project.names)
      guide.setDone(project.doneSteps)
    })
  }

  async function open(file) {
    try {
      if (!file.name.toLowerCase().endsWith('.json')) throw new Error('Please choose a project file that ends in .json.')
      if (file.size > MAX_MEGABYTES * 1024 * 1024) {
        throw new Error(`This file is too big. The limit is ${MAX_MEGABYTES} MB.`)
      }
      restore(parse(await file.text())) // read straight into memory, nothing is uploaded
      onLoaded()
      say('Project loaded.')
    } catch (error) {
      say(error.message, true)
    }
  }

  document.querySelector('#save-project').addEventListener('click', save)
  document.querySelector('#load-project').addEventListener('click', () => picker.click())
  picker.addEventListener('change', () => {
    const [file] = picker.files
    if (file) open(file)
    picker.value = '' // lets you choose the same file again
  })

  return { getState, restore, modelChanged: () => say('') }
}
