// Pre-app boot script. Kept as a classic external script: extension pages
// forbid inline scripts (CSP), and classic scripts (unlike modules) also
// load fine from file://.

// 1. Theme boot hint only — the real setting lives in app storage and is
//    applied by the theme controller; this prevents a light flash.
try {
  document.documentElement.dataset.theme = localStorage.getItem('myroom-theme') || 'light'
  document.documentElement.style.colorScheme = document.documentElement.dataset.theme
} catch (e) {
  void e
}

// 2. Clear-mode boot hint: the room shown last here was clear (the desktop's
//    own wallpaper behind the modules), so start see-through instead of dark
//    — on the desktop app's wallpaper layer a dark first frame would flash
//    over the real desktop. The room replaces the mark once its config is
//    in (src/features/room/clear/useClearBackdrop.ts); the room route only.
//    No mark at all is most likely a first boot, and a new install's room
//    starts clear too (firstRoomConfig in src/features/room/presets.ts); an
//    older install with no mark that kept its illustrated room starts
//    see-through once, until the room sets the mark.
try {
  const background = localStorage.getItem('myroom-room-background')
  if ((background === 'clear' || background === null) && /^#\/room(\/|$)/.test(location.hash)) {
    document.documentElement.dataset.backdrop = 'boot'
  }
} catch (e) {
  void e
}

// 3. Wallpaper Engine bridge. WE renders at native monitor resolution with
//    no OS display scaling, so the app exposes a "UI scale" slider in WE's
//    wallpaper properties (see scripts/make-wallpaper.mjs). Must be a global
//    defined before load or WE may skip the initial property push. Inert
//    everywhere else — only WE ever calls it.
window.__weProperties = {}
window.wallpaperPropertyListener = {
  applyUserProperties: function (properties) {
    // UI scale applies here, pre-app, so there is never a tiny flash.
    if (properties.uiscale && properties.uiscale.value) {
      document.documentElement.style.zoom = String(properties.uiscale.value / 100)
    }
    // Everything else is buffered and forwarded to the app (WE only sends
    // CHANGED properties per push, so the buffer keeps the full picture).
    for (var key in properties) window.__weProperties[key] = properties[key]
    try {
      window.dispatchEvent(new CustomEvent('we-properties', { detail: properties }))
    } catch (e) {
      void e
    }
  },
}
