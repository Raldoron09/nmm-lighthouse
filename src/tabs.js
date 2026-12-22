import { readStored, store } from './storage.js'

const STORAGE_KEY = 'nmm-tab'

// Shows one group of sidebar sections at a time.
export function setupTabs({ onChange }) {
  const tabs = [...document.querySelectorAll('#tabs button')]
  const sections = [...document.querySelectorAll('#panel > fieldset')]
  const panel = document.querySelector('#panel')
  const isSimple = () => document.body.classList.contains('simple')

  function choose(name) {
    for (const tab of tabs) {
      const chosen = tab.dataset.tab === name
      tab.setAttribute('aria-selected', chosen)
      tab.tabIndex = chosen ? 0 : -1
    }
    for (const section of sections) {
      // Simple mode has no tabs: it always shows the same few sections.
      section.hidden = isSimple() ? section.dataset.simple === undefined : section.dataset.tab !== name
    }
    panel.scrollTop = 0
    store(STORAGE_KEY, [name])
    onChange()
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => choose(tab.dataset.tab))
    // Left and right arrows move between tabs.
    tab.addEventListener('keydown', (event) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (!move) return
      event.stopPropagation() // the arrows also move between guide steps
      const next = tabs.at((index + move) % tabs.length)
      choose(next.dataset.tab)
      next.focus()
    })
  })

  const [saved] = readStored(STORAGE_KEY)
  choose(tabs.some(({ dataset }) => dataset.tab === saved) ? saved : tabs[0].dataset.tab)

  return {
    choose,
    refresh: () => choose(tabs.find((tab) => tab.getAttribute('aria-selected') === 'true').dataset.tab),
  }
}
