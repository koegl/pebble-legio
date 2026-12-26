# Pebble Legion

An original lane-runner army game for the iPhone, made as an offline web app (PWA).
Plain HTML/CSS/JS on a 2D canvas, no build step, no server needed once it's hosted.

## How to play

- Tap **Play**. Your pebble leader runs forward on its own.
- **Drag left or right** anywhere to steer.
- Each row of gates has a left and a right gate. Run through one of them:
  blue gates help (`+N`, `×N`), red gates hurt (`−N`, `÷N`).
  If your army drops to 0, the run is lost.
- At the end of the road the purple camp waits. The two crowds trade one for one:
  if any of your pebbles are left, you win.
- Winning gives coins and moves you to the next level. Losing gives a few coins and a retry.
- Levels never end. Each one has more gate rows, harsher gates and a relatively bigger enemy army.
- Upgrades sit on the win/lose card:
  - **Recruits**: start every run with 3 more pebbles.
  - **Treasure**: +25% coins per level.

Progress (level, coins, upgrades) is saved in the browser's localStorage.

## Run locally

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765 (on the Mac, or on the phone via the Mac's address on the same network).

## Test

With the local server running:

```bash
uv run --no-project --with playwright tests/play_test.py
```

It drives headless Chrome with an iPhone-sized touch viewport: steering by touch drag, gates,
win, loss, coins, an upgrade, persistence across reload, and loading offline. Screenshots land in `tests/shots/`.

## Icons

```bash
uv run --no-project --with pillow scripts/make_icons.py
```

## Deploy (GitHub Pages, free)

1. Create an empty **public** repository on github.com, e.g. `pebble-legion` (no README).
2. Push this folder to it:
   ```bash
   git remote add origin https://github.com/<you>/pebble-legion.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `main`, folder `/ (root)`, **Save**.
4. After a minute the game is at `https://<you>.github.io/pebble-legion/`.

## Put it on the Home Screen

1. Open the Pages URL in **Safari** on the iPhone.
2. Tap the **Share** button → **Add to Home Screen** → **Add**.
3. Start it from the new icon once while online. After that it works offline.

## Updating

After changing any file, bump `VERSION` in `sw.js` (e.g. `pebble-legion-v2`) and push.
The phone picks up the new version the next time the app is opened online (sometimes it needs a second launch).
