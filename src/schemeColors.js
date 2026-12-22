import { toOklab } from './colorMath.js'

// ---------- Describing a colour ----------

// light: 0 black to 1 white. strength: 0 grey, about 0.3 very vivid. hue: an angle on the colour wheel.
export function describeColor(color) {
  const lab = toOklab(color)
  return {
    lab,
    light: lab[0],
    strength: Math.hypot(lab[1], lab[2]),
    hue: ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360,
  }
}

const GREY = 0.025 // weaker colours than this look grey

export const families = ['Red', 'Orange', 'Brown', 'Yellow', 'Green', 'Turquoise', 'Blue', 'Purple', 'Pink', 'Grey, black, white']

// Each colour family ends at this angle.
const ENDS = [
  [12, 'Pink'],
  [38, 'Red'],
  [75, 'Orange'],
  [118, 'Yellow'],
  [172, 'Green'],
  [220, 'Turquoise'],
  [285, 'Blue'],
  [330, 'Purple'],
  [360, 'Pink'],
]

export function getFamily({ light, strength, hue }) {
  if (strength < GREY || light < 0.12) return 'Grey, black, white'
  // Brown is a dark or dull orange.
  if (hue > 20 && hue < 105 && light < 0.68 && strength < (hue < 45 ? 0.1 : 0.125)) return 'Brown'
  return ENDS.find(([end]) => hue <= end)[1]
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// The paint that looks most like a colour. Each paint in the list has a "look" from describeColor.
export function findNearest(lab, list, isAllowed = () => true) {
  let best = null
  for (const paint of list) {
    if (!isAllowed(paint)) continue
    const gap = distance(lab, paint.look.lab)
    const score = gap + (paint.rough ? 0.02 : 0) // prefer colours we are sure about
    if (!best || score < best.score) best = { paint, gap, score }
  }
  return best
}

// ---------- Filling the empty places of a palette ----------

// How light the brightest zone is, and how much colour it keeps.
const BRIGHTEST = {
  metal: { light: 0.98, tint: 0.12 },
  gem: { light: 0.98, tint: 0.12 },
  leather: { light: 0.8, tint: 0.6 },
  cloth: { light: 0.86, tint: 0.55 },
}
const STEP = 0.03 // neighbouring zones must differ at least this much in brightness
const TOO_FAR = 0.14 // leave a place empty rather than suggest a paint this wrong

// "slots" are five paints from darkest to lightest, with null for an empty place.
// Returns a new list. Some places can stay empty if no paint suits.
export function fillGaps(slots, surface, list) {
  const known = slots.map((slot) => slot && describeColor(slot.color).lab)
  const first = known.findIndex(Boolean)
  if (first < 0) return slots
  const last = known.findLastIndex(Boolean)

  // Add an imaginary dark and light end, then draw a straight line between the colours we know.
  const points = known.map((lab) => lab)
  if (first > 0) {
    const [light, a, b] = known[first]
    points[0] = [Math.min(0.2, light * 0.6), a * 0.5, b * 0.5]
  }
  if (last < 4) {
    const [light, a, b] = known[last]
    const { light: top, tint } = BRIGHTEST[surface]
    points[4] = [Math.max(top, light), a * tint, b * tint]
  }
  const filled = [...slots]
  for (let n = 0; n < 5; n++) {
    if (filled[n]) continue
    let before = n
    let after = n
    while (!points[before]) before--
    while (!points[after]) after++
    const share = after === before ? 0 : (n - before) / (after - before)
    // On the way to an imaginary bright end, stay colourful for longer. Otherwise a red gets a beige highlight.
    const isFading = after === 4 && last < 4
    const wanted = points[before].map((value, i) => {
      const amount = isFading ? share ** (i === 0 ? 1.3 : 3) : share
      return value + (points[after][i] - value) * amount
    })

    const lightOf = (slot) => describeColor(slot.color).light
    const darker = filled.slice(0, n).findLast(Boolean)
    const lighter = filled.slice(n + 1).find(Boolean)
    const low = darker ? lightOf(darker) + STEP : 0
    const high = lighter ? lightOf(lighter) - STEP : 1
    const found = findNearest(wanted, list, ({ look }) => look.light >= low && look.light <= high)
    if (found && found.gap < TOO_FAR) filled[n] = { label: found.paint.label, color: found.paint.color }
  }
  return filled
}

// True if every chosen paint is lighter than the one before it.
export function isInOrder(slots) {
  const lights = slots.filter(Boolean).map(({ color }) => describeColor(color).light)
  return lights.every((light, n) => n === 0 || light > lights[n - 1])
}

// ---------- Colours that go well together ----------

const turns = [
  { name: 'Opposite', degrees: 180, about: 'strong contrast' },
  { name: 'Neighbour', degrees: 35, about: 'calm' },
  { name: 'Other neighbour', degrees: -35, about: 'calm' },
  { name: 'Triangle', degrees: 120, about: 'lively' },
  { name: 'Other triangle', degrees: -120, about: 'lively' },
]

// Real paints that go well with a colour. Returns an empty list for a grey, which suits everything.
export function findPartners(color, list) {
  const { light, strength, hue } = describeColor(color)
  if (strength < GREY) return []
  const seen = new Set()
  const partners = []
  for (const { name, degrees, about } of turns) {
    const angle = ((hue + degrees) * Math.PI) / 180
    const wanted = [light, strength * Math.cos(angle), strength * Math.sin(angle)]
    // A grey is never a useful partner, even if it is the nearest paint.
    const found = findNearest(wanted, list, (paint) => paint.look.strength >= GREY && !seen.has(paint.color))
    if (!found) continue
    seen.add(found.paint.color)
    partners.push({ name, about, paint: found.paint })
  }
  return partners
}
