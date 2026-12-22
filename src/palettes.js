// To add a palette, copy a line and change the name and colours.
// It appears in the menu by itself. Colours go from darkest to lightest:
// deep shadow, shadow, midtone, highlight, white spot.
export const palettes = [
  { name: 'Steel', colors: ['#14181f', '#3b4654', '#73808e', '#b9c4ce', '#ffffff'] },
  { name: 'Dark steel', colors: ['#0b0d10', '#343c45', '#58626c', '#96a1ab', '#e6ecf0'] },
  { name: 'Red steel', colors: ['#1a0a0d', '#571a20', '#9c3339', '#e08a86', '#fff1ee'] },
  { name: 'Gold', colors: ['#2b1608', '#6e3f14', '#b57a26', '#f0c75e', '#fffbe6'] },
  { name: 'Bronze', colors: ['#1f1410', '#553722', '#8f6538', '#cfa66a', '#fff4dc'] },
  { name: 'Copper', colors: ['#2a0f0a', '#6b2a1a', '#b35a38', '#eba07a', '#fff0e6'] },
  { name: 'Necron blade', colors: ['#03170f', '#0a4f2c', '#1a9e48', '#7bf073', '#f3ffe6'] },
]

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
