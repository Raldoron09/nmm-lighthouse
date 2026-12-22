const SCREEN_SHAPE = 1.4 // the picture is a little wider than tall

// Places boxes next to each other in rows, like books on shelves.
// "sizes" is a list of { x, y }. Gives back the middle of each box and the space they need.
export function placeSideBySide(sizes, gap) {
  const boxes = sizes.map(({ x, y }) => ({ x: x + gap, y: y + gap }))
  const widest = Math.max(...boxes.map(({ x }) => x))
  // Try rows of different lengths, and keep the one where the parts look biggest.
  let best = null
  let rowWidth = 0
  for (const { x } of boxes) {
    rowWidth += x
    const layout = fillRows(boxes, Math.max(rowWidth, widest) * 1.001)
    layout.room = Math.max(layout.width / SCREEN_SHAPE, layout.height)
    if (!best || layout.room < best.room) best = layout
  }
  const { rows, width, height } = best
  const places = []
  let top = height / 2
  for (const row of rows) {
    for (const { n, middle } of row.items) places[n] = { x: middle - row.width / 2, y: top - row.height / 2 }
    top -= row.height
  }
  return { places, width, height }
}

function fillRows(boxes, rowWidth) {
  const rows = []
  boxes.forEach(({ x, y }, n) => {
    let row = rows.at(-1)
    if (!row || row.width + x > rowWidth) rows.push((row = { width: 0, height: 0, items: [] }))
    row.items.push({ n, middle: row.width + x / 2 })
    row.width += x
    row.height = Math.max(row.height, y)
  })
  return {
    rows,
    width: Math.max(...rows.map((row) => row.width)),
    height: rows.reduce((sum, row) => sum + row.height, 0),
  }
}
