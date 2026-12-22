import { readStlFiles } from './stlFile.js'

// Connects drag and drop, the file button and the message line.
export function setupModelDrop({ stage, showModel, showExamples, getSelectedPiece }) {
  const picker = document.querySelector('#model-file')
  const message = document.querySelector('#model-message')
  const backButton = document.querySelector('#show-examples')
  const addPicker = document.querySelector('#kit-files')
  let busy = false
  let shown = [] // the files on screen now

  function say(text, isError = false) {
    message.textContent = text // textContent shows file names as plain text, never as code
    message.classList.toggle('error', isError)
  }

  // "keepWork" is for adding or removing a part: the other parts keep their colours and places.
  async function open(files, keepWork = false) {
    if (busy || files.length === 0) return
    busy = true
    try {
      const loaded = await readStlFiles(files, say)
      showModel(loaded, keepWork)
      shown = files
      backButton.hidden = false
      const what = files.length > 1 ? `${files.length} parts` : files[0].name
      const note = loaded.scattered ? '. They were saved far apart, so they are shown side by side.' : ''
      say(`${what}: ${loaded.triangles.toLocaleString()} triangles${note}`)
    } catch (error) {
      say(error.message, true) // whatever was on screen before stays there
    } finally {
      busy = false
    }
  }

  // Listen on the whole window, so a missed drop never makes the browser open the file.
  window.addEventListener('dragover', (event) => {
    event.preventDefault()
    stage.classList.add('drop-target')
  })
  window.addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) stage.classList.remove('drop-target')
  })
  window.addEventListener('drop', (event) => {
    event.preventDefault()
    stage.classList.remove('drop-target')
    open([...event.dataTransfer.files])
  })

  document.querySelector('#choose-model').addEventListener('click', () => picker.click())
  picker.addEventListener('change', () => {
    open([...picker.files])
    picker.value = '' // lets you choose the same file again
  })
  document.querySelector('#kit-add').addEventListener('click', () => addPicker.click())
  addPicker.addEventListener('change', () => {
    open([...shown, ...addPicker.files], true)
    addPicker.value = ''
  })
  document.querySelector('#kit-remove').addEventListener('click', () => {
    const { file } = getSelectedPiece().userData
    open(shown.filter((other) => other !== file), true)
  })
  backButton.addEventListener('click', () => {
    showExamples()
    shown = []
    backButton.hidden = true
    say('')
  })
  return { open }
}
