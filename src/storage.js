// Remembers small lists in this browser, on this computer only.
export function readStored(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return Array.isArray(value) ? value : []
  } catch {
    return [] // nothing saved yet, or it cannot be read
  }
}

// Returns false if the browser does not allow saving.
export function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
