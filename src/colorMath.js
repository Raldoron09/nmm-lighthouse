// Turns "#rrggbb" into amounts of real light, from 0 to 1.
export function toLight(color) {
  return [1, 3, 5].map((start) => {
    const value = parseInt(color.slice(start, start + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
}

// The other way round: amounts of light back to "#rrggbb".
export function fromLight(light) {
  const parts = light.map((value) => {
    const v = Math.min(Math.max(value, 0), 1)
    const screen = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
    return Math.round(screen * 255).toString(16).padStart(2, '0')
  })
  return `#${parts.join('')}`
}

// How bright a colour looks, from 0 (black) to 100 (white).
export function getBrightness(color) {
  const [r, g, b] = toLight(color)
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return light > 0.008856 ? 116 * Math.cbrt(light) - 16 : 903.3 * light
}

// "OKLab" describes colours so that equal distances look about equally different.
export function toOklab(color) {
  const [r, g, b] = toLight(color)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

// 0 = the same colour. About 1 = black compared with white.
export function getDifference(first, second) {
  const a = toOklab(first)
  const b = toOklab(second)
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}
