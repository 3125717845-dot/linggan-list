function togglePin(window) {
  const pinned = !window.isAlwaysOnTop();
  window.setAlwaysOnTop(pinned);
  return pinned;
}

module.exports = { togglePin };
