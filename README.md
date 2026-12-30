# ZagZig · زاگ‌زیگ 🟣

**▶️ Play / بازی کن: https://maboox.github.io/zagzig/**

<p align="center">
  <img src="docs/zagzig-1.jpg" width="240"> <img src="docs/zagzig-2.jpg" width="240"> <img src="docs/zagzig-3.jpg" width="240">
</p>

An HTML5 isometric zigzag runner inspired by the classic, with extras and **live serverless multiplayer** that runs entirely on GitHub Pages. English and Persian (language button on the menu).

## فارسی
بازی مسیر زیگزاگی ایزومتریک: با هر ضربه توپ جهتش را عوض می‌کند؛ نگذار از مسیر بیفتد. الماس جمع کن، وسط کاشی بپیچ تا «عالی» و کمبو بگیری، توپ‌های تازه باز کن، چالش روزانه با مسیر یکسان برای همه، و **مسابقه‌ی زنده‌ی چندنفره بدون سرور** (اتصال مستقیم مرورگر به مرورگر). فارسی و انگلیسی، قابل نصب و آفلاین برای حالت تک‌نفره.

## Run on GitHub Pages
1. Create a new repo and upload **all files in this folder** to the repo root (keep `.nojekyll`).
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
3. After ~1 minute your game is live at `https://<username>.github.io/<repo>/`.

## Features
- Isometric pastel path, falling tiles, colour-shifting background (like the original)
- Tap / click / Space to turn · gems (+2) · **PERFECT** centre turns with combos
- Speed ramps up over time · particles, trail, screen shake, synth sound effects, vibration
- **Daily challenge** – same path for everyone in the world each day (seeded)
- **Ball shop** – unlock 8 balls with gems (saved in localStorage)
- **Live multiplayer** – create a room, share the link, everyone races on the same seeded path and sees each other's balls in real time, with a live leaderboard and results
- Installable PWA, works offline (solo modes)

## How multiplayer works without a server
Browsers connect **directly to each other with WebRTC** (peer-to-peer). To find each other, they exchange a tiny encrypted handshake through public **Nostr relays** using [Trystero](https://github.com/dmotz/trystero) (MIT, bundled in `vendor/trystero.js`, no CDN needed). No backend of your own is required.
Note: on very strict networks (some corporate/mobile NATs) a direct connection can fail; adding a TURN server in `js/net.js` (`turnConfig`) fixes that.

## Files
- `index.html`, `style.css` – UI
- `js/game.js` – game engine (canvas 2D isometric renderer)
- `js/net.js` – multiplayer
- `js/i18n.js` – English / Persian texts
- `vendor/trystero.js` – P2P library (MIT © Dan Motzenbecker)
- `sw.js`, `manifest.webmanifest`, icons – PWA

Inspired by Ketchapp's ZigZag. Original code and art; no assets from the original game are used. Vazirmatn font (SIL OFL) bundled in `fonts/`.
