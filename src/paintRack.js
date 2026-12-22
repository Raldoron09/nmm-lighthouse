import { addBottleShapes, makeBottle } from './bottles.js'
import { brands, catalogue, listRanges, simplify } from './paintCatalogue.js'
import { isSolidPaint } from './paintKinds.js'
import { findByName, isOwn, savePalette } from './paletteLibrary.js'
import { surfaceIds, surfaces } from './palettes.js'
import { describeColor, families, fillGaps, findPartners, getFamily, isInOrder } from './schemeColors.js'
import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-scheme'
const MAX_ROWS = 4
const CHUNK = 120 // how many bottles to add at a time while you scroll
const MY_PAINTS = 'mine'
const PLACES = [0, 1, 2, 3, 4] // darkest to lightest

const emptyRow = () => ({ name: '', surface: 'metal', slots: PLACES.map(() => null) })

// Checks a remembered row, so damaged data can never break the app.
function cleanRow(row) {
  const { name, surface, slots } = row ?? {}
  if (typeof name !== 'string' || !surfaceIds.includes(surface) || !Array.isArray(slots) || slots.length !== 5) return null
  return {
    name: name.slice(0, 40),
    surface,
    slots: slots.map((slot) =>
      typeof slot?.label === 'string' && /^#[0-9a-f]{6}$/.test(slot.color)
        ? { label: slot.label.slice(0, 200), color: slot.color }
        : null,
    ),
  }
}

function make(tag, className, text) {
  const item = document.createElement(tag)
  if (className) item.className = className
  if (text) item.textContent = text
  if (tag === 'button') item.type = 'button'
  return item
}

// "Khorne Red (Warhammer Base)" becomes "Khorne Red".
const shortName = (label) => label.replace(/ \((?:Warhammer|Vallejo|AK 3rd Gen) .*\)$/, '')

// A window with every paint as a bottle, where you build a colour scheme.
export function setupPaintRack({ paints, zoneName, showPalette }) {
  const get = (id) => document.querySelector(`#${id}`)
  const rack = get('rack')
  const searchBox = get('rack-search')
  const brandMenu = get('rack-brand')
  const rangeMenu = get('rack-range')
  const ownedBox = get('rack-owned')
  const specialBox = get('rack-special')
  const nearBox = get('rack-near')
  const nearOff = get('rack-near-off')
  const shelf = get('rack-bottles')
  const source = get('scheme-source')
  const message = get('scheme-message')

  let all = [] // every paint with a colour, including the ones you typed in
  let owned = new Set()
  let family = ''
  let useNear = false
  let chosen = null // the paint shown at the top right
  let rows = readStored(STORAGE_KEY).map(cleanRow).filter(Boolean).slice(0, MAX_ROWS)
  if (rows.length === 0) rows = [emptyRow()]
  let active = { row: 0, place: 2 } // the place the next bottle goes to, or null

  function say(text, isError = false) {
    message.textContent = text
    message.classList.toggle('error', isError)
  }

  // ---------- The paints ----------

  const looks = new Map() // working out how a colour looks only needs doing once
  function getLook(color) {
    if (!looks.has(color)) {
      const look = describeColor(color)
      looks.set(color, { ...look, family: getFamily(look) })
    }
    return looks.get(color)
  }

  const isOwned = (label) => owned.has(label.toLowerCase())

  function readPaints() {
    const mine = new Map(paints.list().map((paint) => [paint.name.toLowerCase(), paint]))
    owned = new Set(mine.keys())
    all = catalogue.map((paint) => {
      const own = mine.get(paint.label.toLowerCase())
      mine.delete(paint.label.toLowerCase())
      return own ? { ...paint, color: own.color } : paint // your own colour for it wins
    })
    // Whatever is left are paints you typed in yourself.
    for (const { name, color } of mine.values()) {
      all.push({ name, brand: '', range: 'Typed in by you', code: '', color, label: name, words: simplify(name) })
    }
    all = all
      .filter(({ color }) => color)
      .map((paint) => ({ ...paint, look: getLook(paint.color), solid: isSolidPaint(paint.label) }))
  }

  // The paints that suggestions may use.
  const getSource = () =>
    all.filter(
      (paint) =>
        paint.solid &&
        !paint.range.includes('discontinued') &&
        (!source.value || (source.value === MY_PAINTS ? isOwned(paint.label) : paint.brand === source.value)),
    )

  // ---------- The shelf of bottles ----------

  let found = []
  let shown = 0
  let ownButtons = [] // so they can change without drawing the shelf again

  function makeCard(paint) {
    const card = make('div', 'card')
    const pick = make('button', 'pick')
    pick.draggable = true
    pick.title = paint.label
    pick.append(makeBottle(paint), make('span', '', paint.name), make('small', '', `${paint.range} ${paint.code}`.trim()))
    pick.addEventListener('click', () => choose(paint))
    pick.addEventListener('dragstart', (event) => {
      event.dataTransfer.setData('text/plain', paint.label)
      event.dataTransfer.effectAllowed = 'copy'
    })
    const own = make('button', 'own')
    own.addEventListener('click', () => toggleOwned(paint))
    ownButtons.push({ own, paint })
    showOwned({ own, paint })
    card.append(pick, own)
    return card
  }

  function showOwned({ own, paint }) {
    const has = isOwned(paint.label)
    own.textContent = has ? '✓' : '+'
    own.title = has ? 'You own this. Click to remove it from your paints' : 'Add to the paints you own'
    own.setAttribute('aria-label', `${own.title}: ${paint.name}`)
    own.classList.toggle('has', has)
  }

  function toggleOwned({ label, color }) {
    if (isOwned(label)) paints.remove(label)
    else if (!paints.add(label, color)) say('Your list of paints is full.', true)
  }

  function showMore() {
    if (shown >= found.length) return
    shelf.append(...found.slice(shown, shown + CHUNK).map(makeCard))
    shown += CHUNK
  }

  const difference = (a, b) => Math.hypot(...a.map((value, n) => value - b[n]))

  function refreshShelf() {
    const wanted = simplify(searchBox.value).split(' ').filter(Boolean)
    found = all.filter(
      (paint) =>
        (!brandMenu.value || paint.brand === brandMenu.value) &&
        (!rangeMenu.value || paint.range === rangeMenu.value) &&
        (!ownedBox.checked || isOwned(paint.label)) &&
        (specialBox.checked || paint.solid) &&
        (!family || paint.look.family === family) &&
        wanted.every((word) => paint.words.includes(word)),
    )
    if (useNear) {
      const { lab } = getLook(nearBox.value)
      found = found
        .map((paint) => ({ paint, gap: difference(lab, paint.look.lab) }))
        .sort((a, b) => a.gap - b.gap)
        .map(({ paint }) => paint)
    } else {
      const order = (paint) => families.indexOf(paint.look.family)
      found.sort((a, b) => order(a) - order(b) || a.look.light - b.look.light)
    }
    nearOff.hidden = !useNear
    get('rack-count').textContent =
      found.length > 0
        ? `${found.length.toLocaleString()} ${found.length === 1 ? 'paint' : 'paints'}`
        : ownedBox.checked && owned.size === 0
          ? 'You have not added any paints yet. Click the + on a bottle you own.'
          : 'No paints found. Try fewer letters or another colour.'
    shown = 0
    ownButtons = []
    shelf.replaceChildren()
    shelf.scrollTop = 0
    showMore()
  }

  shelf.addEventListener('scroll', () => {
    if (shelf.scrollTop + shelf.clientHeight > shelf.scrollHeight - 600) showMore()
  })

  function fillRanges() {
    rangeMenu.replaceChildren(new Option('All ranges', ''))
    for (const range of listRanges(brandMenu.value)) rangeMenu.append(new Option(range, range))
    rangeMenu.disabled = !brandMenu.value // choose a brand first
  }

  const familyButtons = ['', ...families].map((name) => {
    const button = make('button', '', name || 'All colours')
    button.setAttribute('aria-pressed', name === '')
    button.addEventListener('click', () => {
      family = name
      for (const other of familyButtons) other.setAttribute('aria-pressed', other === button)
      refreshShelf()
    })
    return button
  })
  get('rack-families').append(...familyButtons)

  // ---------- The scheme ----------

  // Puts a paint in the active place, then moves on to the next empty one in that row.
  function choose(paint) {
    chosen = paint
    say('')
    if (active) place(paint, active)
    else {
      say('Click a place in your scheme to change it to this paint.')
      refreshScheme()
    }
  }

  function place({ label, color }, { row, place: number }) {
    const { slots } = rows[row]
    slots[number] = { label, color }
    const next = [...PLACES.slice(number + 1), ...PLACES].find((n) => !slots[n])
    active = next === undefined ? null : { row, place: next }
    refreshScheme()
  }

  function startRow(paint) {
    const isBlank = ({ slots }) => slots.every((slot) => !slot)
    let index = rows.findIndex(isBlank)
    if (index < 0) {
      if (rows.length >= MAX_ROWS) {
        say(`A scheme can have ${MAX_ROWS} colours. Remove one first.`, true)
        return
      }
      index = rows.push(emptyRow()) - 1
    }
    rows[index].slots[2] = { label: paint.label, color: paint.color }
    fillRow(index)
  }

  function fillRow(index) {
    const row = rows[index]
    row.slots = fillGaps(row.slots, row.surface, getSource())
    const next = row.slots.findIndex((slot) => !slot)
    active = next < 0 ? null : { row: index, place: next }
    refreshScheme()
    if (next < 0) say('Filled. Click any place to swap its paint.')
    else say('Some places are still empty, because none of the paints I may suggest suits them.')
  }

  // A small ball that shows the five colours together.
  function makeBall({ slots }) {
    const SVG = 'http://www.w3.org/2000/svg'
    const ball = document.createElementNS(SVG, 'svg')
    ball.setAttribute('viewBox', '0 0 60 60')
    ball.setAttribute('aria-hidden', 'true')
    ball.classList.add('ball')
    const circles = [[30, 30, 28], [28, 27, 23.5], [25.5, 24, 18], [23, 21, 11], [21, 19, 4.5]]
    circles.forEach(([x, y, r], n) => {
      const circle = document.createElementNS(SVG, 'circle')
      for (const [name, value] of Object.entries({ cx: x, cy: y, r, fill: slots[n]?.color ?? '#3a3f48' })) {
        circle.setAttribute(name, value)
      }
      ball.append(circle)
    })
    return ball
  }

  const findPaint = (label) => all.find((paint) => paint.label === label)

  function makePlace(row, index, number) {
    const slot = row.slots[number]
    const zone = zoneName(number, row.surface)
    const isActive = active?.row === index && active.place === number
    const button = make('button', 'place')
    if (slot) button.append(makeBottle({ ...findPaint(slot.label), color: slot.color }))
    else button.append(make('span', 'empty', '?'))
    button.append(make('small', '', zone))
    button.title = `${zone}: ${slot ? slot.label : 'empty'}`
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', isActive)
    button.addEventListener('click', () => {
      active = isActive ? null : { row: index, place: number }
      if (slot) chosen = findPaint(slot.label) ?? chosen
      say('')
      refreshScheme()
      // The button was drawn again, so give the new one the keyboard focus.
      get('scheme-rows').children[index]?.querySelectorAll('.place')[number].focus()
    })
    button.addEventListener('dragover', (event) => {
      event.preventDefault()
      button.classList.add('over')
    })
    button.addEventListener('dragleave', () => button.classList.remove('over'))
    button.addEventListener('drop', (event) => {
      event.preventDefault()
      const paint = findPaint(event.dataTransfer.getData('text/plain'))
      if (!paint) return
      chosen = paint
      say('')
      place(paint, { row: index, place: number })
    })
    return button
  }

  function makeRow(row, index) {
    const box = make('div', 'scheme-row')
    const top = make('div', 'scheme-top')
    const name = make('input')
    name.type = 'text'
    name.maxLength = 40
    name.placeholder = `Colour ${index + 1} name`
    name.setAttribute('aria-label', name.placeholder)
    name.value = row.name
    name.addEventListener('input', () => {
      row.name = name.value
      remember()
    })
    const surface = make('select')
    surface.setAttribute('aria-label', 'Surface')
    for (const id of surfaceIds) surface.append(new Option(surfaces[id].label, id))
    surface.value = row.surface
    surface.addEventListener('change', () => {
      row.surface = surface.value
      refreshScheme()
    })
    top.append(makeBall(row), name, surface)

    const places = make('div', 'places')
    places.append(...PLACES.map((number) => makePlace(row, index, number)))

    const buttons = make('div', 'scheme-buttons')
    const count = row.slots.filter(Boolean).length
    const fill = make('button', '', 'Fill the gaps')
    fill.disabled = count === 0 || count === 5
    fill.title = 'Suggest paints for the empty places'
    fill.addEventListener('click', () => fillRow(index))
    const clear = make('button', '', 'Clear')
    clear.disabled = count === 0
    clear.addEventListener('click', () => {
      row.slots = emptyRow().slots
      active = { row: index, place: 2 }
      say('')
      refreshScheme()
    })
    buttons.append(fill, clear)
    if (rows.length > 1) {
      const remove = make('button', '', 'Remove')
      remove.addEventListener('click', () => {
        rows.splice(index, 1)
        active = null
        say('')
        refreshScheme()
      })
      buttons.append(remove)
    }
    box.append(top, places, buttons)
    if (!isInOrder(row.slots)) {
      box.append(make('p', 'error', 'These should go from dark to light, or the metal will not look shiny.'))
    }
    return box
  }

  // The chosen paint, with colours that go well with it.
  function refreshDetail() {
    const box = get('rack-detail')
    if (!chosen) {
      box.replaceChildren(make('p', '', 'Click a bottle to see colours that go well with it.'))
      return
    }
    const text = make('div')
    text.append(make('strong', '', chosen.name), make('p', '', `${chosen.brand} ${chosen.range} ${chosen.code}`.trim()))
    if (chosen.rough) text.append(make('p', '', 'The colour is a rough guess.'))
    if (!chosen.solid) text.append(make('p', 'error', 'This paint sparkles or is see-through, so it does not suit NMM.'))
    const own = make('button', '', isOwned(chosen.label) ? '✓ I own this' : 'I own this')
    own.setAttribute('aria-pressed', isOwned(chosen.label))
    own.addEventListener('click', () => toggleOwned(chosen))
    text.append(own)

    const partners = make('div', 'partners')
    const list = findPartners(chosen.color, getSource())
    for (const { name, about, paint } of list) {
      const button = make('button', 'partner')
      button.title = `${name}, ${about}: ${paint.label}. Click to add it to your scheme`
      button.append(makeBottle(paint), make('small', '', name))
      button.setAttribute('aria-label', button.title)
      button.addEventListener('click', () => startRow(paint))
      partners.append(button)
    }
    const heading =
      list.length > 0
        ? 'Goes well with (click to add):'
        : describeColor(chosen.color).strength < 0.025
          ? 'A grey, black or white goes with every colour.'
          : 'No suggestions. Try another choice in "Suggest from".'
    box.replaceChildren(makeBottle(chosen), text, make('p', 'wide', heading), partners)
  }

  const remember = () => store(STORAGE_KEY, rows)

  function refreshShopping() {
    const used = new Set(rows.flatMap(({ slots }) => slots.filter(Boolean).map(({ label }) => label)))
    const missing = [...used].filter((label) => !isOwned(label))
    get('scheme-shopping').textContent =
      used.size === 0
        ? ''
        : missing.length === 0
          ? 'You own every paint in this scheme.'
          : `Not in your paints yet (${missing.length}): ${missing.join(', ')}.`
  }

  function refreshScheme() {
    get('scheme-rows').replaceChildren(...rows.map(makeRow))
    get('scheme-add').disabled = rows.length >= MAX_ROWS
    get('scheme-save').disabled = !rows.some(({ slots }) => slots.every(Boolean))
    refreshShopping()
    refreshDetail()
    remember()
  }

  // ---------- Saving ----------

  // If you gave no name, use the midtone paint, but never replace a palette by accident.
  function pickName(row) {
    const start = shortName(row.slots[2].label).slice(0, 34)
    const taken = (name) => findByName(name) >= 0 || rows.some((other) => other.name.trim().toLowerCase() === name.toLowerCase())
    let name = start
    for (let n = 2; taken(name); n++) name = `${start} (${n})`
    return name
  }

  function save() {
    const full = rows.filter(({ slots }) => slots.every(Boolean))
    const names = full.map(({ name }) => name.trim().toLowerCase()).filter(Boolean)
    if (new Set(names).size < names.length) {
      say('Two colours have the same name. Please change one.', true)
      return
    }
    const saved = []
    let remembered = true
    try {
      for (const row of full) {
        if (!row.name.trim()) row.name = pickName(row)
        const result = savePalette({ name: row.name, surface: row.surface, colors: row.slots.map(({ color }) => color) })
        remembered &&= result.remembered
        saved.push({ slot: result.slot, name: row.name.trim() })
      }
    } catch (error) {
      refreshScheme()
      say(saved.length > 0 ? `Saved ${saved.map(({ name }) => name).join(', ')}, but then: ${error.message}` : error.message, true)
      return
    }
    refreshScheme()
    const others = saved.slice(1).map(({ name }) => name)
    showPalette(
      saved[0].slot,
      `Showing ${saved[0].name}.` +
        (others.length > 0 ? ` To use ${others.join(', ')}, open Paint parts below.` : '') +
        (remembered ? '' : ' The browser did not let me remember the palettes.'),
    )
    document.querySelector('#tabs [data-tab=colours]').click()
    rack.close()
  }

  // ---------- Opening and buttons ----------

  function open() {
    readPaints()
    say('')
    refreshShelf()
    refreshScheme()
    rack.showModal()
  }

  addBottleShapes()
  brandMenu.append(new Option('All brands', ''), ...brands.map((brand) => new Option(brand, brand)))
  source.append(
    new Option('all brands', ''),
    ...brands.map((brand) => new Option(brand, brand)),
    new Option('paints I own', MY_PAINTS),
  )
  fillRanges()

  for (const button of document.querySelectorAll('[data-open-rack]')) button.addEventListener('click', open)
  get('rack-close').addEventListener('click', () => rack.close())
  searchBox.addEventListener('input', refreshShelf)
  brandMenu.addEventListener('change', () => {
    fillRanges()
    refreshShelf()
  })
  for (const box of [rangeMenu, ownedBox, specialBox]) box.addEventListener('change', refreshShelf)
  nearBox.addEventListener('input', () => {
    useNear = true
    refreshShelf()
  })
  nearOff.addEventListener('click', () => {
    useNear = false
    refreshShelf()
  })
  source.addEventListener('change', refreshDetail)
  get('scheme-add').addEventListener('click', () => {
    rows.push(emptyRow())
    active = { row: rows.length - 1, place: 2 }
    say('')
    refreshScheme()
  })
  get('scheme-save').addEventListener('click', save)

  const findLabel = (color) =>
    rows.flatMap(({ slots }) => slots).find((slot) => slot?.color === color)?.label ?? null

  // Bottles dragged here must not look like a dropped STL file.
  for (const name of ['dragover', 'drop']) {
    rack.addEventListener(name, (event) => {
      event.preventDefault()
      event.stopPropagation()
    })
  }

  paints.onListChanged(() => {
    if (!rack.open) return
    // Wait until the list has finished changing.
    queueMicrotask(() => {
      readPaints()
      ownButtons.forEach(showOwned)
      refreshShopping()
      refreshDetail()
    })
  })
  return { findLabel } // names a colour that came from your scheme
}
