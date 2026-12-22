import { palettes } from './palettes.js'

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

export function setupZoneControls(material, render) {
  const { zoneColors, zoneLimits, bounceStart, softness, outlined } = material.uniforms
  const allZones = { shows: [0, 1, 2, 3, 4] }
  let stage = allZones // which step of the painting guide to show
  const paletteMenu = document.querySelector('#palette-menu')

  // Build one choice for each palette. The first one is chosen at the start.
  palettes.forEach((palette, index) => {
    const label = document.createElement('label')
    const choice = document.createElement('input')
    choice.type = 'radio'
    choice.name = 'palette'
    choice.value = index
    choice.checked = index === 0
    label.append(choice, palette.name)
    paletteMenu.append(label)
  })

  // Build one row for each zone: colour, name, size and slider.
  const rows = zones.map((zone, index) => {
    const label = document.createElement('label')
    const swatch = document.createElement('span')
    const output = document.createElement('output')
    swatch.className = 'swatch'
    label.append(swatch, zone.name, output)

    let slider = null
    if (zone.max) {
      slider = document.createElement('input')
      slider.type = 'range'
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
    zoneLimits.value = [white, highlight, midtone, shadow].map((row) => {
      end += row.slider.valueAsNumber
      return end === 0 ? -1 : end / 100 // -1 hides a zone of size 0 completely
    })
    const bounceSize = bounce.slider.valueAsNumber
    bounceStart.value = bounceSize === 0 ? 2 : 1 - bounceSize / 100 // 2 is never reached

    const deepSize = 100 - end - bounceSize
    if (deepSize === 0) zoneLimits.value[3] = 2 // no deep shadow, so shadow never ends

    for (const row of rows) {
      const size = row === deep ? deepSize : row.slider.value
      row.output.value = `${size}%`
    }

    // An edge can only blend to the middle of the thinner zone beside it.
    const sizes = [white, highlight, midtone, shadow].map((row) => row.slider.valueAsNumber)
    sizes.push(deepSize, bounceSize)
    // The painting guide chooses its own blends. Otherwise your tick boxes decide.
    const blended = (edge) =>
      stage === allZones ? rows[edge + 1].blendBox.checked : stage.blend?.includes(edge)
    softness.value = [0, 1, 2, 3, 4].map((edge) =>
      blended(edge) ? Math.min(sizes[edge], sizes[edge + 1]) / 200 : 0,
    )
    render()
  }

  const mainPalette = () => palettes[paletteMenu.querySelector('input:checked').value]
  // Metal 0 is the main palette. The others are the palettes in order.
  const paletteOf = (metal) => (metal === 0 ? mainPalette() : palettes[metal - 1])

  function updatePalette() {
    const { colors } = mainPalette()
    zoneColors.value.forEach((color, index) => {
      const metal = Math.floor(index / 5)
      color.set(paletteOf(metal).colors[stage.shows[index % 5]])
    })
    for (const row of rows) row.swatch.style.backgroundColor = colors[row.zone.color]
    render()
  }

  function resetSizes() {
    for (const row of rows) if (row.slider) row.slider.value = row.zone.size
    updateSizes()
  }

  paletteMenu.addEventListener('change', updatePalette)
  document.querySelector('#reset-sizes').addEventListener('click', resetSizes)
  updateSizes()
  updatePalette()

  // Used by the painting guide.
  return {
    // One paint for each metal in use, for example the midtone of steel and of gold.
    getPaints(number, metals) {
      const zoneName = zones.find((zone) => zone.color === number).name
      const used = [...new Set(metals.map(paletteOf))]
      return used.map(({ name, colors }) => ({
        name: used.length > 1 ? `${name} ${zoneName.toLowerCase()}` : zoneName,
        color: colors[number],
      }))
    },
    showStage(newStage) {
      stage = newStage ?? allZones
      outlined.value = [0, 1, 2, 3, 4].map((edge) => (stage.outline?.includes(edge) ? 1 : 0))
      updateSizes()
      updatePalette()
    },
  }
}
