import { getPalette, listPalettes, onPalettesChanged } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'

// "size" is the starting size in percent. "max" is the slider's upper end.
// The max values add up to 100, so the zones can never overlap.
// "color" says which of the five palette colours the zone uses.
const zones = [
  { name: 'White spot', size: 7, max: 15, color: 4 },
  { name: 'Highlight', size: 11, max: 20, color: 3 },
  { name: 'Midtone', size: 16, max: 25, color: 2 },
  { name: 'Shadow', size: 18, max: 20, color: 1 },
  { name: 'Deep shadow', color: 0 }, // no slider: it fills whatever is left
  { name: 'Bounce light', size: 18, max: 20, color: 1 },
]

// The sliders set the zones of metal. Other surfaces use these fixed zones.
// 0 = facing the light, 1 = facing away from it. -1 and 2 are never reached, so they hide a zone.
const fixedZones = {
  leather: { limits: [0.06, 0.17, 0.33, 0.55], extra: 2 },
  cloth: { limits: [0.07, 0.22, 0.4, 0.6], extra: 2 },
  gem: { limits: [-1, 0.52, 0.65, 0.78], extra: 0.93 }, // for a gem, 0 = facing away from the light
}

const ALL = [0, 1, 2, 3, 4]

export function setupZoneControls(material, render, sky) {
  const { zoneColors, surfaceKinds, zoneLimits, bounceStart, softness, outlined } = material.uniforms
  let stage = null // during the painting guide: what each kind of surface looks like
  const paletteMenu = document.querySelector('#palette-menu')

  let mainSlot = 0 // which palette is the main one

  // Build one choice for each palette, grouped by surface.
  function buildMenu() {
    paletteMenu.querySelectorAll('label, p').forEach((item) => item.remove())
    for (const id of surfaceIds) {
      const heading = document.createElement('p')
      heading.textContent = surfaces[id].label
      paletteMenu.append(heading)
      for (const { slot, palette } of listPalettes()) {
        if (palette.surface !== id) continue
        const label = document.createElement('label')
        const choice = document.createElement('input')
        choice.type = 'radio'
        choice.name = 'palette'
        choice.value = slot
        choice.checked = slot === mainSlot
        label.append(choice, palette.name)
        paletteMenu.append(label)
      }
    }
  }

  // Build one row for each zone: colour, name, size and slider.
  const rows = zones.map((zone, index) => {
    const id = zone.name.toLowerCase().replace(' ', '-') // project files use these names
    const label = document.createElement('label')
    const swatch = document.createElement('span')
    const output = document.createElement('output')
    swatch.className = 'swatch'
    label.append(swatch, zone.name, output)

    let slider = null
    if (zone.max) {
      slider = document.createElement('input')
      slider.type = 'range'
      slider.id = `size-${id}`
      slider.min = 0
      slider.max = zone.max
      slider.value = zone.size
      slider.addEventListener('input', updateSizes)
      label.append(slider)
    }
    document.querySelector('#zone-list').append(label)

    // A tick box that softens the edge between this zone and the one above it.
    let blendBox = null
    if (index > 0) {
      const blendLabel = document.createElement('label')
      blendBox = document.createElement('input')
      blendBox.type = 'checkbox'
      blendBox.id = `blend-${id}`
      blendBox.addEventListener('change', updateSizes)
      blendLabel.className = 'blend'
      blendLabel.append(blendBox, `Blend with ${zones[index - 1].name.toLowerCase()}`)
      document.querySelector('#zone-list').append(blendLabel)
    }
    return { zone, swatch, output, slider, blendBox }
  })

  function updateSizes() {
    const [white, highlight, midtone, shadow, deep, bounce] = rows
    let end = 0
    // Each zone starts where the brighter one before it ends.
    const metalLimits = [white, highlight, midtone, shadow].map((row) => {
      end += row.slider.valueAsNumber
      return end === 0 ? -1 : end / 100 // -1 hides a zone of size 0 completely
    })
    const bounceSize = bounce.slider.valueAsNumber
    const metalBounce = bounceSize === 0 ? 2 : 1 - bounceSize / 100 // 2 is never reached

    const deepSize = 100 - end - bounceSize
    if (deepSize === 0) metalLimits[3] = 2 // no deep shadow, so shadow never ends

    for (const row of rows) {
      const size = row === deep ? deepSize : row.slider.value
      row.output.value = `${size}%`
    }

    // Shares of the whole, brightest zone first, with the bounce light last.
    const metalSizes = [white, highlight, midtone, shadow].map((row) => row.slider.valueAsNumber / 100)
    metalSizes.push(deepSize / 100, bounceSize / 100)

    // The painting guide chooses its own blends. Otherwise your tick boxes decide.
    const blended = (id, edge) => (stage ? stage[id].blend?.includes(edge) : rows[edge + 1].blendBox.checked)

    surfaceIds.forEach((id, kind) => {
      const { limits, extra } = id === 'metal' ? { limits: metalLimits, extra: metalBounce } : fixedZones[id]
      let sizes = metalSizes
      if (id !== 'metal') {
        const ends = [0, ...limits.map((limit) => Math.max(limit, 0)), 1]
        sizes = [...ALL.map((n) => ends[n + 1] - ends[n]), 0] // no bounce light. A gem's white dot stays crisp
      }
      // In the guide, a gem has no white dot until the step that adds it.
      const hideDot = id === 'gem' && stage && stage.gem.shows[4] !== 4
      limits.forEach((limit, n) => (zoneLimits.value[kind * 4 + n] = limit))
      bounceStart.value[kind] = hideDot ? 2 : extra
      for (const edge of ALL) {
        // An edge can only blend to the middle of the thinner zone beside it.
        softness.value[kind * 5 + edge] = blended(id, edge) ? Math.min(sizes[edge], sizes[edge + 1]) / 2 : 0
        outlined.value[kind * 5 + edge] = stage?.[id].outline?.includes(edge) ? 1 : 0
      }
    })
    render()
  }

  // Material 0 is the main palette. The others are the palettes in order.
  const paletteOf = (number) => (number > 0 && getPalette(number - 1)) || getPalette(mainSlot)

  function updatePalette() {
    surfaceKinds.value.forEach((_, number) => {
      const { colors, surface } = paletteOf(number)
      const shows = stage?.[surface].shows ?? ALL
      surfaceKinds.value[number] = surfaceIds.indexOf(surface)
      shows.forEach((shown, n) => zoneColors.value[number * 5 + n].set(colors[shown]))
    })
    sky.setPalettes(surfaceKinds.value.map((_, number) => paletteOf(number)), stage?.metal)
    for (const row of rows) row.swatch.style.backgroundColor = getPalette(mainSlot).colors[row.zone.color]
    render()
  }

  function resetSizes() {
    for (const row of rows) if (row.slider) row.slider.value = row.zone.size
    updateSizes()
  }

  paletteMenu.addEventListener('change', (event) => {
    mainSlot = Number(event.target.value)
    updatePalette()
  })
  document.querySelector('#reset-sizes').addEventListener('click', resetSizes)
  onPalettesChanged(() => {
    buildMenu()
    updatePalette()
  })
  buildMenu()
  updateSizes()
  updatePalette()

  const zoneName = (number, surface) =>
    number === 4 ? surfaces[surface].brightest : zones.find((zone) => zone.color === number).name
  // The palettes in use, without repeats.
  const getMaterials = (numbers) => [...new Set(numbers.map(paletteOf))]

  return {
    getMaterials,
    zoneName,
    getMainSlot: () => mainSlot,
    // One paint for each material in use, for example the midtone of steel and of gold.
    // Give a surface to list only the paints for that surface.
    getPaints(number, numbers, onlySurface) {
      const used = getMaterials(numbers)
      return used
        .filter(({ surface }) => !onlySurface || surface === onlySurface)
        .map(({ name, colors, surface }) => ({
          name: used.length > 1 ? `${name} ${zoneName(number, surface).toLowerCase()}` : zoneName(number, surface),
          color: colors[number],
        }))
    },
    showStage(newStage) {
      stage = newStage
      updateSizes()
      updatePalette()
    },
  }
}
