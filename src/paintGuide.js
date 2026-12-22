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

// Extra steps when the glow is switched on. Glow colours: 0 faint, 1 middle, 2 bright, 3 hot centre.
// "layers" is how many glow zones to show.
const finishedMetal = { paints: [], shows: [0, 1, 2, 3, 4], blend: [0, 1, 2, 3, 4], edges: true }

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

export function setupPaintGuide(zoneControls, glow, edges, parts) {
  const guide = document.querySelector('#guide')
  const openButton = document.querySelector('#open-guide')
  const backButton = document.querySelector('#guide-back')
  const nextButton = document.querySelector('#guide-next')
  const outlineBox = document.querySelector('#guide-outline')
  let current = 0

  let steps = metalSteps

  function showStep() {
    const metals = parts.usedMetals()
    steps = [...metalSteps, ...(edges.isOn() ? [edgeStep] : []), ...(glow.isOn() ? glowSteps : [])]
    current = Math.min(current, steps.length - 1)
    const step = steps[current]
    document.querySelector('#guide-title').textContent =
      `Step ${current + 1} of ${steps.length}: ${step.title}`

    document.querySelector('#guide-paints').replaceChildren(
      ...[
        ...step.paints.flatMap((number) => zoneControls.getPaints(number, metals)),
        ...(step.glowPaints ?? []).map(glow.getPaint),
      ].map(({ name, color }) => {
        const item = document.createElement('li')
        const swatch = document.createElement('span')
        swatch.className = 'swatch'
        swatch.style.backgroundColor = color
        item.append(swatch, `${name} ${color}`)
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
    zoneControls.showStage({ ...step, outline: outlineBox.checked ? step.outline : [] })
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
  // Show the new paint colours if you change palette or glow during the guide.
  for (const menu of ['#palette-menu', '#edge-menu', '#glow-menu']) {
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
