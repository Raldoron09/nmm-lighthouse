import ranges from './data/paintRanges.json'

const MAX_SHOWN = 60

// Ignores capitals, accents and punctuation, so "nurgles" finds "Nurgle's".
const simplify = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, '')

// "Citadel" is the old name of the Warhammer paints, so both words work.
const otherNames = { Warhammer: 'citadel games workshop' }

const catalogue = ranges.flatMap(({ brand, range, paints }) =>
  paints.map(([name, code, color, rough]) => ({
    name,
    brand,
    range,
    code,
    color, // empty if no trustworthy colour was found
    rough: Boolean(rough),
    label: `${name} (${brand} ${range}${code ? ` ${code}` : ''})`, // the name in your own list
    simpleName: simplify(name),
    words: simplify(`${name} ${brand} ${range} ${code} ${otherNames[brand] ?? ''}`),
  })),
)

// Search the built-in paint ranges and add paints to your own list.
export function setupPaintSearch(paints) {
  const searchBox = document.querySelector('#paint-search')
  const brandMenu = document.querySelector('#paint-brand')
  const rangeMenu = document.querySelector('#paint-range')
  const count = document.querySelector('#paint-count')
  const results = document.querySelector('#paint-results')

  brandMenu.append(new Option('All brands', ''))
  for (const brand of new Set(ranges.map(({ brand }) => brand))) brandMenu.append(new Option(brand, brand))

  function fillRanges() {
    rangeMenu.replaceChildren(new Option('All ranges', ''))
    for (const { brand, range } of ranges) {
      if (brand === brandMenu.value) rangeMenu.append(new Option(range, range))
    }
    rangeMenu.disabled = !brandMenu.value // choose a brand first
  }

  function find() {
    const wanted = simplify(searchBox.value).split(' ').filter(Boolean)
    const found = catalogue.filter(
      (paint) =>
        (!brandMenu.value || paint.brand === brandMenu.value) &&
        (!rangeMenu.value || paint.range === rangeMenu.value) &&
        wanted.every((word) => paint.words.includes(word)),
    )
    // Names that start with your words come first.
    const start = wanted.join(' ')
    const score = ({ simpleName }) => (simpleName === start ? 0 : simpleName.startsWith(start) ? 1 : 2)
    return start ? found.sort((a, b) => score(a) - score(b)) : found
  }

  function makeRow(paint) {
    const row = document.createElement('li')
    const swatch = document.createElement('span')
    const text = document.createElement('span')
    const detail = document.createElement('small')
    const button = document.createElement('button')
    swatch.className = 'swatch'
    if (paint.color) swatch.style.backgroundColor = paint.color
    else swatch.textContent = '?'
    detail.textContent = `${paint.brand} ${paint.range} ${paint.code}${paint.rough ? ' (rough colour)' : ''}`
    text.append(paint.name, detail)
    button.type = 'button'

    function showState() {
      const owned = paints.has(paint.label)
      button.textContent = owned ? 'Remove' : paint.color ? 'Add' : 'Pick colour'
      button.setAttribute('aria-label', `${button.textContent}: ${paint.label}`)
      row.classList.toggle('owned', owned)
    }
    button.addEventListener('click', () => {
      if (paints.has(paint.label)) paints.remove(paint.label)
      else if (paint.color) paints.add(paint.label, paint.color)
      else paints.askColor(paint.label)
    })
    showState()
    row.append(swatch, text, button)
    return { row, showState }
  }

  let rows = []
  function refresh() {
    const searching = searchBox.value.trim() || brandMenu.value
    const found = searching ? find() : []
    rows = found.slice(0, MAX_SHOWN).map(makeRow)
    results.replaceChildren(...rows.map(({ row }) => row))
    results.scrollTop = 0
    if (!searching) count.textContent = `${catalogue.length.toLocaleString()} paints. Type a name or choose a brand.`
    else if (found.length === 0) count.textContent = 'No paints found. Try fewer letters.'
    else if (found.length > MAX_SHOWN) count.textContent = `Showing ${MAX_SHOWN} of ${found.length.toLocaleString()}. Type more to narrow it down.`
    else count.textContent = `${found.length} found.`
  }

  searchBox.addEventListener('input', refresh)
  brandMenu.addEventListener('change', () => {
    fillRanges()
    refresh()
  })
  rangeMenu.addEventListener('change', refresh)
  // Keeps the buttons right when your list changes, without losing your place.
  paints.onListChanged(() => rows.forEach(({ showState }) => showState()))
  fillRanges()
  refresh()
}
