// Hides the sidebar and makes the guide bigger, so you can read it from your painting desk.
export function setupPaintingMode({ guide }) {
  const button = document.querySelector('#painting-mode')

  function set(on) {
    document.body.classList.toggle('painting-mode', on) // style.css does the rest
    button.textContent = on ? 'Exit painting mode' : 'Painting mode'
    button.classList.toggle('locked', on)
    if (on) guide.open()
  }
  const isOn = () => document.body.classList.contains('painting-mode')
  const toggle = () => set(!isOn())
  button.addEventListener('click', toggle)
  return { isOn, toggle }
}
