import { withoutView } from './history.js'
import { forget, readStored, store } from './storage.js'

const LIST_KEY = 'nmm-autosaves' // which models have an autosave, newest first
const WAIT = 1000 // milliseconds after your last action
const MAX_MODELS = 5
const itemKey = (id) => `nmm-autosave-${id}`

// Keeps your latest work in this browser, separately for each model.
export function setupAutosave({ getState, restore }) {
  const message = document.querySelector('#autosave-message')
  const offer = document.querySelector('#offer')
  const offerText = document.querySelector('#offer-text')
  let start = '' // how things were when the model appeared
  let changed = false
  let waiting = null // an earlier autosave you have not decided about yet
  let timer = null
  let latest = null

  const readList = () => readStored(LIST_KEY).filter((item) => typeof item?.id === 'string')

  function save() {
    clearTimeout(timer)
    timer = null
    if (!latest || waiting) return
    const state = latest
    latest = null
    if (!changed && withoutView(state) === start) return // nothing worth keeping yet
    changed = true

    const id = state.model.fingerprint
    const list = [{ id, name: state.model.name }, ...readList().filter((item) => item.id !== id)]
    while (list.length > MAX_MODELS) forget(itemKey(list.pop().id))
    let saved = store(itemKey(id), [{ time: Date.now(), state }])
    // The browser gives each app limited space. Make room by dropping the oldest models.
    while (!saved && list.length > 1) {
      forget(itemKey(list.pop().id))
      saved = store(itemKey(id), [{ time: Date.now(), state }])
    }
    saved &&= store(LIST_KEY, list)
    message.textContent = saved
      ? `Autosaved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
      : 'Autosave could not save this. Please use Save project.'
  }

  function closeOffer() {
    waiting = null
    offer.hidden = true
  }

  document.querySelector('#offer-yes').addEventListener('click', () => {
    const { state } = waiting
    closeOffer()
    try {
      restore(state)
      changed = true
      message.textContent = 'Your last work is back.'
    } catch (error) {
      message.textContent = error.message
    }
  })
  document.querySelector('#offer-no').addEventListener('click', closeOffer)
  // Save at once if you close or leave the page.
  document.addEventListener('visibilitychange', () => document.hidden && save())
  window.addEventListener('pagehide', save)

  const last = readList()[0]
  if (last && last.id !== 'examples') {
    message.textContent = `Last time you worked on ${last.name}. Load it to carry on.`
  }

  return {
    // Called after each action, with a fresh snapshot.
    note(state) {
      latest = state
      clearTimeout(timer)
      timer = setTimeout(save, WAIT)
    },
    finish: save,
    modelChanged() {
      const state = getState()
      start = withoutView(state)
      changed = false
      latest = null
      closeOffer()
      const [found] = readStored(itemKey(state.model.fingerprint))
      if (!found?.state || withoutView(found.state) === start) return
      waiting = found
      const time = new Date(found.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
      offerText.textContent = `You have unfinished work on ${state.model.name} from ${time}. Autosave is paused until you choose.`
      offer.hidden = false
    },
  }
}
