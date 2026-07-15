// Boot hint only — the real theme setting lives in app storage and is
// applied by the theme controller; this prevents a light flash. Kept as a
// classic external script: extension pages forbid inline scripts (CSP),
// and classic scripts (unlike modules) also load fine from file://.
try {
  document.documentElement.dataset.theme = localStorage.getItem('myroom-theme') || 'light'
  document.documentElement.style.colorScheme = document.documentElement.dataset.theme
} catch (e) {
  void e
}
