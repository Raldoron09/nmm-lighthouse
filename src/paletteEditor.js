import { deletePalette, getPalette, isOwn, savePalette } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'

// Lets you make palettes with colour pickers. They are remembered in this browser.
export function setupPaletteEditor({ zoneControls, parts }) {
  const button = document.querySelector('#edit-palette')
  const options = document.querySelector('#palette-options')
  const nameBox = document.querySelector('#palette-name')
  const surfaceMenu = document.querySelector('#palette-surface')
  const colorList = document.querySelector('#palette-colors')
  const deleteButton = document.querySelector('#delete-palette')
  const message = document.querySelector('#palette-message')

  for (const id of surfaceIds) surfaceMenu.append(new Option(surfaces[id].label, id))

  // One picker for each zone, brightest first, like the zone list.
  const pickers = []
  for (const number of [4, 3, 2, 1, 0]) {
    const label = document.createElement('label')
    const picker = document.createElement('input')
    picker.type = 'color'
    pickers[number] = { picker, text: document.createElement('span') }
    label.append(pickers[number].text, picker)
    colorList.append(label)
  }

  function say(text, isError = false) {
    message.textContent = text
    message.classList.toggle('error', isError)
  }

  function nameZones() {
    pickers.forEach(({ text }, number) => (text.textContent = zoneControls.zoneName(number, surfaceMenu.value)))
  }

  // Copy the chosen palette into the boxes.
  function fill() {
    const slot = zoneControls.getMainSlot()
    const { name, surface, colors } = getPalette(slot)
    nameBox.value = isOwn(slot) ? name : ''
    surfaceMenu.value = surface
    pickers.forEach(({ picker }, number) => (picker.value = colors[number]))
    deleteButton.hidden = !isOwn(slot)
    button.textContent = options.hidden ? (isOwn(slot) ? 'Edit this palette' : 'Make a palette') : 'Close'
    nameZones()
  }

  function choose(slot) {
    const choice = document.querySelector(`#palette-menu input[value="${slot}"]`)
    choice.checked = true
    choice.dispatchEvent(new Event('change', { bubbles: true }))
  }

  button.addEventListener('click', () => {
    options.hidden = !options.hidden
    say('')
    fill()
  })
  surfaceMenu.addEventListener('change', nameZones)
  document.querySelector('#palette-menu').addEventListener('change', () => {
    say('')
    fill()
  })

  document.querySelector('#save-palette').addEventListener('click', () => {
    try {
      const { slot, remembered } = savePalette({
        name: nameBox.value,
        surface: surfaceMenu.value,
        colors: pickers.map(({ picker }) => picker.value),
      })
      choose(slot)
      if (remembered) say('Palette saved.')
      else say('You can use this palette now, but the browser did not let me remember it.', true)
    } catch (error) {
      say(error.message, true)
    }
  })

  deleteButton.addEventListener('click', () => {
    const slot = zoneControls.getMainSlot()
    if (parts.usedMetals().includes(slot + 1)) {
      say('Parts of the model use this palette. Give them another material first.', true)
      return
    }
    choose(0)
    parts.forget(slot + 1)
    deletePalette(slot)
    say('Palette deleted.')
  })
  fill()
  return {
    // Used by the paint rack after it saves a palette.
    show(slot, text) {
      choose(slot)
      say(text)
    },
  }
}
