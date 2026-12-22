// Remembers small lists in this browser, on this computer only.
export function readStored(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return Array.isArray(value) ? value : []
  } catch {
    return [] // nothing saved yet, or it cannot be read
  }
}

export function forget(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Saving is not allowed, so there is nothing to remove.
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
