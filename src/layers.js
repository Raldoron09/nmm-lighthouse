// Three.js can put things in numbered layers, so each drawing pass sees only what it needs.
// Layer 0 holds the model itself.
export const EXTRAS_LAYER = 1 // edge lines, glow beads and tools: they must not cast shadows
export const WEAR_LAYER = 2 // edges while they are drawn for the weathering
