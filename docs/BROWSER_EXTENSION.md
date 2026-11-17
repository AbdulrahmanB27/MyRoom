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
  the pre-app boot script lives in `public/boot.js` instead of inline in
  `index.html`. Keep it that way.
- The service worker is **not** registered here (extension pages are
  already local); registration is gated to http(s) in `src/main.tsx`.
- The build runs with `--mode extension`, which leaves out what only a
  web app has: the module apps' pages (`tasks/` and so on) and the
  shortcuts in the web manifest (docs/DEVELOPING.md → "Module apps").

## Data

The extension runs on its own `chrome-extension://` origin with its own
IndexedDB:

- On its own it does **not** share data with the website/PWA or the
  wallpaper — move data between homes with Settings → Your data →
  Export/Import. To share live instead, run the companion
  (docs/COMPANION.md): the new tab pings `localhost:13180` at boot and
  uses that dataset whenever it's running — same PC, so no sync
  password is involved.
- In clear mode (Settings → Room → Background → Clear) the new tab
  shows your desktop picture behind the modules, borrowed from that
  same companion (`/api/desktop-picture`, docs/COMPANION.md). Without a
  companion it can't see the picture and shows a quiet gradient. The
  dock stays on screen here even when it is set to auto-hide: that is
  for the desktop wallpaper, where the dock's edge is the screen's — a
  new tab with its dock hidden was a bare picture
  (docs/NAVIGATION_MODEL.md → "Clear mode").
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

## The footer bar

Since Chrome 138, Chrome itself draws a footer on extension new-tab
pages showing the extension name plus "Customize Chrome". It is not part
of MyRoom and can't be removed by the extension — but the user can hide
it: **right-click the footer → "Hide footer on New Tab page"**, or
Customize Chrome side panel → toggle "Show footer" off.

## Firefox

The manifest carries `browser_specific_settings.gecko.id`
(`myroom@local`), which Firefox requires; Chromium browsers ignore the
key. Two ways to run it:

- **Temporary (instant):** `about:debugging#/runtime/this-firefox` →
  **Load Temporary Add-on…** → pick the file
  `dist-extension/manifest.json` — no zip involved. Removed when
  Firefox restarts.
- **Permanent:** Firefox only installs signed add-ons. Submit
  `dist-extension.zip` (written by `npm run build:extension`) on
  addons.mozilla.org as **self-distributed / unlisted** (free), and
  install the signed `.xpi` it returns. (Firefox Developer
  Edition/Nightly can instead set `xpinstall.signatures.required =
  false` in `about:config`.)

Zip structure matters: `manifest.json` must sit at the **root of the
archive**. Right-clicking the folder and "Compress to ZIP" nests it one
level down — Firefox then reports *"does not contain a valid
manifest"*. The build writes a correctly-structured zip for you; if you
ever zip by hand, zip the folder's *contents* (`dist-extension\*`), not
the folder.

Edge and other Chromium browsers load the unpacked folder exactly like
Chrome.

## Updating

Rebuild, then hit the refresh icon on the extension card in
`chrome://extensions`. Data is untouched by updates.
