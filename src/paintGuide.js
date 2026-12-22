// Colour numbers: 0 deep shadow, 1 shadow, 2 midtone, 3 highlight, 4 white spot.
// "paints": the colours you need for this step.
// "shows": what each of the five zones looks like once the step is done.
// "outline": edges to mark. 0 white/highlight, 1 highlight/midtone,
//            2 midtone/shadow, 3 shadow/deep shadow, 4 deep shadow/bounce light.
// "blend": edges to soften, using the same numbers.
const steps = [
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
    title: 'Blend the light edges and finish',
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

export function setupPaintGuide(zoneControls) {
  const guide = document.querySelector('#guide')
  const openButton = document.querySelector('#open-guide')
  const backButton = document.querySelector('#guide-back')
  const nextButton = document.querySelector('#guide-next')
  const outlineBox = document.querySelector('#guide-outline')
  let current = 0

  function showStep() {
    const step = steps[current]
    document.querySelector('#guide-title').textContent =
      `Step ${current + 1} of ${steps.length}: ${step.title}`

    document.querySelector('#guide-paints').replaceChildren(
      ...step.paints.map((number) => {
        const { name, color } = zoneControls.getPaint(number)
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
  }

  function close() {
    guide.hidden = true
    document.body.classList.remove('guide-open')
    openButton.disabled = false
    zoneControls.showStage(null) // back to the normal five flat zones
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
  // Show the new paint colours if you change palette during the guide.
  document.querySelector('#palette-menu').addEventListener('change', () => {
    if (!guide.hidden) showStep()
  })
}
