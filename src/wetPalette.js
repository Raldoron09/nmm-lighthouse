import { getBrightness, toOklab } from './colorMath.js'
import { getRecessColor } from './recess.js'
import { describeRecipe, findHalfway } from './recipes.js'

const MAX_AMOUNT = 12 // drops of one paint
const MAX_PARTS = 4 // paints in one mix

function make(tag, className, text) {
  const item = document.createElement(tag)
  if (className) item.className = className
  if (text) item.textContent = text
  if (tag === 'button') item.type = 'button'
  return item
}

// "3 : 1", most first.
const mostFirst = (parts) => [...parts].sort((a, b) => b.amount - a.amount)
const describeRatio = (parts) => mostFirst(parts).map(({ amount }) => amount).join(' : ')

const letterFor = (index) => (index >= 26 ? letterFor(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26))

// Says in plain words how a mix differs from the colour you want.
function compare(mixed, wanted) {
  const [a, b] = [toOklab(mixed), toOklab(wanted)]
  const strength = (lab) => Math.hypot(lab[1], lab[2])
  const notes = []
  if (a[0] - b[0] > 0.02) notes.push('too light')
  if (b[0] - a[0] > 0.02) notes.push('too dark')
  if (strength(a) - strength(b) > 0.02) notes.push('too strong in colour')
  if (strength(b) - strength(a) > 0.02) notes.push('too grey')
  return notes.length > 0 ? `A little ${notes.join(' and ')}.` : ''
}

// A window over the 3D view that shows your colours and mixes as if they were on a wet palette.
export function setupWetPalette({ getExtras, paints, guide, glow, recess, getMaterials, zoneName, findLabel }) {
  const get = (id) => document.querySelector(`#${id}`)
  const panel = get('wet-palette')
  const openButton = get('open-wet-palette')
  const paper = get('wet-paper')
  const pots = get('wet-pots')
  const bench = get('wet-bench')

  let selected = '' // the key of the puddle you clicked
  let draft = null // the drops you are trying out, or null for the kept mix
  let letters = new Map() // paint name -> its letter
  let puddles = []
  let lastStep = null

  // ---------- Working out what lies on the palette ----------

  // The paints for one colour. Without a paint list, the colour itself is the paint.
  function makePuddle(key, name, title, color, isNow) {
    const recipe = paints.getRecipe(color)
    const parts = recipe?.parts ?? [{ name: findLabel(color) ?? title, color, amount: 1 }]
    return { key, name, title, wanted: color, color: recipe?.color ?? color, quality: recipe?.quality, parts, isNow }
  }

  function listGroups() {
    const step = guide.getStep() // null if the guide is closed
    const groups = getMaterials().map(({ name, surface, colors }) => {
      const inStep = step && !step.glowPaints && (!step.surface || step.surface === surface)
      const zones = colors.map((color, n) => {
        const zone = zoneName(n, surface)
        return makePuddle(`${name}|${n}`, zone, `${name} ${zone.toLowerCase()}`, color, inStep && step.paints.includes(n))
      })
      const items = [zones[0]]
      if (recess.isOn()) {
        items.unshift(makePuddle(`${name}|recess`, 'Recess line', `${name} recess line`, getRecessColor(colors[0]), step?.recessPaint))
      }
      for (let n = 0; n < 4; n++) {
        const [first, second] = [zones[n], zones[n + 1]]
        const crisp = surface === 'gem' && n === 3 // the white dot of a gem is never blended
        if (!crisp && first.color !== second.color) {
          const from = ({ name: zone, color }) => ({ name: zone.toLowerCase(), color })
          const { parts, color } = findHalfway(from(first), from(second))
          items.push({
            key: `${name}|${n}-${n + 1}`,
            name: 'Blend',
            title: `Blend of ${first.name.toLowerCase()} and ${second.name.toLowerCase()}`,
            isBlend: true,
            color,
            parts,
            isNow: inStep && step.mixes?.some(([a]) => a === n),
          })
        }
        items.push(second)
      }
      return { name, items }
    })
    // Sky and earth, and rust.
    for (const { name, kind, colors } of getExtras()) {
      const isNow = (n) => (kind === 'sky' ? step?.skyPaints?.includes(n) : step?.wearPaints?.includes('rust'))
      groups.push({ name, items: colors.map((item, n) => makePuddle(`${name}|${n}`, item.name, `${name} ${item.name.toLowerCase()}`, item.color, isNow(n))) })
    }
    if (glow.isOn()) {
      const items = [0, 1, 2, 3].flatMap((n) =>
        glow.getPaints(n).map(({ name, color }) => makePuddle(`glow|${name}`, name, name, color, step?.glowPaints?.includes(n))),
      )
      groups.push({ name: 'Glow', items })
    }
    return groups
  }

  // ---------- Drawing ----------

  const isLight = (color) => getBrightness(color) > 55

  // One small drop for each part, for example three of paint A and one of paint B.
  function makeDrops(parts, withLetters) {
    const drops = make('span', 'drops')
    for (const { name, color, amount } of mostFirst(parts)) {
      for (let n = 0; n < amount; n++) {
        const drop = make('i', isLight(color) ? 'drop light' : 'drop', withLetters ? letters.get(name) : '')
        drop.style.backgroundColor = color
        drops.append(drop)
      }
    }
    return drops
  }

  function makePuddleButton(puddle) {
    const { key, name, title, color, parts, isBlend, isNow, quality } = puddle
    const button = make('button', isBlend ? 'puddle blend' : 'puddle')
    const paint = make('span', 'wet')
    paint.style.backgroundColor = color
    const ratio = parts.length > 1 ? describeRatio(parts) : 'pure'
    button.append(makeDrops(parts, !isBlend), paint, make('strong', '', ratio), make('small', '', name))
    button.classList.toggle('now', Boolean(isNow))
    button.setAttribute('aria-pressed', key === selected)
    const mixText = parts.map((part) => `${part.amount} ${part.name}`).join(' + ')
    button.title = `${title}: ${mixText}${quality ? ` (${quality})` : ''}`
    button.setAttribute('aria-label', button.title)
    button.addEventListener('click', () => {
      selected = key
      draft = null
      refresh()
      paper.querySelector('[aria-pressed=true]')?.focus()
    })
    return button
  }

  function refresh() {
    if (panel.hidden) return
    const groups = listGroups()
    puddles = groups.flatMap(({ items }) => items)
    if (!puddles.some(({ key }) => key === selected)) {
      selected = (puddles.find(({ isNow }) => isNow) ?? puddles[2]).key
      draft = null
    }

    // The paints you need, each with a letter.
    const used = new Map()
    for (const { parts, isBlend } of puddles) {
      if (!isBlend) for (const { name, color } of parts) if (!used.has(name)) used.set(name, color)
    }
    letters = new Map([...used.keys()].map((name, n) => [name, letterFor(n)]))
    pots.replaceChildren(
      ...[...used].map(([name, color]) => {
        const item = make('li')
        const drop = make('i', isLight(color) ? 'drop light' : 'drop', letters.get(name))
        drop.style.backgroundColor = color
        item.append(drop, name)
        return item
      }),
    )

    const following = puddles.some(({ isNow }) => isNow)
    panel.classList.toggle('following', following)
    get('wet-note').textContent = following
      ? 'The bright puddles are the ones for this guide step.'
      : 'Click a puddle to see how to mix it.'

    const { scrollTop } = paper
    paper.replaceChildren(
      ...groups.map(({ name, items }) => {
        const group = make('div', 'wet-group')
        const row = make('div', 'wet-row')
        row.append(...items.map(makePuddleButton))
        group.append(make('h3', '', name), row)
        return group
      }),
    )
    paper.scrollTop = scrollTop
    showBench()
  }

  // ---------- The mixing bench ----------

  function addSteps(list, { isBlend, parts }) {
    const steps = []
    const sorted = [...parts].sort((a, b) => getBrightness(b.color) - getBrightness(a.color))
    const drops = ({ amount, name }) => `${amount} ${amount === 1 ? 'drop' : 'drops'} of ${name}`
    if (parts.length === 1) steps.push(`Put a few drops of ${parts[0].name} on the damp paper.`)
    else {
      steps.push(`Start with the lightest: ${drops(sorted[0])}.`)
      steps.push(`Mix in ${sorted.slice(1).map(drops).join(', then ')}, a little at a time. Dark paint is strong, so stop when it looks right.`)
    }
    steps.push(
      isBlend
        ? 'Thin it with water until you can see the paper through it. Use it only along the edge between the two zones.'
        : 'Add water until it flows like milk. Two thin coats are better than one thick coat.',
    )
    steps.push('Test it on spare plastic or your thumbnail and let it dry. Many paints dry darker.')
    list.append(...steps.map((step) => make('li', '', step)))
  }

  function makeSample(color, text) {
    const sample = make('div', 'sample')
    const paint = make('span')
    paint.style.backgroundColor = color
    sample.append(paint, make('small', '', text))
    return sample
  }

  function showBench(focusOn) {
    const puddle = puddles.find(({ key }) => key === selected)
    const parts = draft ?? puddle.parts
    const canChange = !puddle.isBlend && paints.hasPaints()
    const result = draft ? describeRecipe(puddle.wanted, draft) : puddle

    const samples = make('div', 'samples')
    if (!puddle.isBlend) samples.append(makeSample(puddle.wanted, 'Wanted'))
    samples.append(makeSample(result.color, puddle.isBlend ? 'Halfway' : 'Your mix'))

    const list = make('ul', 'wet-parts')
    for (const part of parts) {
      const row = make('li')
      const drop = make('i', 'drop')
      drop.style.backgroundColor = part.color
      row.append(drop, make('span', '', part.name))
      if (canChange) {
        for (const [sign, change, word] of [['−', -1, 'less'], ['+', 1, 'more']]) {
          const button = make('button', '', sign)
          button.dataset.focus = `${part.name}${change}`
          button.setAttribute('aria-label', `One drop ${word} of ${part.name}`)
          button.disabled = change > 0 ? part.amount >= MAX_AMOUNT : parts.length === 1 && part.amount === 1
          button.addEventListener('click', () => {
            draft = parts
              .map((other) => (other === part ? { ...part, amount: part.amount + change } : other))
              .filter(({ amount }) => amount > 0)
            showBench(button.dataset.focus)
          })
          row.append(button)
          if (change < 0) row.append(make('output', '', String(part.amount)))
        }
      } else row.append(make('output', '', String(part.amount)))
      list.append(row)
    }

    const items = [make('h3', '', puddle.title), samples, list]
    if (canChange) {
      const inUse = parts.map(({ name }) => name)
      const others = paints.listSolid().filter(({ name }) => !inUse.includes(name))
      if (others.length > 0 && parts.length < MAX_PARTS) {
        const menu = make('select')
        menu.setAttribute('aria-label', 'Add a paint to this mix')
        menu.append(new Option('Add a paint to this mix…', ''))
        others.sort((a, b) => a.name.localeCompare(b.name))
        for (const { name } of others) menu.append(new Option(name, name))
        menu.addEventListener('change', () => {
          const { name, color } = others.find((paint) => paint.name === menu.value)
          draft = [...parts, { name, color, amount: 1 }]
          showBench(`${name}1`)
        })
        items.push(menu)
      }
      items.push(make('p', '', `Match: ${result.quality}. ${compare(result.color, puddle.wanted)}`))
      const buttons = make('div', 'wet-buttons')
      if (draft) {
        const keep = make('button', 'keep', 'Keep this mix')
        keep.addEventListener('click', () => {
          const kept = draft
          draft = null
          paints.keepMix(puddle.wanted, kept) // this also redraws the palette and the guide
        })
        const cancel = make('button', '', 'Cancel')
        cancel.addEventListener('click', () => {
          draft = null
          showBench()
        })
        buttons.append(keep, cancel)
      } else if (paints.isKept(puddle.wanted)) {
        const reset = make('button', '', 'Back to the suggested mix')
        reset.addEventListener('click', () => paints.keepMix(puddle.wanted, null))
        buttons.append(reset)
      }
      items.push(buttons)
    } else if (!puddle.isBlend) {
      items.push(make('p', '', 'Add the paints you own in the Paints tab or the Paint rack to get a mix for this colour.'))
    }
    const steps = make('ol')
    addSteps(steps, { ...puddle, parts })
    items.push(steps)
    bench.replaceChildren(...items)
    if (!focusOn) return
    const button = [...bench.querySelectorAll('button')].find(({ dataset }) => dataset.focus === focusOn)
    button?.focus()
  }

  // ---------- Opening, moving and following the guide ----------

  // Keeps the window on the screen.
  function moveTo(x, y) {
    const { width } = panel.getBoundingClientRect()
    const top = Math.max(0, Math.min(y, window.innerHeight - 200))
    panel.style.left = `${Math.max(0, Math.min(x, window.innerWidth - width))}px`
    panel.style.top = `${top}px`
    panel.style.maxHeight = `${Math.min(640, window.innerHeight - top - 8)}px` // scroll instead of running off the screen
  }

  const header = panel.querySelector('header')
  let drag = null
  header.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button')) return
    const { left, top } = panel.getBoundingClientRect()
    drag = { x: event.clientX - left, y: event.clientY - top }
    header.setPointerCapture(event.pointerId)
  })
  header.addEventListener('pointermove', (event) => drag && moveTo(event.clientX - drag.x, event.clientY - drag.y))
  for (const name of ['pointerup', 'pointercancel']) header.addEventListener(name, () => (drag = null))
  window.addEventListener('resize', () => {
    if (panel.hidden) return
    const { left, top } = panel.getBoundingClientRect()
    moveTo(left, top)
  })

  function toggle() {
    panel.hidden = !panel.hidden
    openButton.classList.toggle('locked', !panel.hidden)
    openButton.setAttribute('aria-expanded', !panel.hidden)
    if (panel.hidden) return
    if (!panel.style.left) {
      const stage = document.querySelector('#stage').getBoundingClientRect()
      moveTo(8, stage.top + 64) // over the sidebar, so most of the model stays in sight
    }
    lastStep = null
    follow()
  }

  // Runs whenever the colours, paints or guide step change.
  function follow() {
    if (panel.hidden) return
    const step = guide.getStep()
    if (step && step.key !== lastStep) {
      selected = '' // pick the first puddle of the new step
      refresh()
      paper.querySelector('.now')?.scrollIntoView({ block: 'nearest' })
    } else refresh()
    lastStep = step?.key ?? null
  }

  function fold() {
    const folded = panel.classList.toggle('folded')
    get('wet-fold').textContent = folded ? 'Show mixing' : 'Hide mixing'
  }

  openButton.addEventListener('click', toggle)
  get('wet-close').addEventListener('click', () => {
    toggle()
    openButton.focus()
  })
  get('wet-fold').addEventListener('click', fold)
  guide.onUpdate(follow)
  return { toggle }
}
