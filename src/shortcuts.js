// Keyboard shortcuts. "?" shows the list.
export function setupShortcuts({ guide, wetPalette, paintingMode, history, isPlacingGlow }) {
  const help = document.querySelector('#shortcuts')
  const click = (id) => document.querySelector(id).click() // does nothing if the button is disabled

  const actions = {
    g: () => (guide.isOpen() ? guide.close() : guide.open()),
    arrowleft: () => guide.isOpen() && guide.move(-1),
    arrowright: () => guide.isOpen() && guide.move(1),
    d: () => guide.isOpen() && click('#guide-done'),
    c: () => guide.compare(true),
    p: () => paintingMode.toggle(),
    w: () => wetPalette.toggle(),
    b: () => click('#grey-view'),
    l: () => click('#lock-light'),
    1: () => click('[data-view=front]'),
    2: () => click('[data-view=back]'),
    3: () => click('[data-view=left]'),
    4: () => click('[data-view=right]'),
    5: () => click('[data-view=top]'),
    '?': () => help.showModal(),
    escape: () => paintingMode.isOn() && !isPlacingGlow() && paintingMode.toggle(),
  }

  // Typing in a box must never set off a shortcut.
  function isTyping({ target }) {
    if (target.matches('textarea, select')) return true
    return target.matches('input') && !['range', 'checkbox', 'radio'].includes(target.type)
  }

  // This runs first ("true" at the end), so it can check whether a glow is still being placed.
  window.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]') || isTyping(event)) return
    const key = event.key.toLowerCase()

    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (key === 'z' && !event.shiftKey) history.undo()
      else if (key === 'y' || (key === 'z' && event.shiftKey)) history.redo()
      else return
      event.preventDefault()
      return
    }
    if (event.altKey || !Object.hasOwn(actions, key)) return
    // Arrow keys already move sliders, round choices and tabs.
    if (key.startsWith('arrow') && event.target.matches('input, [role=tab]')) return
    if (event.repeat && !key.startsWith('arrow')) return // you are holding the key down
    actions[key]()
  }, true)

  window.addEventListener('keyup', (event) => {
    if (event.key.toLowerCase() === 'c') guide.compare(false)
  })
  document.querySelector('#show-shortcuts').addEventListener('click', () => help.showModal())
}
