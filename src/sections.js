import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-closed-sections'

// Lets you close and open each sidebar section by clicking its title.
export function setupSections() {
  const allButton = document.querySelector('#toggle-sections')
  const sections = [...document.querySelectorAll('#panel > fieldset')]
  const closed = new Set(readStored(STORAGE_KEY)) // the ids of the closed sections

  const buttons = sections.map((section) => {
    const legend = section.querySelector('legend')
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = legend.textContent
    button.addEventListener('click', () => {
      if (!closed.delete(section.id)) closed.add(section.id)
      update()
    })
    legend.replaceChildren(button)
    return button
  })

  const inTab = () => sections.filter(({ hidden }) => !hidden) // tabs.js hides the others
  const allClosed = () => inTab().every(({ id }) => closed.has(id))

  function update() {
    sections.forEach((section, index) => {
      const isClosed = closed.has(section.id)
      section.classList.toggle('closed', isClosed) // style.css hides everything but the title
      buttons[index].setAttribute('aria-expanded', !isClosed)
    })
    allButton.textContent = allClosed() ? 'Open all sections' : 'Close all sections'
    store(STORAGE_KEY, [...closed])
  }

  allButton.addEventListener('click', () => {
    const open = allClosed()
    for (const { id } of inTab()) {
      if (open) closed.delete(id)
      else closed.add(id)
    }
    update()
  })
  return { refresh: update }
}
