// The row of numbered steps above the 3D view. It shows how far you have got.
export function setupTracker({ onChoose, onClear }) {
  const title = document.querySelector('#tracker-title')
  const count = document.querySelector('#tracker-count')
  const clearButton = document.querySelector('#tracker-reset')
  const list = document.querySelector('#tracker-steps')
  let lastState = ''

  clearButton.addEventListener('click', () => {
    if (window.confirm('Clear all your ticks and start the steps again?')) onClear()
  })

  // One round button for each step.
  function makeButton(step, number, isDone, isCurrent) {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = isDone ? '✓' : number
    button.title = `Step ${number}: ${step.title}` // appears when you point at it
    button.setAttribute('aria-label', `${button.title}${isDone ? ', done' : ''}`)
    button.classList.toggle('done', isDone)
    if (isCurrent) button.setAttribute('aria-current', 'step')
    button.addEventListener('click', () => onChoose(step.key))
    item.append(button)
    return item
  }

  return {
    // "current" is the step the guide is showing, or null while the guide is closed.
    show(steps, done, current, next) {
      // This runs often, for example while you brush, so only redraw after a change.
      const state = JSON.stringify([steps.map(({ key, title }) => [key, title, done.has(key)]), current])
      if (state === lastState) return
      lastState = state

      const finished = steps.filter(({ key }) => done.has(key)).length
      const shown = steps.find(({ key }) => key === current)
      if (shown) title.textContent = `Now: ${shown.title}`
      else if (finished === steps.length) title.textContent = 'All steps done!'
      else title.textContent = `Next: ${next.title}`
      count.textContent = `${finished} of ${steps.length} done`
      clearButton.hidden = finished === 0

      const groups = new Map() // Metal, Leather, Edges and so on
      steps.forEach((step, index) => {
        if (!groups.has(step.group)) {
          const group = document.createElement('div')
          const name = document.createElement('span')
          name.textContent = step.group
          group.append(name, document.createElement('ol'))
          groups.set(step.group, group)
        }
        const isCurrent = step.key === current
        groups.get(step.group).lastChild.append(makeButton(step, index + 1, done.has(step.key), isCurrent))
      })
      const hadFocus = list.contains(document.activeElement)
      list.replaceChildren(...groups.values())
      if (hadFocus) list.querySelector('[aria-current]')?.focus() // keep your place on the keyboard
    },
  }
}
