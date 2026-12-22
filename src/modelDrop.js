import { readStlFile } from './stlFile.js'

// Connects drag and drop, the file button and the message line.
export function setupModelDrop(stage, showModel, showExamples) {
  const picker = document.querySelector('#model-file')
  const message = document.querySelector('#model-message')
  const backButton = document.querySelector('#show-examples')
  let busy = false

  function say(text, isError = false) {
    message.textContent = text // textContent shows file names as plain text, never as code
    message.classList.toggle('error', isError)
  }

  async function open(files) {
    if (busy || files.length === 0) return
    if (files.length > 1) {
      say('Please drop one file at a time.', true)
      return
    }
    busy = true
    say(`Loading ${files[0].name}…`)
    await new Promise((resolve) => setTimeout(resolve, 50)) // let the message appear first
    try {
      const { geometry, edges, triangles, fingerprint } = await readStlFile(files[0])
      showModel(geometry, edges, { name: files[0].name, fingerprint })
      backButton.hidden = false
      say(`${files[0].name}: ${triangles.toLocaleString()} triangles`)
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
  backButton.addEventListener('click', () => {
    showExamples()
    backButton.hidden = true
    say('')
  })
}
