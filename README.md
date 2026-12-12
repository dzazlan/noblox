# Little Worlds 🧀

A safe, offline-first collection of 3D browser games for kids, starting with **Cheddar Chase**, a cheese-maze escape game inspired by classic "collect the cheese, escape the giant mouse" games.

* No accounts, no chat, no ads, no other players.
* Runs fully in the browser (Three.js). No server needed.
* Built for iPad Safari touch controls, and also plays with keyboard + mouse.
* Saves stay on the device (IndexedDB).

## Play

Once GitHub Pages is on, the game lives at
**https://dzazlan.github.io/noblox/**

On iPad: open the link in Safari → Share → **Add to Home Screen** for a full-screen app icon.

## Controls

| | iPad | Computer |
|---|---|---|
| Move | Joystick (bottom-left) | WASD / arrow keys |
| Look | Drag on the right side | Mouse (click to lock), wheel to zoom |
| Jump | Big arrow button (bottom-right) | Space |
| Use / pick / open | Yellow button above jump | E |
| Run | Runner button (or push the joystick all the way) | Shift |
| Pause | Top-right button | Esc / P |

## Cheddar Chase: what's in it

| Chapter | Theme | Highlights |
|---|---|---|
| 1 – The Cheese Maze | Traced from the real Chapter 1 map | 9 cheese on tables, safe zone, stairs (truss) up to the stone hallway with a large hole, Green door → white light → keypad **3842** (jumbled on the wall) → lamps room with Red Key, cola and a cheese that teleports you to a **broken bridge**, glowing white door → parkour room, Red door → board, board across the bridge → Blue Key, Blue door → green button → **Button Door open for 30 seconds**, exit door |
| 1 – Secret ending | Same chapter, after escaping once | Large spawn door opens → **White Key** → white door up the truss → **Yellow Key** → yellow (electrical) door → **vents grey maze** with the Grey Maze Rat and **6 green buttons** → **Grey Key** → Grey room with the wall map → red **?** on a wall → stationary rat + **Purple Key** → Purple door button → **Red Cheese** → let the rat catch you → **Space** obby → red-carpet **???** hallway → **Rat boss fight** (Spin, Cheese Rain, Wedge Spin, Pound; run into shiny cheese, collect hearts) → glowing orb → 👑 |
| 2 – The Swiss Maze | Bigger holey maze | 7 cheese, lock rooms, plank pit, portal vault with 6-digit code, boss-chase arena *(to be rebuilt from the real layout next)* |
| 3 – The Factory Depths | Factory hallways | Obstacle course, lockers, axe & plank walls, 10 cheese, cheese in orbit *(to be rebuilt from the real layout next)* |

Chapters unlock in order. Like the original, the secret ending lives in Chapter 1 and only opens after you've escaped once.

Chapter 1's maze was traced from a community map image with `scripts/map-tools/digitize.py` (yellow corridors → tile grid, label gaps reconnected) and assembled with `build_ch1.py`; the walkthrough details come from the Cheese Escape Wiki (CC-BY-SA).

All levels, models, textures and sounds are original and generated in code. No files from any other game are used.

## Grown-ups area

Tap **🔒 Grown-ups** and hold the button for 3 seconds:

* Mouse speed: Easy / Normal / Hard
* Scare level: Gentle (just a squeak) or Spooky (mouse close-up)
* Play-time reminder: off / 20 / 40 / 60 minutes
* Volume, camera sensitivity, erase progress

The hold-to-open lock only stops little hands from changing settings by accident. It is not real security.

## Develop

```bash
npm install
npm run dev          # local dev server
npm run test:levels  # proves every chapter can be finished
npm run build        # production build into dist/
```

Levels live in `src/game/levels.js` as small tile maps built with a stamping API (`rect`, `h`, `v`, `path`). The tile legend is at the top of that file. `scripts/check-levels.mjs` simulates a player collecting everything and opening every door it can. It fails the build if any cheese, key, clue, exit or the secret ending becomes unreachable, or if a mouse could walk into the spawn room.

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` builds and deploys on every push to `main`.
It sets the Vite base path to `/<repo-name>/` automatically, so the same code works at `/noblox/` or any other repo name.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Project layout

```
index.html
src/main.js            app shell: hub, menus, saves, keypad, pause, endings
src/game/levels.js     chapter maps, objects, objectives
src/game/rules.js      shared tile rules (player, mouse, exit)
src/game/world.js      builds 3D level geometry + collision
src/game/game.js       one play session: player, camera, pickups, doors
src/game/mouse.js      giant mouse AI (patrol, sight, hearing, BFS chase)
src/engine/*           textures, models, input, audio
src/save.js            IndexedDB saves
scripts/check-levels.mjs
```
