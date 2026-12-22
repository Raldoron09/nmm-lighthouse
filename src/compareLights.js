const LONG_SIDE = 900 // pixels
const BACKGROUND = '#24272c'

// Shows the same view under four lights, so you can pick one before you start painting.
export function setupCompareLights({ takePictures, pointLight, getLight, setLight, isLocked }) {
  const dialog = document.querySelector('#lights')
  const grid = document.querySelector('#lights-grid')
  const greyBox = document.querySelector('#lights-grey')
  const openButton = document.querySelector('#compare-lights')
  const message = document.querySelector('#light-message')
  let tiles = []
  let waiting = false

  function makeSlider(text, min, max, value, onInput) {
    const label = document.createElement('label')
    const slider = document.createElement('input')
    const output = document.createElement('output')
    Object.assign(slider, { type: 'range', min, max, value })
    output.value = `${value}°`
    slider.addEventListener('input', () => {
      output.value = `${slider.value}°`
      onInput(slider.valueAsNumber)
    })
    label.append(text, slider, output)
    return label
  }

  function makeTile(name, light) {
    const tile = { light }
    const section = document.createElement('section')
    const heading = document.createElement('h3')
    const use = document.createElement('button')
    tile.canvas = document.createElement('canvas')
    tile.canvas.setAttribute('role', 'img')
    tile.canvas.setAttribute('aria-label', `Your model with the light: ${name}`)
    heading.textContent = name
    use.type = 'button'
    use.textContent = 'Use this light'
    use.addEventListener('click', () => {
      setLight(tile.light)
      dialog.close()
    })
    section.append(
      heading,
      tile.canvas,
      makeSlider('Left / right', -180, 180, light.side, (side) => change(tile, { side })),
      makeSlider('Height', -90, 90, light.height, (height) => change(tile, { height })),
      use,
    )
    grid.append(section)
    return tile
  }

  function draw(list) {
    const before = getLight()
    takePictures({ size: LONG_SIDE, background: BACKGROUND, grey: greyBox.checked }, (picture) => {
      for (const { light, canvas } of list) {
        pointLight(light)
        const from = picture()
        canvas.width = from.width
        canvas.height = from.height
        canvas.getContext('2d').drawImage(from, 0, 0)
      }
      pointLight(before)
    })
  }

  // Draws at most once per screen refresh while you move a slider.
  function change(tile, values) {
    tile.light = { ...tile.light, ...values }
    tile.old = true
    if (waiting) return
    waiting = true
    requestAnimationFrame(() => {
      waiting = false
      const list = tiles.filter(({ old }) => old)
      for (const item of list) item.old = false
      draw(list)
    })
  }

  openButton.addEventListener('click', () => {
    message.textContent = isLocked() ? 'Unlock the light first. Then you can compare other lights.' : ''
    if (isLocked()) return
    const now = getLight()
    const other = now.side < 0 ? 1 : -1 // so that the ideas differ from the light you have
    grid.replaceChildren()
    tiles = [
      makeTile('Your light now', now),
      makeTile('Other side', { side: 40 * other, height: 40 }),
      makeTile('From above', { side: 10 * other, height: 72 }),
      makeTile('Low and from the side', { side: 70 * other, height: 10 }),
    ]
    dialog.showModal()
    draw(tiles)
  })
  greyBox.addEventListener('change', () => draw(tiles))
}
