import { surfaceIds, surfaces } from './palettes.js'

// Colour numbers: 0 deep shadow, 1 shadow, 2 midtone, 3 highlight, 4 white spot.
// "paints": the colours you need for this step.
// "shows": what each of the five zones looks like once the step is done.
// "outline": edges to mark. 0 white/highlight, 1 highlight/midtone,
//            2 midtone/shadow, 3 shadow/deep shadow, 4 deep shadow/bounce light.
// "blend": edges to soften, using the same numbers.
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
    tips: [
      'Mix the two neighbouring colours half and half, then paint a thin line along the edge where they meet.',
      'Thin the paint until it is see-through, then brush over the edge in light layers. Let each layer dry.',
      'End each brush stroke in the zone that matches your paint, because most of the colour settles there.',
    ],
  },
  {
    title: 'Blend the light edges',
    paints: [2, 3, 4],
    shows: [0, 1, 2, 3, 4],
    blend: [0, 1, 2, 3, 4],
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
const finishedMetal = { paints: [], edges: true }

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

export function setupPaintGuide(zoneControls, glow, edges, parts, paints) {
  const guide = document.querySelector('#guide')
  const openButton = document.querySelector('#open-guide')
  const backButton = document.querySelector('#guide-back')
  const nextButton = document.querySelector('#guide-next')
  const outlineBox = document.querySelector('#guide-outline')
  let current = 0

  let steps = metalSteps

  function showStep() {
    const metals = parts.usedMetals()
    // Paint one kind of surface at a time.
    const inUse = zoneControls.getMaterials(metals).map(({ surface }) => surface)
    const order = surfaceIds.filter((id) => inUse.includes(id))
    const paintSteps = order.flatMap((id) =>
      surfaceSteps[id].map((step) => ({
        ...step,
        surface: id,
        title: order.length > 1 ? `${surfaces[id].label}. ${step.title}` : step.title,
      })),
    )
    steps = [...paintSteps, ...(edges.isOn() ? [edgeStep] : []), ...(glow.isOn() ? glowSteps : [])]
    current = Math.min(current, steps.length - 1)
    const step = steps[current]
    document.querySelector('#guide-title').textContent =
      `Step ${current + 1} of ${steps.length}: ${step.title}`

    document.querySelector('#guide-paints').replaceChildren(
      ...[
        ...step.paints.flatMap((number) => zoneControls.getPaints(number, metals, step.surface)),
        ...(step.glowPaints ?? []).flatMap(glow.getPaints),
      ].map(({ name, color }) => {
        const item = document.createElement('li')
        const swatch = document.createElement('span')
        swatch.className = 'swatch'
        swatch.style.backgroundColor = color
        const own = paints.findClosest(color) // from the list of paints you own
        item.append(swatch, `${name} ${color}${own ? ` → ${own.name} (${own.quality})` : ''}`)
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
    outlineBox.disabled = !step.outline
    // Surfaces before this one are finished. Surfaces after it have only their base coat.
    const now = step.surface ? surfaceIds.indexOf(step.surface) : surfaceIds.length
    zoneControls.showStage(
      Object.fromEntries(
        surfaceIds.map((id, index) => {
          if (index < now) return [id, finished]
          if (index > now) return [id, { shows: surfaceSteps[id][0].shows }]
          return [id, { ...step, outline: outlineBox.checked ? step.outline : [] }]
        }),
      ),
    )
    edges.showStage(Boolean(step.edges))
    glow.showStage(step.glow ?? { layers: 0, blended: false }) // paint the metal before the glow
  }

  function close() {
    guide.hidden = true
    document.body.classList.remove('guide-open')
    openButton.disabled = false
    zoneControls.showStage(null) // back to the normal five flat zones
    edges.showStage(true)
    glow.showStage(null)
    openButton.focus()
  }

  openButton.addEventListener('click', () => {
    current = 0
    guide.hidden = false
    document.body.classList.add('guide-open')
    openButton.disabled = true
    showStep()
    nextButton.focus()
  })
  backButton.addEventListener('click', () => {
    current -= 1
    showStep()
  })
  nextButton.addEventListener('click', () => {
    if (current === steps.length - 1) {
      close()
      return
    }
    current += 1
    showStep()
  })
  document.querySelector('#guide-close').addEventListener('click', close)
  outlineBox.addEventListener('change', showStep)
  // Show the new paint colours if you change the edges or glow during the guide.
  for (const menu of ['#edge-menu', '#glow-menu']) {
    document.querySelector(menu).addEventListener('change', () => {
      if (!guide.hidden) showStep()
    })
  }

  return {
    // Keeps the paint list right when you change the metals during the guide.
    refresh: () => {
      if (!guide.hidden) showStep()
    },
  }
}
