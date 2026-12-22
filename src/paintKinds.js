// Some paints are no use for flat, solid colours. Metallics sparkle, washes and contrast paints
// are see-through, and sprays, varnishes and pastes do not mix. So leave them out of the matches.
const WRONG_RANGE =
  /\b(contrast|shade|wash|glaze|spray|technical|dry|primer|special fx|metal|metallic|liquid gold|hobby paint|weathering|xpress|ink|auxiliary|fluorescent)\b/i
const WRONG_WORD =
  /\b(metallic|fluorescent|neon|wash|ink|glaze|transparent|clear|varnish|thinner|retarder|cleaner|primer|pearl|gunmetal|chain ?mail)\b|\bmedium$/i

// Metallic paints that you cannot recognise from their range.
const METALLICS = new Set(
  `Balthasar Gold, Castellax Bronze, Grey Knights Steel, Iron Hands Steel, Ironbreaker, Leadbelcher, Relictor Gold,
  Runefang Steel, Thallax Gold, Valdor Gold, Iron Warriors, Retributor Armour, Runelord Brass, Screaming Bell,
  Warplock Bronze, Auric Armour Gold, Brass Scorpion, Canoptek Alloy, Fulgurite Copper, Gehenna's Gold, Hashut Copper,
  Liberator Gold, Skullcrusher Brass, Stormhost Silver, Sycorax Bronze, Beaten Copper, Boltgun Metal, Brazen Brass,
  Burnished Gold, Dwarf Bronze, Mithril Silver, Shining Gold, Tin Bitz, Antique Gold, Bronze, Copper, Gold, Old Silver,
  Silver, Brassy Brass, Bright Bronze, Glorious Gold, Polished Gold, Hammered Copper, Tinny Tin, Dark Steel,
  Light Steel, Steel, Old Gold, Brass, Natural Steel, Oily Steel`
    .split(',')
    .map((name) => name.trim().toLowerCase()),
)

// Paints from the search are called "Name (Brand Range code)". Paints you typed yourself always count.
export function isSolidPaint(label) {
  const found = /^(.*) \((?:Warhammer|Vallejo|AK) (.*)\)$/.exec(label)
  if (!found) return true
  const [, name, range] = found
  return !WRONG_RANGE.test(range) && !WRONG_WORD.test(name) && !METALLICS.has(name.toLowerCase())
}
