// Simple drawings of paint bottles. The shapes are our own and only hint at each brand.
// The brand is written as plain text, so no logos are copied.
const SVG = 'http://www.w3.org/2000/svg'

// "var(--paint)" is the paint colour. Each bottle sets its own.
const shapes = {
  // A low pot with a black flip lid.
  pot: `
    <path d="M9 42h42l-4 36q-.5 4-5 4H18q-4.5 0-5-4z" fill="var(--paint)"/>
    <path d="M14 46h5l3 32h-5z" fill="#fff" opacity=".25"/>
    <path d="M8 30q0-4 4-4h36q4 0 4 4v11q0 3-3 3H11q-3 0-3-3z" fill="#1b1c1f" stroke="#6b717b"/>
    <path d="M22 26q0-5 8-5t8 5z" fill="#1b1c1f" stroke="#6b717b"/>
    <path d="M12 31h36" stroke="#5b616b" stroke-width="1.5"/>`,
  // A dropper bottle with a slim white cap.
  dropper: `
    <path d="M25 6q5-4 10 0l3 22H22z" fill="#f1f2f4"/>
    <path d="M27 8l-2 19M33 8l2 19" stroke="#b9bec6"/>
    <path d="M18 34q0-6 6-6h12q6 0 6 6l4 6v38q0 4-4 4H18q-4 0-4-4V40z" fill="var(--paint)"/>
    <path d="M18 41h4v38h-4z" fill="#fff" opacity=".25"/>
    <path d="M14 53h32v15H14z" fill="#f1f2f4"/>`,
  // A dropper bottle with a wide black cap.
  blackCap: `
    <path d="M23 5q0-2 2-2h10q2 0 2 2l2 23H21z" fill="#1b1c1f" stroke="#6b717b"/>
    <path d="M27 7l-1 19M33 7l1 19" stroke="#5b616b"/>
    <path d="M14 36q0-8 8-8h16q8 0 8 8v42q0 4-4 4H18q-4 0-4-4z" fill="var(--paint)"/>
    <path d="M18 34h4v45h-4z" fill="#fff" opacity=".25"/>
    <path d="M14 53h32v15H14z" fill="#1b1c1f"/>`,
  can: `
    <path d="M22 4h16v10H22z" fill="var(--paint)" stroke="#6b717b"/>
    <path d="M14 24q2-10 10-10h12q8 0 10 10z" fill="#aeb4bd"/>
    <path d="M14 24h32v55q0 3-3 3H17q-3 0-3-3z" fill="var(--paint)"/>
    <path d="M18 26h4v54h-4z" fill="#fff" opacity=".25"/>
    <path d="M14 53h32v15H14z" fill="#1b1c1f"/>`,
  // For paints you typed in yourself.
  jar: `
    <path d="M12 24h36v12H12z" fill="#8a6a2c" stroke="#e0b050"/>
    <path d="M10 42q0-6 6-6h28q6 0 6 6v34q0 6-6 6H16q-6 0-6-6z" fill="var(--paint)"/>
    <path d="M15 42h4v35h-4z" fill="#fff" opacity=".25"/>
    <path d="M10 53h40v15H10z" fill="#e8dcc0"/>`,
}

const looks = {
  Warhammer: { shape: 'pot', text: 'WARHAMMER', size: 5.4, y: 38, color: '#fff' },
  Vallejo: { shape: 'dropper', text: 'VALLEJO', size: 6.4, y: 63, color: '#17191d' },
  'AK 3rd Gen': { shape: 'blackCap', text: 'AK 3RD GEN', size: 4.9, y: 62, color: '#fff' },
}
const ownLook = { shape: 'jar', text: 'MY PAINT', size: 6, y: 63, color: '#17191d' }

function getLook({ brand, range }) {
  const look = looks[brand] ?? ownLook
  if (!/spray|hobby paint/i.test(range ?? '')) return look
  return { ...look, shape: 'can', y: 62, color: '#fff' }
}

// Puts each drawing on the page once. All the bottles then share them, which keeps the page fast.
export function addBottleShapes() {
  const holder = document.createElementNS(SVG, 'svg')
  holder.setAttribute('aria-hidden', 'true')
  holder.id = 'bottle-shapes'
  holder.innerHTML = Object.entries(shapes)
    .map(([name, drawing]) => `<symbol id="bottle-${name}" viewBox="0 0 60 84">${drawing}</symbol>`)
    .join('')
  document.body.append(holder)
}

export function makeBottle(paint) {
  const { shape, text, size, y, color } = getLook(paint)
  const bottle = document.createElementNS(SVG, 'svg')
  bottle.setAttribute('viewBox', '0 0 60 84')
  bottle.setAttribute('aria-hidden', 'true')
  bottle.classList.add('bottle')
  bottle.style.setProperty('--paint', paint.color)
  const use = document.createElementNS(SVG, 'use')
  use.setAttribute('href', `#bottle-${shape}`)
  const label = document.createElementNS(SVG, 'text')
  for (const [name, value] of Object.entries({ x: 30, y, 'font-size': size, fill: color, 'text-anchor': 'middle' })) {
    label.setAttribute(name, value)
  }
  label.textContent = text
  bottle.append(use, label)
  return bottle
}
