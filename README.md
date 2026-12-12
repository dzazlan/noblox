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
| 1 – The Green Maze | Cheese corridors + green storage rooms | 9 cheese, green/red/blue keys, 4-digit wall code + keypad, plank bridge over a pit, cheese-goo obstacle course, button, exit gate |
| 2 – The Swiss Maze | Bigger holey maze | 7 cheese, yellow/red/green lock rooms, plank pit, red portal to a 6-digit keypad vault, green portal **boss chase** arena |
| 3 – The Factory Depths | Factory hallways | Starts with an obstacle course, slide down to the hallways, lockers to search, axe for plank walls, blue/purple doors, 10 cheese, teleporter to a **cheese in orbit** (low gravity) |
| Secret ending | ??? | Hidden in Chapter 3: a secret key, a loose wall, a colour-changing lamp, a hole, a secret door, a teleporter and a computer. The reward is a golden crown for your avatar. |

Chapters unlock in order. The secret ending can only be reached by actually finding it in Chapter 3.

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
