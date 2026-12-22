import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-simple'

// Simple mode shows only your model, the light, the palette and the painting guide.
// Nothing is switched off, only hidden.
export function setupSimpleMode({ onChange }) {
  const button = document.querySelector('#simple-mode')

  function set(on) {
    document.body.classList.toggle('simple', on) // style.css hides the extra buttons
    button.textContent = on ? 'Show all tools' : 'Simple mode'
    button.title = on ? 'Show every tab and tool' : 'Show only the model, light, palette and guide'
    store(STORAGE_KEY, [on])
    onChange()
  }
  const isOn = () => document.body.classList.contains('simple')
  button.addEventListener('click', () => set(!isOn()))
  return { set, isOn, start: () => set(readStored(STORAGE_KEY)[0] === true) }
}
