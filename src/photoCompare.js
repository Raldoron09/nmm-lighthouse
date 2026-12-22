const MAX_MEGABYTES = 40
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const LONG_SIDE = 1600 // pixels

// Puts a photo of your painted model beside the app's picture, or on top of it.
// The photo stays in this browser tab. It is not saved or sent anywhere.
export function setupPhotoCompare({ takePictures }) {
  const get = (id) => document.querySelector(`#${id}`)
  const dialog = get('photo')
  const area = get('photo-area')
  const [appCanvas, photo] = [get('photo-app'), get('photo-picture')]
  const [zoom, turn, clear] = [get('photo-zoom'), get('photo-turn'), get('photo-clear')]
  const message = get('photo-message')
  let address = '' // where the browser keeps the photo in memory
  let place = { x: 0, y: 0 }
  let drag = null

  function refresh() {
    const onTop = get('photo-top').checked
    area.classList.toggle('on-top', onTop)
    area.classList.toggle('grey', get('photo-grey').checked)
    get('photo-clear-row').hidden = !onTop
    photo.hidden = !address
    get('photo-empty').hidden = Boolean(address)
    photo.style.opacity = onTop ? 1 - clear.valueAsNumber / 100 : 1
    photo.style.transform = `translate(${place.x}px, ${place.y}px) rotate(${turn.value}deg) scale(${zoom.value / 100})`
  }

  function reset() {
    place = { x: 0, y: 0 }
    zoom.value = 100
    turn.value = 0
    refresh()
  }

  async function open(file) {
    message.textContent = ''
    if (!TYPES.includes(file.type)) {
      message.textContent = 'Please choose a JPG, PNG or WebP picture.'
      return
    }
    if (file.size > MAX_MEGABYTES * 1024 * 1024) {
      message.textContent = `This picture is too big. The limit is ${MAX_MEGABYTES} MB.`
      return
    }
    const newAddress = URL.createObjectURL(file)
    const test = new Image()
    test.src = newAddress
    try {
      await test.decode()
    } catch {
      URL.revokeObjectURL(newAddress)
      message.textContent = 'This picture could not be opened. It may be damaged.'
      return
    }
    if (address) URL.revokeObjectURL(address) // free the old one
    address = newAddress
    photo.src = address
    reset()
  }

  get('open-photo').addEventListener('click', () => {
    takePictures({ size: LONG_SIDE, background: '#24272c' }, (picture) => {
      const from = picture()
      appCanvas.width = from.width
      appCanvas.height = from.height
      appCanvas.getContext('2d').drawImage(from, 0, 0)
    })
    dialog.showModal()
    refresh()
  })
  get('photo-choose').addEventListener('click', () => get('photo-file').click())
  get('photo-file').addEventListener('change', ({ target }) => {
    if (target.files[0]) open(target.files[0])
    target.value = '' // lets you choose the same photo again
  })
  get('photo-reset').addEventListener('click', reset)
  for (const id of ['photo-side', 'photo-top', 'photo-grey']) get(id).addEventListener('change', refresh)
  for (const slider of [zoom, turn, clear]) slider.addEventListener('input', refresh)

  photo.addEventListener('pointerdown', (event) => {
    event.preventDefault() // or the browser starts dragging the picture as a file
    photo.setPointerCapture(event.pointerId)
    drag = { x: event.clientX - place.x, y: event.clientY - place.y }
  })
  photo.addEventListener('pointermove', (event) => {
    if (!drag) return
    place = { x: event.clientX - drag.x, y: event.clientY - drag.y }
    refresh()
  })
  for (const name of ['pointerup', 'pointercancel']) photo.addEventListener(name, () => (drag = null))
  refresh()
}
