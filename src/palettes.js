// Each kind of surface reflects light in its own way, so each has its own shading and guide.
// "brightest" is the name of its fifth colour.
export const surfaces = {
  metal: { label: 'Metal', brightest: 'White spot' },
  leather: { label: 'Leather', brightest: 'Sheen' },
  cloth: { label: 'Cloth', brightest: 'Lightest fold' },
  gem: { label: 'Gem', brightest: 'White dot' },
}
export const surfaceIds = Object.keys(surfaces)

// To add a palette, copy a line and change the name and colours.
// It appears in the menu by itself. Colours go from darkest to lightest:
// deep shadow, shadow, midtone, highlight, white spot.
export const builtInPalettes = [
  { name: 'Steel', colors: ['#14181f', '#3b4654', '#73808e', '#b9c4ce', '#ffffff'] },
  { name: 'Dark steel', colors: ['#0b0d10', '#343c45', '#58626c', '#96a1ab', '#e6ecf0'] },
  { name: 'Red steel', colors: ['#1a0a0d', '#571a20', '#9c3339', '#e08a86', '#fff1ee'] },
  { name: 'Gold', colors: ['#2b1608', '#6e3f14', '#b57a26', '#f0c75e', '#fffbe6'] },
  { name: 'Bronze', colors: ['#1f1410', '#553722', '#8f6538', '#cfa66a', '#fff4dc'] },
  { name: 'Copper', colors: ['#2a0f0a', '#6b2a1a', '#b35a38', '#eba07a', '#fff0e6'] },
  { name: 'Necron blade', colors: ['#03170f', '#0a4f2c', '#1a9e48', '#7bf073', '#f3ffe6'] },
  { name: 'Brown leather', colors: ['#1c100a', '#432715', '#754826', '#a87a4c', '#dcbc92'], surface: 'leather' },
  { name: 'Black leather', colors: ['#0a0a0c', '#1f2024', '#3b3d43', '#6b6e76', '#a9adb5'], surface: 'leather' },
  { name: 'Red cloth', colors: ['#2a0709', '#5e1013', '#9c1c1c', '#cc4433', '#ea8a6c'], surface: 'cloth' },
  { name: 'Blue cloth', colors: ['#0a1230', '#16285e', '#27489a', '#5479c4', '#9db8e6'], surface: 'cloth' },
  { name: 'Cream cloth', colors: ['#3d2f20', '#77624a', '#b09a78', '#d8c8a6', '#f5ecd6'], surface: 'cloth' },
  { name: 'Ruby', colors: ['#25020a', '#6a0618', '#b8142c', '#ff6a5e', '#ffffff'], surface: 'gem' },
  { name: 'Emerald', colors: ['#021c10', '#04502c', '#0d9450', '#6cec92', '#ffffff'], surface: 'gem' },
  { name: 'Sapphire', colors: ['#040a2c', '#0a2674', '#1e58c8', '#70bcff', '#ffffff'], surface: 'gem' },
].map((palette) => ({ surface: 'metal', ...palette }))

// Colours for glowing light (OSL), from the outside of the glow to its centre:
// faint glow, middle glow, bright glow, hot centre.
export const glowPalettes = [
  { name: 'Green', colors: ['#0a4a1e', '#159a3c', '#5cf06a', '#e8ffd9'] },
  { name: 'Red', colors: ['#5a0a0a', '#b3161a', '#ff4a3d', '#ffd9cc'] },
  { name: 'Orange', colors: ['#5c2405', '#c2520c', '#ff9030', '#ffe6bf'] },
  { name: 'Yellow', colors: ['#574205', '#b88d0c', '#ffdb3a', '#fffbd6'] },
  { name: 'Purple', colors: ['#34105e', '#7424b8', '#bd6bff', '#f3deff'] },
  { name: 'Fire', colors: ['#6b1206', '#d43c08', '#ffa51f', '#fff1a8'] }, // red edge, yellow centre
  { name: 'Ice', colors: ['#0d3a5c', '#1f86c2', '#74dcff', '#effcff'] },
]
