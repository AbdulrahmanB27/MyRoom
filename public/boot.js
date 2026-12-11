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
  if (/[?&]dock\b/.test(location.search)) {
    // The desktop app's dock window (src/core/desktop/dockWindow.ts): your
    // other windows show through it, from the first frame on.
    document.documentElement.dataset.backdrop = 'see-through'
    document.documentElement.dataset.dockWindow = ''
  } else if ((background === 'clear' || background === null) && /^#\/room(\/|$)/.test(location.hash)) {
    document.documentElement.dataset.backdrop = 'boot'
  }
} catch (e) {
  void e
}

// 3. Desktop-host bridge. The desktop app's wallpaper layers push what the
//    page should know about its layer — insets, see-through, the monitor,
//    reduced motion — by calling this (desktop/src-tauri/src/wallpaper.rs,
//    `host_push`) as the page loads and whenever it changes. Defined before
//    the app so no push is lost: each is kept (merged — a push carries only
//    what changed) for the app to catch up on, and forwarded to it
//    (src/core/desktop/hostProperties.ts). Nothing else calls it.
window.__myroomHostProperties = {}
window.myroomHostProperties = function (properties) {
  for (var key in properties) window.__myroomHostProperties[key] = properties[key]
  try {
    window.dispatchEvent(new CustomEvent('myroom-host-properties', { detail: properties }))
  } catch (e) {
    void e
  }
}
// The name a 0.1.14 desktop app still pushes through (another wallpaper
// host's, once). Kept for 0.1.15 only, so an app not yet updated keeps
// giving this page its insets and see-through; remove in 0.1.16.
window.wallpaperPropertyListener = { applyUserProperties: window.myroomHostProperties }
