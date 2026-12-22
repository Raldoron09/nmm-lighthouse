// Makes a paper copy of the painting guide: a picture, colours, paints and tips for each step.
const PICTURE_SIZE = 1500 // pixels along the longer side, before cutting off the empty edges
const PAPER = '#dfe2e6' // a pale background saves ink, but white spots still show up on it

export function setupPrintGuide({ guide, takePictures, getModelName, hasPaints }) {
  const button = document.querySelector('#print-guide')
  const message = document.querySelector('#save-message')

  function make(tag, text = '', className = '') {
    const element = document.createElement(tag)
    element.textContent = text // plain text, so a file name can never act as code
    element.className = className
    return element
  }

  // Finds the part of the picture that holds the model.
  function findModel(canvas) {
    const { width, height } = canvas
    const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
    let [left, top, right, bottom] = [width, height, -1, -1]
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const isEmpty = [0, 1, 2].every((n) => Math.abs(pixels[i + n] - pixels[n]) < 4) // same as the corner
        if (isEmpty) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (right < 0) return { x: 0, y: 0, width, height } // the model is out of view
    const edge = 12
    const x = Math.max(left - edge, 0)
    const y = Math.max(top - edge, 0)
    return { x, y, width: Math.min(right + edge, width) - x, height: Math.min(bottom + edge, height) - y }
  }

  function copy(source, box) {
    const canvas = document.createElement('canvas')
    canvas.width = box.width
    canvas.height = box.height
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, -box.x, -box.y)
    return canvas
  }

  function makePicture(canvas, alt) {
    const picture = document.createElement('img')
    picture.src = canvas.toDataURL('image/jpeg', 0.92) // kept in memory, never sent anywhere
    picture.alt = alt
    return picture
  }

  function makeColors(colors) {
    const list = make('ul', '', 'print-colors')
    for (const { color, text } of colors) {
      const item = document.createElement('li')
      const swatch = make('span', '', 'swatch')
      swatch.style.backgroundColor = color
      item.append(swatch, make('span', text))
      list.append(item)
    }
    return list
  }

  function makeSheet() {
    // The finished look comes first, because it decides how much empty space to cut off.
    let box = null
    let finished = null
    const cards = []
    const firstSeen = new Map() // which step first used each colour
    takePictures({ size: PICTURE_SIZE, background: PAPER }, (canvas) => {
      guide.eachStep((step, number, total) => {
        const drawing = canvas()
        if (!step) {
          const whole = copy(drawing, { x: 0, y: 0, width: drawing.width, height: drawing.height })
          box = findModel(whole)
          finished = makePicture(copy(whole, box), 'Finished look')
          return
        }
        const card = make('section', '', 'print-step')
        // Saves space: a colour from an earlier step does not need its recipe again.
        const colors = step.colors.map(({ name, color, text }) => {
          const seen = firstSeen.get(text)
          if (name && seen) return { color, text: `${name}: see step ${seen}` }
          firstSeen.set(text, number)
          return { color, text }
        })
        const words = document.createElement('div')
        const tips = make('ul', '', 'print-tips')
        tips.append(...step.tips.map((tip) => make('li', tip)))
        words.append(makeColors(colors), tips)
        card.append(make('h2', `☐ ${number} of ${total}. ${step.title}`), makePicture(copy(drawing, box), step.title), words)
        cards.push(card)
      })
    })

    const sheet = document.createElement('div')
    sheet.id = 'print-sheet'
    const top = document.createElement('header')
    const words = document.createElement('div')
    words.append(
      make('h1', `Painting guide: ${getModelName()}`),
      make(
        'p',
        hasPaints()
          ? 'Mixes are a starting point. Test them on a palette first, because real paint does not blend exactly like screen colours.'
          : 'Add your paints in the Paints tab to see which paint or mix to use for each colour.',
      ),
      make('p', 'The pink line marks the edge to paint. The picture on the right is the finished look.'),
    )
    top.append(words, finished)
    // A wide model needs its picture above the words. A tall one fits beside them.
    const steps = make('main', '', box.width > box.height * 1.6 ? 'wide' : '')
    steps.append(...cards)
    sheet.append(top, steps)
    return sheet
  }

  function finish() {
    document.querySelector('#print-sheet')?.remove()
    document.body.classList.remove('printing')
    document.title = 'NMM Lighthouse'
    button.disabled = false
  }

  button.addEventListener('click', async () => {
    button.disabled = true
    message.textContent = 'Making your guide…'
    await new Promise((resolve) => setTimeout(resolve, 50)) // let the message appear first
    try {
      const sheet = makeSheet()
      document.body.append(sheet)
      await Promise.all([...sheet.querySelectorAll('img')].map((picture) => picture.decode()))
      document.body.classList.add('printing')
      document.title = `${getModelName()} painting guide` // the browser suggests this as the PDF's name
      message.textContent = ''
      window.print()
    } catch (error) {
      console.error(error)
      finish()
      message.textContent = 'Could not make the printed guide.'
    }
  })
  window.addEventListener('afterprint', finish)
}
