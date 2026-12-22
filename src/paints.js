import { isSolidPaint } from './paintKinds.js'
import { describeRecipe, findRecipe } from './recipes.js'
import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-own-paints'
const MIXES_KEY = 'nmm-mixes'
const MAX_PAINTS = 1000
const MAX_MIXES = 200

// Reads a line such as "My red #a01c1c".
function readLine(line) {
  const found = /^(.{1,100}?)[\s,;]+(#[0-9a-f]{6})$/i.exec(line.trim())
  return found && { name: found[1], color: found[2].toLowerCase() }
}

const tidyParts = (parts) => parts.map(({ name, color, amount }) => ({ name, color, amount }))

// Checks a remembered mix, so damaged data can never break the app.
export function cleanMix(mix) {
  const isColor = (color) => typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color)
  const isPart = (part) =>
    typeof part?.name === 'string' && part.name.length <= 100 && isColor(part.color) &&
    Number.isInteger(part.amount) && part.amount > 0 && part.amount <= 100
  const { color, parts } = mix ?? {}
  if (!isColor(color) || !Array.isArray(parts) || parts.length < 1 || parts.length > 4 || !parts.every(isPart)) return null
  return [color, tidyParts(parts)]
}

// Keeps a list of the paints you own and finds the best one, or a mix, for a colour.
export function setupPaints({ getMaterials, getExtras, zoneName, onChange }) {
  const nameBox = document.querySelector('#paint-name')
  const colorBox = document.querySelector('#paint-color')
  const listBox = document.querySelector('#paint-list')
  const message = document.querySelector('#paint-message')
  const matches = document.querySelector('#paint-matches')

  // Saved as lines of text, so the same check is used every time.
  const readLines = (lines) => lines.map(readLine).filter(Boolean).slice(0, MAX_PAINTS)
  let paints = readLines(readStored(STORAGE_KEY).filter((line) => typeof line === 'string'))
  const toLines = () => paints.map(({ name, color }) => `${name} ${color}`)

  function say(text, isError = false) {
    message.textContent = text
    message.classList.toggle('error', isError)
  }

  const mixes = new Map(readStored(MIXES_KEY).map(cleanMix).filter(Boolean)) // the mixes you adjusted yourself
  let recipes = new Map() // answers we already worked out, until your list changes
  const listeners = []

  function keep(text, isError) {
    recipes = new Map()
    for (const listener of listeners) listener()
    if (store(STORAGE_KEY, toLines())) say(text, isError)
    else say('You can use these paints now, but the browser did not let me remember them.', true)
    refresh()
    onChange()
  }

  const getSolid = () => paints.filter(({ name }) => isSolidPaint(name))

  // One of your paints, or a mix of them. Returns null if you have none that suit.
  function getRecipe(color) {
    if (mixes.has(color)) return describeRecipe(color, mixes.get(color)) // your own mix wins
    if (!recipes.has(color)) recipes.set(color, findRecipe(color, getSolid()))
    return recipes.get(color)
  }

  // Remembers your own mix for a colour. Use null to go back to the suggested one.
  function keepMix(color, parts) {
    changeMix(color, parts)
    storeMixes()
    refresh()
    onChange()
  }

  function changeMix(color, parts) {
    mixes.delete(color)
    if (parts) mixes.set(color, tidyParts(parts))
    if (mixes.size > MAX_MIXES) mixes.delete(mixes.keys().next().value) // forget the oldest
  }
  const storeMixes = () => store(MIXES_KEY, [...mixes].map(([wanted, list]) => ({ color: wanted, parts: list })))

  // Your own mixes for the colours in a project.
  const saveMixes = (colors) => colors.filter((color) => mixes.has(color)).map((color) => ({ color, parts: mixes.get(color) }))

  // Puts the mixes from a project back. Colours in "forget" go back to the suggested mix first.
  function loadMixes(list, forget) {
    for (const color of forget) changeMix(color, null)
    for (const { color, parts } of list) changeMix(color, parts)
    storeMixes()
  }

  function makeSwatch(color) {
    const swatch = document.createElement('span')
    swatch.className = 'swatch'
    swatch.style.backgroundColor = color
    return swatch
  }

  // For each material on screen: the zone colour, your best paint or mix, and how good the match is.
  function refresh() {
    matches.replaceChildren()
    if (paints.length === 0) return
    const skipped = paints.length - getSolid().length
    if (skipped > 0) {
      const note = document.createElement('p')
      note.textContent = `Not used here: ${skipped} metallic, see-through or special ${skipped === 1 ? 'paint' : 'paints'}. NMM needs flat, solid colours.`
      matches.append(note)
    }
    if (getSolid().length === 0) return
    for (const { name, surface, colors } of getMaterials()) {
      const heading = document.createElement('h3')
      heading.textContent = name
      matches.append(heading)
      for (const number of [4, 3, 2, 1, 0]) {
        const recipe = getRecipe(colors[number])
        const row = document.createElement('div')
        const text = document.createElement('span')
        text.textContent = `${zoneName(number, surface)}: ${recipe.text} (${recipe.quality})`
        row.append(makeSwatch(colors[number]), makeSwatch(recipe.color), text)
        matches.append(row)
      }
    }
    for (const { name, colors } of getExtras()) {
      const heading = document.createElement('h3')
      heading.textContent = name
      matches.append(heading)
      for (const { name: zone, color } of colors) {
        const recipe = getRecipe(color)
        const row = document.createElement('div')
        const text = document.createElement('span')
        text.textContent = `${zone}: ${recipe.text} (${recipe.quality})`
        row.append(makeSwatch(color), makeSwatch(recipe.color), text)
        matches.append(row)
      }
    }
  }

  const findSame = (wanted) => paints.findIndex(({ name }) => name.toLowerCase() === wanted.toLowerCase())

  function add(name, color) {
    const paint = readLine(`${name.trim()} ${color}`)
    if (!name.trim() || !paint) {
      say('Please type a name for the paint.', true)
      return
    }
    const same = findSame(paint.name)
    if (same < 0 && paints.length >= MAX_PAINTS) {
      say(`You can keep ${MAX_PAINTS} paints.`, true)
      return
    }
    if (same >= 0) paints[same] = paint
    else paints.push(paint)
    listBox.value = toLines().join('\n')
    keep(same >= 0 ? `Updated ${paint.name}.` : `Added ${paint.name}.`)
    return true
  }

  function remove(name) {
    const [paint] = paints.splice(findSame(name), 1)
    listBox.value = toLines().join('\n')
    keep(`Removed ${paint.name}.`)
  }

  document.querySelector('#add-paint').addEventListener('click', () => {
    if (add(nameBox.value, colorBox.value)) nameBox.value = ''
  })

  listBox.addEventListener('change', () => {
    const lines = listBox.value.split('\n').filter((line) => line.trim())
    const wrong = lines.filter((line) => !readLine(line))
    paints = readLines(lines)
    const count = `${paints.length} ${paints.length === 1 ? 'paint' : 'paints'} saved.`
    if (wrong.length > 0) keep(`${count} Not understood: "${wrong[0].slice(0, 60)}". End each line with a colour like #a01c1c.`, true)
    else if (lines.length > MAX_PAINTS) keep(`${count} That is the limit, so the rest were left out.`, true)
    else keep(count)
  })

  listBox.value = toLines().join('\n')
  return {
    refresh,
    getRecipe,
    keepMix,
    saveMixes,
    loadMixes,
    isKept: (color) => mixes.has(color),
    listSolid: getSolid,
    hasPaints: () => getSolid().length > 0,
    // Used by the paint search and the paint rack.
    list: () => paints,
    has: (name) => findSame(name) >= 0,
    add,
    remove,
    onListChanged: (listener) => listeners.push(listener),
    askColor(name) {
      nameBox.value = name
      say('I have no trustworthy colour for this paint. Pick its colour, then click Add paint.')
      colorBox.focus()
    },
  }
}
