import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-tour'

const stops = [
  {
    title: 'Welcome to NMM Lighthouse',
    text: 'This app shows where to paint light and shadow so that flat paint looks like shiny metal. Want a model to practise on?',
    model: true,
  },
  {
    at: '#stage',
    title: 'Your model',
    text: 'Drag to look around it and scroll to zoom. To use your own model, drop an STL file here. It never leaves your computer.',
  },
  {
    at: '#light-menu',
    tab: 'light',
    title: 'Move the light',
    text: 'Slide these to choose where the light comes from. The bright and dark zones move with it.',
  },
  {
    at: '#palette-menu',
    tab: 'colours',
    title: 'Pick a palette',
    text: 'Steel, gold and more. Each has five colours, from deep shadow to white spot.',
  },
  {
    at: '#open-guide',
    title: 'Paint step by step',
    text: 'The painting guide shows one zone at a time, with a pink line around the area to paint.',
  },
  {
    at: '#simple-mode',
    title: 'As simple as you like',
    text: 'There are many more tools, such as a paint rack, glow and weathering. Simple mode hides them until you want them.',
    simple: true,
  },
]

// A short tour for new visitors. It never blocks the app, so you can try things while it is open.
export function setupTour({ chooseTab, simpleMode, loadPractice }) {
  const card = document.querySelector('#tour')
  const ring = document.querySelector('#tour-ring')
  const get = (part) => card.querySelector(`#tour-${part}`)
  let current = -1 // -1 while the tour is closed

  // Puts the ring around the thing we talk about, and the card beside it.
  function place() {
    if (current < 0) return
    const target = stops[current].at && document.querySelector(stops[current].at)
    const box = target?.getBoundingClientRect()
    ring.hidden = !box?.width
    const { offsetWidth: width, offsetHeight: height } = card
    let left = (window.innerWidth - width) / 2
    let top = (window.innerHeight - height) / 2
    if (box?.width) {
      Object.assign(ring.style, { left: `${box.left - 4}px`, top: `${box.top - 4}px`, width: `${box.width + 8}px`, height: `${box.height + 8}px` })
      const isBig = box.width > window.innerWidth / 2
      if (isBig) {
        left = box.right - width - 24
        top = box.bottom - height - 60
      } else if (box.right + width + 24 < window.innerWidth) {
        left = box.right + 16
        top = box.top
      } else {
        left = box.right - width
        top = box.bottom + 16
      }
    }
    card.style.left = `${Math.min(Math.max(left, 8), window.innerWidth - width - 8)}px`
    card.style.top = `${Math.min(Math.max(top, 8), window.innerHeight - height - 8)}px`
  }

  function show(index) {
    current = index
    const stop = stops[index]
    if (stop.tab && !simpleMode.isOn()) chooseTab(stop.tab)
    if (stop.at) document.querySelector(stop.at).scrollIntoView({ block: 'nearest' })
    get('title').textContent = stop.title
    get('text').textContent = stop.text
    get('count').textContent = `${index + 1} of ${stops.length}`
    get('model').hidden = !stop.model
    get('simple').hidden = !stop.simple || simpleMode.isOn()
    get('back').hidden = index === 0
    get('next').textContent = index === stops.length - 1 ? 'Finish' : 'Next'
    card.hidden = false
    place()
    get('next').focus()
  }

  function close() {
    current = -1
    card.hidden = true
    ring.hidden = true
    store(STORAGE_KEY, [true]) // do not show it by itself again
  }

  get('back').addEventListener('click', () => show(current - 1))
  get('next').addEventListener('click', () => (current === stops.length - 1 ? close() : show(current + 1)))
  get('close').addEventListener('click', close)
  get('model').addEventListener('click', () => {
    loadPractice()
    show(1)
  })
  get('simple').addEventListener('click', () => {
    simpleMode.set(true)
    close()
  })
  document.querySelector('#start-tour').addEventListener('click', () => {
    document.querySelector('#shortcuts').close()
    show(0)
  })
  window.addEventListener('resize', place)
  document.querySelector('#panel').addEventListener('scroll', place)

  return { startIfNew: () => readStored(STORAGE_KEY)[0] !== true && show(0) }
}
