import { builtInPalettes, surfaceIds } from './palettes.js'
import { readStored, store } from './storage.js'

// Every palette sits in a numbered slot: first the built-in ones, then yours.
export const MAX_OWN = 10
export const PALETTE_SLOTS = builtInPalettes.length + MAX_OWN
const STORAGE_KEY = 'nmm-own-palettes'

const slots = [...builtInPalettes, ...Array(MAX_OWN).fill(null)]
const listeners = []

const isColor = (color) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)

// Returns a clean copy, or null if something is wrong with it.
export function cleanPalette(palette) {
  const { name, surface, colors } = palette ?? {}
  if (typeof name !== 'string' || !name.trim() || name.length > 60) return null
  if (!surfaceIds.includes(surface)) return null
  if (!Array.isArray(colors) || colors.length !== 5 || !colors.every(isColor)) return null
  return { name: name.trim(), surface, colors: colors.map((color) => color.toLowerCase()) }
}

export const isOwn = (slot) => slot >= builtInPalettes.length
export const getPalette = (slot) => slots[slot] ?? null
export const listPalettes = () =>
  slots.map((palette, slot) => ({ slot, palette })).filter(({ palette }) => palette !== null)
export const findByName = (name) =>
  slots.findIndex((palette) => palette?.name.toLowerCase() === name.trim().toLowerCase())
export const onPalettesChanged = (listener) => listeners.push(listener)

// Tells the menus and remembers your palettes. Returns false if they could not be remembered.
function changed() {
  const saved = store(STORAGE_KEY, slots.slice(builtInPalettes.length).filter(Boolean))
  for (const listener of listeners) listener()
  return saved
}

// Saving under the name of one of your palettes replaces it.
export function savePalette(palette) {
  const clean = cleanPalette(palette)
  if (!clean) throw new Error('Please give the palette a name.')
  let slot = findByName(clean.name)
  if (slot >= 0 && !isOwn(slot)) throw new Error('A built-in palette has that name. Please choose another.')
  if (slot < 0) slot = slots.indexOf(null)
  if (slot < 0) throw new Error(`You can keep ${MAX_OWN} palettes. Delete one first.`)
  slots[slot] = clean
  return { slot, remembered: changed() }
}

export function deletePalette(slot) {
  slots[slot] = null
  changed()
}

// Works out where palettes from a project file will go, without changing anything yet.
// With "replace", a palette of yours with the same name gets the old colours back. Undo uses this.
export function planPalettes(list, replace = false) {
  const planned = [...slots]
  const plan = list.map((palette) => {
    const same = (other) =>
      other?.surface === palette.surface &&
      other.colors.join() === palette.colors.join() &&
      (other.name === palette.name || other.name.startsWith(`${palette.name} (`))
    let slot = planned.findIndex(same)
    if (slot < 0 && replace) {
      slot = planned.findIndex((other, n) => isOwn(n) && other?.name === palette.name)
      if (slot >= 0) planned[slot] = palette
    }
    if (slot < 0) {
      slot = planned.indexOf(null)
      if (slot < 0) throw new Error('This project needs more of your own palettes than there is room for. Delete some first.')
      // Never replace a palette of yours that has the same name but other colours.
      const taken = (name) => planned.some((other) => other?.name.toLowerCase() === name.toLowerCase())
      let name = palette.name
      for (let n = 2; taken(name); n++) name = `${palette.name} (${n})`
      planned[slot] = { ...palette, name }
    }
    return slot
  })
  return {
    slots: plan,
    apply() {
      if (planned.every((palette, slot) => palette === slots[slot])) return
      planned.forEach((palette, slot) => (slots[slot] = palette))
      changed()
    },
  }
}

for (const palette of readStored(STORAGE_KEY).map(cleanPalette)) {
  const slot = slots.indexOf(null)
  if (palette && slot >= 0 && findByName(palette.name) < 0) slots[slot] = palette
}
