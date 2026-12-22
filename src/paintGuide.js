import { findHalfway } from './recipes.js'
import { getRecessColor } from './recess.js'
import { surfaceIds, surfaces } from './palettes.js'
import { setupTracker } from './tracker.js'

// Colour numbers: 0 deep shadow, 1 shadow, 2 midtone, 3 highlight, 4 white spot.
// "paints": the colours you need for this step.
// "shows": what each of the five zones looks like once the step is done.
// "outline": edges to mark. 0 white/highlight, 1 highlight/midtone,
//            2 midtone/shadow, 3 shadow/deep shadow, 4 deep shadow/bounce light.
// "blend": edges to soften, using the same numbers.
// "mixes": pairs of colours to mix for the blends.
const metalSteps = [
  {
    title: 'Base coat: midtone',
    paints: [2],
    shows: [2, 2, 2, 2, 2],
    tips: [
      'Paint the whole metal area with the midtone.',
      'Use two thin coats and let each one dry. A smooth base makes every later step easier.',
    ],
  },
  {
    title: 'Place the shadow',
    paints: [1],
    shows: [1, 1, 2, 2, 2],
    outline: [2],
    tips: [
      'Paint everything on the dark side of the outline. Deep shadow goes on top of this next.',
      'Copy the shape of the edge, not just its position. Do not blend yet.',
    ],
  },
  {
    title: 'Place the deep shadow',
    paints: [0],
    shows: [0, 1, 2, 2, 2],
    outline: [3, 4],
    tips: [
      'Paint the darkest area inside the outline.',
      'If there is a shadow stripe on the far edge, leave it showing. That is the bounce light.',
    ],
  },
  {
    title: 'Place the highlight',
    paints: [3],
    shows: [0, 1, 2, 3, 3],
    outline: [1],
    tips: [
      'Paint the bright area inside the outline, including where the white spot will go.',
      'Light paint often covers poorly, so build it up in two or three thin coats.',
    ],
  },
  {
    title: 'Place the white spot',
    paints: [4],
    shows: [0, 1, 2, 3, 4],
    outline: [0],
    tips: [
      'Add the brightest colour inside the outline. Keep it small and crisp.',
      'Stop and compare your model with the screen. Fix any zone now, before you blend.',
    ],
  },
  {
    title: 'Blend the dark edges',
    paints: [2, 1, 0],
    shows: [0, 1, 2, 3, 4],
    blend: [2, 3, 4],
    mixes: [[0, 1], [1, 2]],
    tips: [
      'Mix the two neighbouring colours, then paint a thin line along the edge where they meet.',
      'Thin the paint until it is see-through, then brush over the edge in light layers. Let each layer dry.',
      'End each brush stroke in the zone that matches your paint, because most of the colour settles there.',
    ],
  },
  {
    title: 'Blend the light edges',
    paints: [2, 3, 4],
    shows: [0, 1, 2, 3, 4],
    blend: [0, 1, 2, 3, 4],
    mixes: [[2, 3], [3, 4]],
    tips: [
      'Blend midtone into highlight, then highlight into the white spot, in the same way.',
      'Keep these blends short. Strong contrast is what makes paint look like metal.',
      'Finish with a fresh dot of the brightest colour in the middle of the white spot.',
    ],
  },
]

// Leather and cloth are not mirrors, so their light areas are wider and softer.
const leatherSteps = [
  {
    title: 'Base coat: midtone',
    paints: [2],
    shows: [2, 2, 2, 2, 2],
    tips: ['Paint all the leather with the midtone in two thin coats.', 'Matt paint works best, because leather shines much less than metal.'],
  },
  {
    title: 'Place the shadows',
    paints: [1, 0],
    shows: [0, 1, 2, 2, 2],
    outline: [2, 3],
    tips: ['Paint the shadow first, then the deep shadow where the surface turns furthest from the light.', 'Add thin dark lines beside straps, buckles and stitches.'],
  },
  {
    title: 'Place the highlight',
    paints: [3],
    shows: [0, 1, 2, 3, 3],
    outline: [1],
    tips: ['Paint the highlight inside the outline. Keep it wide and soft, not sharp like metal.'],
  },
  {
    title: 'Blend, then add the sheen and wear',
    paints: [2, 3, 4],
    shows: [0, 1, 2, 3, 4],
    blend: [0, 1, 2, 3],
    mixes: [[0, 1], [1, 2], [2, 3], [3, 4]],
    tips: ['Soften each edge with thin layers of the two colours beside it.', 'Add a little of the sheen colour in the lightest area. Do not go up to pure white.', 'For worn leather, dab small scratches of highlight colour along the edges and folds.'],
  },
]

const clothSteps = [
  {
    title: 'Base coat: midtone',
    paints: [2],
    shows: [2, 2, 2, 2, 2],
    tips: ['Paint all the cloth with the midtone in two thin coats.'],
  },
  {
    title: 'Place the shadows',
    paints: [1, 0],
    shows: [0, 1, 2, 2, 2],
    outline: [2, 3],
    tips: ['Paint the shadow on sides that turn away from the light, then the deep shadow inside it.', 'The insides of folds are always darker, even on the light side.'],
  },
  {
    title: 'Place the highlight',
    paints: [3],
    shows: [0, 1, 2, 3, 3],
    outline: [1],
    tips: ['Paint the highlight along the tops of folds that face the light.', 'These areas stay in the same place when you look from another side. Only metal and shiny surfaces change.'],
  },
  {
    title: 'Blend softly and finish the folds',
    paints: [2, 3, 4],
    shows: [0, 1, 2, 3, 4],
    blend: [0, 1, 2, 3],
    mixes: [[0, 1], [1, 2], [2, 3], [3, 4]],
    tips: ['Use long, soft blends. Cloth has no sharp reflections.', 'Use the lightest colour only on the highest folds. Do not add white spots.'],
  },
]

// A gem lets light in at the top and glows at the bottom, the other way round from metal.
const gemSteps = [
  {
    title: 'Base coat: deep shadow',
    paints: [0],
    shows: [0, 0, 0, 0, 0],
    tips: ['Fill the whole gem with the darkest colour.', 'A gem is painted the other way round: dark near the light, bright on the far side.'],
  },
  {
    title: 'Build up the glow inside',
    paints: [1, 2],
    shows: [0, 1, 2, 2, 2],
    outline: [2, 3],
    tips: ['Leave the side nearest the light dark. Paint the shadow, then the midtone, towards the opposite side.'],
  },
  {
    title: 'Place the bright crescent',
    paints: [3],
    shows: [0, 1, 2, 3, 3],
    outline: [1],
    tips: ['Paint a thin crescent of highlight along the edge furthest from the light.', 'On a cut gem, give each flat face one colour instead.'],
  },
  {
    title: 'Blend the inside',
    paints: [0, 1, 2, 3],
    shows: [0, 1, 2, 3, 3],
    blend: [1, 2, 3],
    mixes: [[0, 1], [1, 2], [2, 3]],
    tips: ['Smooth the change from dark to bright with thin glazes.'],
  },
  {
    title: 'Add the white dot',
    paints: [4],
    shows: [0, 1, 2, 3, 4],
    blend: [1, 2, 3],
    outline: [4],
    tips: ['Put one small, crisp dot in the dark area, on the side nearest the light.', 'Gloss varnish on the gem only, after the rest of the model is varnished, makes it look wet and clear.'],
  },
]

const surfaceSteps = { metal: metalSteps, leather: leatherSteps, cloth: clothSteps, gem: gemSteps }

// Extra steps when the glow is switched on. Glow colours: 0 faint, 1 middle, 2 bright, 3 hot centre.
// "layers" is how many glow zones to show.
const finished = { shows: [0, 1, 2, 3, 4], blend: [0, 1, 2, 3, 4] }
const finishedMetal = { paints: [], recess: true, edges: true }

// Extra step when recess shading is switched on.
const recessStep = {
  ...finishedMetal,
  edges: false, // the bright edges come after the dark lines
  title: 'Darken the recesses',
  recessPaint: true,
  outline: [], // the lines are marked in pink instead
  tips: [
    'Paint a thin dark line in every gap between plates, along joins, and around rivets.',
    'Thin the paint so it flows, and use the tip of a fine brush. Let the groove guide it.',
    'Turn the model to find the recesses on every side.',
    'If a line gets too wide, tidy its sides with the colour next to it.',
  ],
}

// Extra step when edge highlights are switched on.
const edgeStep = {
  ...finishedMetal,
  title: 'Paint the edge highlights',
  paints: [2, 3, 4],
  tips: [
    'Use the side of the brush, not the tip, and pull it lightly along each sharp edge.',
    'Use the brightest colour only on edges that face the light, and the midtone on edges in shadow.',
    'Keep the lines as thin as you can. If one is too thick, tidy it with the colour next to it.',
  ],
}

const glowSteps = [
  {
    ...finishedMetal,
    title: 'Glaze the faint glow',
    glowPaints: [0],
    glow: { layers: 1, blended: false },
    tips: [
      'Thin the colour until it is see-through and brush it over the whole glow area. The metal should still show.',
      'Only paint surfaces that face the light. Leave the sides that face away.',
    ],
  },
  {
    ...finishedMetal,
    title: 'Build up the glow',
    glowPaints: [1, 2],
    glow: { layers: 3, blended: false },
    tips: [
      'Add the middle glow closer to the light, then the bright glow closer still.',
      'Edges and raised details that face the light catch the most colour.',
      'The glow must never be brighter than its source.',
    ],
  },
  {
    ...finishedMetal,
    title: 'Paint the source and blend the glow',
    glowPaints: [3],
    glow: { layers: 4, blended: true },
    tips: [
      'Paint the source itself with the hot centre colour. It should be the brightest spot on the model.',
      'Soften each glow edge with thin glazes of the darker glow colour next to it.',
      'If the glow looks weak, darken the metal around it instead of adding more white.',
    ],
  },
]

export function setupPaintGuide(zoneControls, glow, edges, recess, parts, paints) {
  const guide = document.querySelector('#guide')
  const openButton = document.querySelector('#open-guide')
  const backButton = document.querySelector('#guide-back')
  const nextButton = document.querySelector('#guide-next')
  const outlineBox = document.querySelector('#guide-outline')
  const doneButton = document.querySelector('#guide-done')
  const done = new Set() // the keys of the steps you have ticked
  const compareButton = document.querySelector('#guide-compare')
  let comparing = false
  const listeners = []
  let steps = []
  let currentKey = '' // the step on screen. A key stays right when steps are added or removed

  const getCurrent = () => Math.max(steps.findIndex(({ key }) => key === currentKey), 0)
  const firstUnfinished = () => steps.find(({ key }) => !done.has(key)) ?? steps[0]

  const tracker = setupTracker({
    onChoose: (key) => {
      currentKey = key
      if (guide.hidden) open()
      else update()
    },
    onClear: () => {
      done.clear()
      update()
    },
  })

  // Works out which steps this model needs.
  function listSteps() {
    const metals = parts.usedMetals()
    // Paint one kind of surface at a time.
    const inUse = zoneControls.getMaterials(metals).map(({ surface }) => surface)
    const order = surfaceIds.filter((id) => inUse.includes(id))
    const paintSteps = order.flatMap((id) =>
      surfaceSteps[id].map((step) => ({
        ...step,
        surface: id,
        group: surfaces[id].label,
        key: `${id}: ${step.title}`,
        title: order.length > 1 ? `${surfaces[id].label}. ${step.title}` : step.title,
      })),
    )
    const label = (list, group) => list.map((step) => ({ ...step, group, key: `${group}: ${step.title}` }))
    return [
      ...paintSteps,
      ...(recess.isOn() ? label([recessStep], 'Recesses') : []),
      ...(edges.isOn() ? label([edgeStep], 'Edges') : []),
      ...(glow.isOn() ? label(glowSteps, 'Glow') : []),
    ]
  }

  // One dark colour for each material.
  function listRecessPaints() {
    const materials = zoneControls.getMaterials(parts.usedMetals())
    return materials.map(({ name, colors }) => ({
      name: materials.length > 1 ? `${name} recess line` : 'Recess line',
      color: getRecessColor(colors[0]),
    }))
  }

  // The colours for a step: each paint, then the mixes for its blends.
  function listColors(step) {
    const metals = parts.usedMetals()
    const zonePaints = (number) => zoneControls.getPaints(number, metals, step.surface)
    const recessPaints = step.recessPaint ? listRecessPaints() : []
    const wanted = [...recessPaints, ...step.paints.flatMap(zonePaints), ...(step.glowPaints ?? []).flatMap(glow.getPaints)]
    const colors = wanted.map(({ name, color }) => {
      const recipe = paints.getRecipe(color) // from the list of paints you own
      return { name, color, text: `${name} ${color}${recipe ? ` → ${recipe.text} (${recipe.quality})` : ''}` }
    })
    for (const [darker, lighter] of step.mixes ?? []) {
      // Use the colours your own paints really give, if you have any.
      const [from, to] = [darker, lighter].map((number) =>
        zonePaints(number).map(({ name, color }) => ({ name: name.toLowerCase(), color: paints.getRecipe(color)?.color ?? color })),
      )
      from.forEach((first, i) => {
        if (first.color === to[i].color) return // the same paint, so there is nothing to mix
        const { text, color } = findHalfway(first, to[i])
        colors.push({ color, text: `Blend mix: ${text}` })
      })
    }
    return colors
  }

  // Redraws the tracker, and the guide too if it is open.
  function update() {
    steps = listSteps()
    if (!guide.hidden) showStep()
    tracker.show(steps, done, guide.hidden ? null : steps[getCurrent()].key, firstUnfinished())
    for (const listener of listeners) listener()
  }

  function showStep() {
    const current = getCurrent()
    const step = steps[current]
    currentKey = step.key
    document.querySelector('#guide-title').textContent =
      `Step ${current + 1} of ${steps.length}: ${step.title}`

    document.querySelector('#guide-paints').replaceChildren(
      ...listColors(step).map(({ color, text }) => {
        const item = document.createElement('li')
        const swatch = document.createElement('span')
        swatch.className = 'swatch'
        swatch.style.backgroundColor = color
        item.append(swatch, text)
        return item
      }),
    )
    document.querySelector('#guide-tips').replaceChildren(
      ...step.tips.map((tip) => {
        const item = document.createElement('li')
        item.textContent = tip
        return item
      }),
    )

    backButton.disabled = current === 0
    nextButton.textContent = current === steps.length - 1 ? 'Finish' : 'Next'
    doneButton.textContent = done.has(step.key) ? 'Mark as not done' : 'Mark step done'
    outlineBox.disabled = !step.outline
    if (comparing) showFinished()
    else applyStep(step)
  }

  // The look of the model at the end of the guide.
  function showFinished() {
    zoneControls.showStage(Object.fromEntries(surfaceIds.map((id) => [id, finished])))
    recess.showStage(true)
    edges.showStage(true)
    glow.showStage({ layers: 4, blended: true })
  }

  // Shows the finished look while you hold the button.
  function compare(on) {
    if (guide.hidden || on === comparing) return
    comparing = on
    compareButton.classList.toggle('locked', on)
    if (on) showFinished()
    else applyStep(steps[getCurrent()])
  }

  // Shows the model as it should look after this step.
  function applyStep(step, showOutline = outlineBox.checked) {
    // Surfaces before this one are finished. Surfaces after it have only their base coat.
    const now = step.surface ? surfaceIds.indexOf(step.surface) : surfaceIds.length
    zoneControls.showStage(
      Object.fromEntries(
        surfaceIds.map((id, index) => {
          if (index < now) return [id, finished]
          if (index > now) return [id, { shows: surfaceSteps[id][0].shows }]
          return [id, { ...step, outline: showOutline ? step.outline : [] }]
        }),
      ),
    )
    recess.showStage(Boolean(step.recess), Boolean(step.recessPaint && showOutline))
    edges.showStage(Boolean(step.edges))
    glow.showStage(step.glow ?? { layers: 0, blended: false }) // paint the metal before the glow
  }

  // Back to the normal look: five flat zones, or your own blends.
  function showNormal() {
    zoneControls.showStage(null)
    recess.showStage(true)
    edges.showStage(true)
    glow.showStage(null)
  }

  // Goes through the finished look and then every step, for the printed guide.
  function eachStep(visit) {
    try {
      showFinished()
      visit(null)
      steps.forEach((step, index) => {
        applyStep(step, true)
        visit({ title: step.title, tips: step.tips, colors: listColors(step) }, index + 1, steps.length)
      })
    } finally {
      if (guide.hidden) showNormal()
      else applyStep(steps[getCurrent()])
    }
  }

  function close() {
    compare(false)
    guide.hidden = true
    document.body.classList.remove('guide-open')
    openButton.disabled = false
    showNormal()
    update()
    openButton.focus()
  }

  function open() {
    if (!guide.hidden) return
    guide.hidden = false
    document.body.classList.add('guide-open')
    openButton.disabled = true
    update()
    doneButton.focus()
  }

  // Moves forwards or backwards without ticking anything.
  function move(amount) {
    const next = steps[getCurrent() + amount]
    if (!next) return // already at the first or last step
    currentKey = next.key
    update()
  }

  function resume() {
    if (!guide.hidden) return
    currentKey = firstUnfinished().key // carry on where you left off
    open()
  }

  openButton.addEventListener('click', resume)
  compareButton.addEventListener('pointerdown', (event) => {
    compareButton.setPointerCapture(event.pointerId) // notice the release even if the mouse moves away
    compare(true)
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'keyup']) {
    compareButton.addEventListener(name, () => compare(false))
  }
  compareButton.addEventListener('keydown', ({ key }) => {
    if (key === ' ' || key === 'Enter') compare(true)
  })
  window.addEventListener('blur', () => compare(false))
  backButton.addEventListener('click', () => move(-1))
  nextButton.addEventListener('click', () => {
    if (getCurrent() === steps.length - 1) close()
    else move(1)
  })
  doneButton.addEventListener('click', () => {
    if (done.delete(currentKey)) {
      update()
      return
    }
    done.add(currentKey)
    if (getCurrent() < steps.length - 1) move(1)
    else update()
  })
  document.querySelector('#guide-close').addEventListener('click', close)
  outlineBox.addEventListener('change', update)
  // Show the new paint colours if you change the recesses, edges or glow during the guide.
  for (const menu of ['#recess-menu', '#edge-menu', '#glow-menu']) {
    document.querySelector(menu).addEventListener('change', update)
  }

  return {
    open: resume,
    close,
    move,
    compare,
    eachStep,
    isOpen: () => !guide.hidden,
    getStep: () => (guide.hidden ? null : steps[getCurrent()]),
    onUpdate: (listener) => listeners.push(listener),
    // Keeps the steps and paint list right when you change the materials.
    refresh: update,
    // Used when you save or load a project.
    getDone: () => [...done],
    setDone(keys) {
      done.clear()
      for (const key of keys) done.add(key)
    },
  }
}
