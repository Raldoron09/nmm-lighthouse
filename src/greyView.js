import { getBrightness } from './colorMath.js'

// These limits are rules of thumb, not exact science.
const STRONG = 75 // brightness between the darkest and lightest zone
const MEDIUM = 55
const TOO_CLOSE = 8 // neighbouring zones nearer than this blur together

// Shows the model in black and white, with a check of the contrast.
export function setupGreyView({ material, getMaterials, zoneName, render }) {
  const button = document.querySelector('#grey-view')
  const report = document.querySelector('#contrast')
  const { greyView } = material.uniforms

  function describe({ name, surface, colors }) {
    const levels = colors.map(getBrightness)
    const range = Math.round(levels[4] - levels[0])
    let text = `${name}: contrast ${range} out of 100`
    // Only metal needs extreme contrast. Cloth and leather should look softer.
    if (surface === 'metal') {
      text += range >= STRONG ? ', strong.' : range >= MEDIUM ? ', medium. Try a darker shadow or a lighter white spot.' : ', too low for metal. Make the darks darker and the lights lighter.'
    } else text += '.'
    for (let n = 0; n < 4; n++) {
      if (levels[n + 1] - levels[n] < TOO_CLOSE) {
        text += ` ${zoneName(n, surface)} and ${zoneName(n + 1, surface).toLowerCase()} are too close in brightness.`
      }
    }
    return text
  }

  function refresh() {
    report.hidden = !greyView.value
    if (!greyView.value) return
    report.replaceChildren(
      ...getMaterials().map((palette) => {
        const line = document.createElement('p')
        line.textContent = describe(palette)
        return line
      }),
    )
  }

  button.addEventListener('click', () => {
    greyView.value = !greyView.value
    button.textContent = greyView.value ? 'Back to colour' : 'Black and white'
    button.classList.toggle('locked', greyView.value)
    refresh()
    render()
  })
  return { refresh }
}
