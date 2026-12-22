import { findHalfway } from './recipes.js'
import { getRecessColor } from './recess.js'
import { surfaceIds, surfaces } from './palettes.js'
import { SKY_ZONES } from './skyEarth.js'
import { setupTracker } from './tracker.js'
import { RUST_COLORS } from './weathering.js'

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

// Metal that reflects sky and earth. It has seven zones of its own (see SKY_ZONES), so these
// steps use "skyPaints", "shows7", "outline7", "blend7" and "skyMixes" instead.
// Edges: 0 light/dark ground, 1 dark ground/horizon, 2 horizon/pale sky, 3 pale sky/sky, 4 sky/deep sky, 5 white spot.
const skySteps = [
  {
    title: 'Base coat: sky',
    skyPaints: [4],
    shows7: [4, 4, 4, 4, 4, 4, 4],
    tips: ['Paint the whole metal area with the sky colour in two thin coats.', 'Everything that faces upwards will reflect the sky. Everything that faces down will reflect the ground.'],
  },
  {
    title: 'Place the ground',
    skyPaints: [2],
    shows7: [2, 2, 2, 4, 4, 4, 4],
    outline7: [2],
    tips: ['Paint everything below the outline with the light ground colour.', 'Follow the line exactly. It bends with the surface, and that bend is what makes it look like polished metal.'],
  },
  {
    title: 'Paint the horizon',
    skyPaints: [1, 0],
    shows7: [0, 1, 2, 4, 4, 4, 4],
    outline7: [0, 1],
    tips: ['Paint the dark ground first, then the darkest line right under the sky.', 'Keep the top of the line razor sharp. This is the most important edge of the whole effect.'],
  },
  {
    title: 'Shape the sky',
    skyPaints: [5, 3],
    shows7: [0, 1, 2, 3, 4, 5, 5],
    outline7: [3, 4],
    tips: ['Paint the pale sky just above the horizon, where a real sky is lightest.', 'Paint the deep sky at the very top.'],
  },
  {
    title: 'Place the white spot',
    skyPaints: [6],
    shows7: [0, 1, 2, 3, 4, 5, 6],
    outline7: [5],
    tips: ['Add the brightest colour inside the outline, where the metal reflects the light itself.', 'Compare your model with the screen before you blend.'],
  },
  {
    title: 'Blend the sky and the ground',
    skyPaints: [1, 2, 3, 4, 5],
    shows7: [0, 1, 2, 3, 4, 5, 6],
    blend7: true,
    skyMixes: [[1, 2], [3, 4], [4, 5]],
    tips: ['Blend the sky colours into each other, and the ground colours into each other.', 'Never blend across the top of the horizon line. It has to stay sharp.'],
  },
].map((step) => ({ ...step, sky: true, paints: [], shows: [0, 1, 2, 3, 4] }))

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
const finishedMetal = { paints: [], recess: true, edges: true, wear: 3 }

// Extra step when recess shading is switched on.
const recessStep = {
  ...finishedMetal,
  edges: false, // the bright edges come after the dark lines
  wear: 0,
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
  wear: 0,
  title: 'Paint the edge highlights',
  paints: [2, 3, 4],
  tips: [
    'Use the side of the brush, not the tip, and pull it lightly along each sharp edge.',
    'Use the brightest colour only on edges that face the light, and the midtone on edges in shadow.',
    'Keep the lines as thin as you can. If one is too thick, tidy it with the colour next to it.',
  ],
}

// The same, but split into three stages.
const stagedEdgeSteps = [
  {
    ...edgeStep,
    title: 'Edges 1: wide dull line',
    paints: [2, 3],
    edgeStage: 1,
    tips: [
      'Paint a fairly wide line along every sharp edge. Use the side of the brush and pull it along lightly.',
      'Use the highlight colour on edges that face the light, and the midtone on edges in shadow.',
    ],
  },
  {
    ...edgeStep,
    title: 'Edges 2: thin bright line',
    paints: [4],
    edgeStage: 2,
    tips: ['Add a much thinner bright line on top, only on edges that face the light.', 'Leave some of the dull line showing on both sides.'],
  },
  {
    ...edgeStep,
    title: 'Edges 3: dots on the corners',
    paints: [4],
    edgeStage: 3,
    tips: ['Put a tiny dot of the brightest colour where edges meet, because corners catch the most light.', 'Touch the model with just the tip of the brush. If a dot is too big, tidy it with the highlight colour.'],
  },
]

// Extra steps for weathering. "wear" is how many kinds of marks to show, "wearMark" which one is pink.
const wearSteps = [
  {
    kind: 'scratches',
    title: 'Paint the scratches',
    wearPaints: ['dark', 'light'],
    tips: [
      'Paint thin, short dark lines on open areas. Vary their length and direction.',
      'Add a fine light line just below each one. It is the lower lip of the scratch, catching the light.',
      'A few good scratches look better than many. Put most where the armour would really be hit.',
    ],
  },
  {
    kind: 'chips',
    title: 'Paint the chips',
    wearPaints: ['light', 'dark'],
    tips: [
      'Dab small, uneven marks of the light colour along the edges. A torn bit of sponge works well.',
      'Fill the middle of each mark with the dark colour, so a thin light rim is left.',
      'Chips belong on corners, knees, shield rims and blade edges.',
    ],
  },
  {
    kind: 'rust',
    title: 'Add the rust',
    wearPaints: ['rust'],
    tips: [
      'Start with thin dark rust in the recesses and around rivets.',
      'Stipple the middle rust colour inside it, then a few tiny dots of fresh rust.',
      'Pull a little thinned paint downwards, as if rain had washed it off.',
    ],
  },
].map((step, n) => ({ ...finishedMetal, ...step, wear: n + 1, wearMark: n + 1 }))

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

export function setupPaintGuide({ zoneControls, glow, edges, recess, weathering, sky, parts, paints, onFocus }) {
  const guide = document.querySelector('#guide')
  const openButton = document.querySelector('#open-guide')
  const backButton = document.querySelector('#guide-back')
  const nextButton = document.querySelector('#guide-next')
  const outlineBox = document.querySelector('#guide-outline')
  const byPartBox = document.querySelector('#guide-by-part') // one named part at a time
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
    // Paint one kind of surface at a time.
    function listPaintSteps(metals, part) {
      const inUse = zoneControls.getMaterials(metals).map(({ surface }) => surface)
      const order = surfaceIds.filter((id) => inUse.includes(id))
      return order.flatMap((id) =>
        (id === 'metal' && sky.isOn() ? skySteps : surfaceSteps[id]).map((step) => {
          const title = order.length > 1 ? `${surfaces[id].label}. ${step.title}` : step.title
          return {
            ...step,
            surface: id,
            metals,
            focus: part?.id,
            group: part?.name ?? surfaces[id].label,
            key: `${part ? `${part.name}, ` : ''}${id}: ${step.title}`,
            title: part ? `${part.name}. ${title}` : title,
          }
        }),
      )
    }
    const named = byPartBox.checked ? parts.listNamed() : []
    const paintSteps = named.length > 0
      ? named.flatMap((part) => listPaintSteps(part.metals, part))
      : listPaintSteps(parts.usedMetals())
    const label = (list, group) => list.map((step) => ({ ...step, group, key: `${group}: ${step.title}` }))
    return [
      ...paintSteps,
      ...(recess.isOn() ? label([recessStep], 'Recesses') : []),
      ...(edges.isOn() ? label(edges.hasStages() ? stagedEdgeSteps : [edgeStep], 'Edges') : []),
      ...label(wearSteps.filter(({ kind }) => weathering.isOn(kind)), 'Weathering'),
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

  // The seven sky and earth colours, one for each metal in use.
  function getSkyPaints(number, metals) {
    const used = zoneControls.getMaterials(metals).filter(({ surface }) => surface === 'metal')
    return used.map(({ name, colors }) => ({
      name: used.length > 1 ? `${name} ${SKY_ZONES[number].toLowerCase()}` : SKY_ZONES[number],
      color: sky.getColors(colors)[number],
    }))
  }

  function getWearPaints(kind, metals) {
    if (kind === 'rust') return RUST_COLORS
    return zoneControls.getPaints(kind === 'dark' ? 0 : 3, metals, 'metal')
  }

  // The colours for a step: each paint, then the mixes for its blends.
  function listColors(step) {
    const metals = step.metals ?? parts.usedMetals()
    const zonePaints = (number) => (step.sky ? getSkyPaints(number, metals) : zoneControls.getPaints(number, metals, step.surface))
    const recessPaints = step.recessPaint ? listRecessPaints() : []
    const wearPaints = (step.wearPaints ?? []).flatMap((kind) => getWearPaints(kind, metals))
    const wanted = [...recessPaints, ...wearPaints, ...[...step.paints, ...(step.skyPaints ?? [])].flatMap(zonePaints), ...(step.glowPaints ?? []).flatMap(glow.getPaints)]
    const colors = wanted.map(({ name, color }) => {
      const recipe = paints.getRecipe(color) // from the list of paints you own
      return { name, color, text: `${name} ${color}${recipe ? ` → ${recipe.text} (${recipe.quality})` : ''}` }
    })
    for (const [darker, lighter] of step.mixes ?? step.skyMixes ?? []) {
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
    outlineBox.disabled = !step.outline && !step.outline7 && !step.wearMark
    if (comparing) showFinished()
    else applyStep(step)
  }

  // The look of the model at the end of the guide.
  function showFinished() {
    onFocus(-1)
    zoneControls.showStage(Object.fromEntries(surfaceIds.map((id) => [id, finished])))
    recess.showStage(true)
    edges.showStage(true)
    weathering.showStage(3)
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
    onFocus(step.focus ?? -1)
    const now = step.surface ? surfaceIds.indexOf(step.surface) : surfaceIds.length
    zoneControls.showStage(
      Object.fromEntries(
        surfaceIds.map((id, index) => {
          if (index < now) return [id, finished]
          if (index > now) return [id, { shows: surfaceSteps[id][0].shows }]
          return [id, { ...step, outline: showOutline ? step.outline : [], outline7: showOutline ? step.outline7 : [] }]
        }),
      ),
    )
    recess.showStage(Boolean(step.recess), Boolean(step.recessPaint && showOutline))
    edges.showStage(Boolean(step.edges), step.edgeStage)
    weathering.showStage(step.wear ?? 0, showOutline ? step.wearMark : 0)
    glow.showStage(step.glow ?? { layers: 0, blended: false }) // paint the metal before the glow
  }

  // Back to the normal look: five flat zones, or your own blends.
  function showNormal() {
    onFocus(-1)
    zoneControls.showStage(null)
    recess.showStage(true)
    edges.showStage(true)
    weathering.showStage(3)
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
  byPartBox.addEventListener('change', update)
  // Show the new paint colours if you change the recesses, edges or glow during the guide.
  for (const menu of ['#sky-menu', '#recess-menu', '#edge-menu', '#wear-menu', '#glow-menu']) {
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
