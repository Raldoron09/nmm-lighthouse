import ranges from './data/paintRanges.json'

// Ignores capitals, accents and punctuation, so "nurgles" finds "Nurgle's".
export const simplify = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, '')

// "Citadel" is the old name of the Warhammer paints, so both words work.
const otherNames = { Warhammer: 'citadel games workshop' }

export const brands = [...new Set(ranges.map(({ brand }) => brand))]
export const listRanges = (brand) => ranges.filter((item) => item.brand === brand).map(({ range }) => range)

// Every paint in the built-in ranges.
export const catalogue = ranges.flatMap(({ brand, range, paints }) =>
  paints.map(([name, code, color, rough]) => ({
    name,
    brand,
    range,
    code,
    color, // empty if no trustworthy colour was found
    rough: Boolean(rough),
    label: `${name} (${brand} ${range}${code ? ` ${code}` : ''})`, // the name in your own list
    simpleName: simplify(name),
    words: simplify(`${name} ${brand} ${range} ${code} ${otherNames[brand] ?? ''}`),
  })),
)
