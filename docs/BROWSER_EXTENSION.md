# Running MyRoom as a New-Tab Extension

Every new browser tab opens into your room. Same app, same three shells —
packaged as a browser extension that overrides the new-tab page (Chrome,
Edge, and other Chromium browsers; Firefox also supports
`chrome_url_overrides`).

## How it works

- `npm run build:extension` produces `dist-extension/`: a regular
  multi-file build plus `manifest.json` (Manifest V3 with
  `chrome_url_overrides.newtab`).
- A new tab loads `index.html`, and the normal hub redirect applies: the
  **"Hub opens in"** setting decides room or simple mode (room by
  default; mobile-width windows fall back to simple as always).
- Extension pages enforce a CSP that forbids inline scripts — that is why
  the theme boot hint lives in `public/boot-theme.js` instead of inline in
  `index.html`. Keep it that way.
- The service worker is **not** registered here (extension pages are
  already local); registration is gated to http(s) in `src/main.tsx`.

## Data

The extension runs on its own `chrome-extension://` origin with its own
IndexedDB:

- It does **not** share data with the website/PWA or the wallpaper — move
  data between homes with Settings → Your data → Export/Import.
- Its data survives "clear browsing data" by default (extension storage
  is only removed when the extension is uninstalled), which makes the
  new-tab copy one of the most durable homes for local data.

## Installing (load unpacked)

1. `npm run build:extension`
2. Open `chrome://extensions` (or `edge://extensions`), enable
   **Developer mode**.
3. **Load unpacked** → select the `dist-extension` folder.
4. Open a new tab. The browser will ask once whether to keep the new
   new-tab page — keep it.

Publishing to the Chrome Web Store later is optional (one-time developer
fee); load-unpacked is fine for personal use, it just shows a "developer
mode" reminder on browser start.

## Updating

Rebuild, then hit the refresh icon on the extension card in
`chrome://extensions`. Data is untouched by updates.
