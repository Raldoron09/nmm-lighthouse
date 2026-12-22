import { getDifference, toLight, toOklab, fromLight } from './colorMath.js'

const CLOSE = 0.04 // hard to tell apart at a glance
const SIMILAR = 0.08
const EXTRA_PAINT = 0.008 // a mix must be this much better to be worth another pot...
const EXTRA_PART = 0.002 // ...and simple amounts are easier to measure
const SHORTLIST = 60

const PAIRS = [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [4, 1], [1, 4], [3, 2], [2, 3], [6, 1], [1, 6], [10, 1], [1, 10]]
const TRIPLES = [[1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [2, 2, 1], [2, 1, 2], [1, 2, 2], [3, 1, 1], [1, 3, 1], [1, 1, 3]]

// ---------- Guessing what a mix looks like ----------
// Averaging screen colours gives wrong answers, because paint soaks up light.
// The Kubelka-Munk rule describes that: for each of red, green and blue it compares how much
// light a paint soaks up with how much it scatters. Those numbers can be averaged.
// It is still only a guess, because a screen colour does not say what pigments are in the pot.

const DARKEST = 0.03 // even black paint reflects a little light
const LIGHTEST = 0.96

function toPaint(color) {
  return toLight(color).map((light) => {
    const reflected = DARKEST + (LIGHTEST - DARKEST) * light
    return (1 - reflected) ** 2 / (2 * reflected)
  })
}

// "parts" is a list of { paint, amount }, where paint comes from toPaint.
function mix(parts) {
  const total = parts.reduce((sum, { amount }) => sum + amount, 0)
  const light = [0, 1, 2].map((n) => {
    const soaked = parts.reduce((sum, { paint, amount }) => sum + paint[n] * amount, 0) / total
    const reflected = 1 + soaked - Math.sqrt(soaked * soaked + 2 * soaked)
    return (reflected - DARKEST) / (LIGHTEST - DARKEST)
  })
  return fromLight(light)
}

export const mixColors = (parts) => mix(parts.map(({ color, amount }) => ({ paint: toPaint(color), amount })))

// ---------- Writing a recipe ----------

// For example "2 parts midtone + 1 part highlight".
export function describeParts(parts) {
  if (parts.length === 1) return parts[0].name
  return [...parts]
    .sort((a, b) => b.amount - a.amount)
    .map(({ name, amount }) => `${amount} ${amount === 1 ? 'part' : 'parts'} ${name}`)
    .join(' + ')
}

// ---------- Matching a colour with your paints ----------

// Trying every mix of a long list takes too long. Keep the paints nearest to the colour,
// then add paints that differ most from the ones already kept, such as black, white and strong colours.
function shortlist(color, paints) {
  if (paints.length <= SHORTLIST) return paints
  const sorted = paints
    .map((paint) => ({ paint, difference: getDifference(color, paint.color) }))
    .sort((a, b) => a.difference - b.difference)
    .map(({ paint }) => paint)
  const kept = sorted.slice(0, SHORTLIST / 2)
  const rest = sorted.slice(SHORTLIST / 2).map((paint) => {
    return { paint, gap: Math.min(...kept.map((other) => getDifference(paint.color, other.color))) }
  })
  while (kept.length < SHORTLIST && rest.length > 0) {
    let widest = 0
    rest.forEach(({ gap }, i) => gap > rest[widest].gap && (widest = i))
    const [{ paint }] = rest.splice(widest, 1)
    kept.push(paint)
    for (const item of rest) item.gap = Math.min(item.gap, getDifference(item.paint.color, paint.color))
  }
  return kept
}

// Finds one paint, or a mix of two or three, for a colour. Returns null if you have no paints.
export function findRecipe(color, paints) {
  const wanted = toOklab(color)
  let best = null

  function consider(parts, result) {
    const look = toOklab(result)
    const difference = Math.hypot(...wanted.map((value, n) => value - look[n]))
    const total = parts.reduce((sum, { amount }) => sum + amount, 0)
    const score = difference + (parts.length - 1) * EXTRA_PAINT + (total - 1) * EXTRA_PART
    if (!best || score < best.score) best = { parts, color: result, difference, score }
    return score
  }

  for (const { name, color: own } of paints) consider([{ name, color: own, amount: 1 }], own)
  if (!best) return null

  if (best.difference >= CLOSE) {
    const list = shortlist(color, paints).map((paint) => ({ ...paint, paint: toPaint(paint.color) }))
    const pairs = []
    for (let i = 0; i < list.length; i++) {
      for (let k = i + 1; k < list.length; k++) {
        let score = Infinity
        for (const [a, b] of PAIRS) {
          const parts = [{ ...list[i], amount: a }, { ...list[k], amount: b }]
          score = Math.min(score, consider(parts, mix(parts)))
        }
        pairs.push({ i, k, score })
      }
    }
    // Only add a third paint to the most promising pairs, and only if two are not enough.
    if (best.difference >= CLOSE) {
      pairs.sort((a, b) => a.score - b.score)
      for (const { i, k } of pairs.slice(0, 12)) {
        for (let n = 0; n < list.length; n++) {
          if (n === i || n === k) continue
          for (const [a, b, c] of TRIPLES) {
            const parts = [{ ...list[i], amount: a }, { ...list[k], amount: b }, { ...list[n], amount: c }]
            consider(parts, mix(parts))
          }
        }
      }
    }
  }
  return describeRecipe(color, best.parts)
}

const findShared = (a, b) => (b === 0 ? a : findShared(b, a % b))

// Everything about one mix. "wanted" is the colour it should match.
export function describeRecipe(wanted, list) {
  const shared = list.map(({ amount }) => amount).reduce(findShared) // 2 and 2 is the same as 1 and 1
  const parts = list.map(({ name, color, amount }) => ({ name, color, amount: amount / shared }))
  const color = parts.length === 1 ? parts[0].color : mixColors(parts)
  const difference = getDifference(wanted, color)
  return {
    parts,
    text: describeParts(parts),
    color,
    isMix: parts.length > 1,
    quality: difference < CLOSE ? 'close' : difference < SIMILAR ? 'similar' : 'not a good match',
  }
}

// ---------- Mixing two neighbouring zones ----------

// Finds the amounts that look halfway between two colours. That is rarely half and half,
// because dark paint is stronger than light paint.
export function findHalfway(first, second) {
  const [a, b] = [toOklab(first.color), toOklab(second.color)]
  const middle = a.map((value, n) => (value + b[n]) / 2)
  let best = null
  for (const [x, y] of PAIRS) {
    const parts = [{ ...first, amount: x }, { ...second, amount: y }]
    const color = mixColors(parts)
    const difference = Math.hypot(...toOklab(color).map((value, n) => value - middle[n]))
    if (!best || difference < best.difference) best = { parts, text: describeParts(parts), color, difference }
  }
  return best
}
