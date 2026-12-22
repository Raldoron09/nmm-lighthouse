const MAX_STEPS = 100
const MAX_LETTERS = 30_000_000 // very detailed models have big snapshots, so also limit their total size

// Everything except where you are looking from. Turning the view should not count as a change.
export const withoutView = (state) => JSON.stringify({ ...state, view: undefined })

// Undo and redo for everything a project file holds.
// After each action it takes a snapshot and keeps the one from before.
export function setupHistory({ getState, restore, isBusy, onAction }) {
  const undoButton = document.querySelector('#undo')
  const redoButton = document.querySelector('#redo')
  let now = ''
  let undoList = []
  let redoList = []
  let timer = null

  function refresh() {
    undoButton.disabled = undoList.length === 0
    redoButton.disabled = redoList.length === 0
  }

  function check() {
    clearTimeout(timer)
    timer = null
    if (isBusy()) return // halfway through a brush stroke
    const state = getState()
    const text = withoutView(state)
    if (text !== now) {
      undoList.push(now)
      redoList = []
      now = text
      let letters = undoList.reduce((sum, item) => sum + item.length, 0)
      while (undoList.length > MAX_STEPS || (letters > MAX_LETTERS && undoList.length > 1)) {
        letters -= undoList.shift().length
      }
      refresh()
    }
    onAction(state)
  }

  // Wait a moment, so one action that causes several events counts once.
  function checkSoon() {
    clearTimeout(timer)
    timer = setTimeout(check, 40)
  }

  function step(from, to) {
    if (from.length === 0 || isBusy()) return
    to.push(now)
    restore(JSON.parse(from.pop()))
    const state = getState()
    now = withoutView(state)
    refresh()
    onAction(state)
  }
  // Do not miss something you did just now. This comes first, because it can start a new redo list.
  const catchUp = () => timer && check()
  function undo() {
    catchUp()
    step(undoList, redoList)
  }
  function redo() {
    catchUp()
    step(redoList, undoList)
  }

  for (const name of ['pointerup', 'click', 'change', 'keyup']) document.addEventListener(name, checkSoon)
  undoButton.addEventListener('click', undo)
  redoButton.addEventListener('click', redo)

  return {
    undo,
    redo,
    checkSoon,
    // Finish anything still waiting. Used just before the model changes.
    finish: catchUp,
    // Snapshots only fit the model they came from.
    modelChanged() {
      clearTimeout(timer)
      timer = null
      now = withoutView(getState())
      undoList = []
      redoList = []
      refresh()
    },
  }
}
