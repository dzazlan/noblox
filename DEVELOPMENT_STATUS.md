# Development status

_Last updated: 12 Dec 2026_

## Done ✅

**Platform**
- [x] Static Vite + Three.js app, no backend, relative asset paths
- [x] GitHub Actions → GitHub Pages deploy with automatic `/<repo>/` base path
- [x] `.nojekyll`, README, this file
- [x] IndexedDB saves: profile, settings, chapter progress, mid-chapter checkpoint resume; also saves when the iPad is locked or the tab is hidden
- [x] No secrets or passwords in code; the grown-ups area is a hold-to-open convenience lock

**Little Worlds hub**
- [x] 3D lobby backdrop, game card, "more worlds coming soon" slot
- [x] Avatar editor (skin, shirt, pants, hair style/colour, secret crown)
- [x] Grown-ups settings: difficulty, scare level, play-time reminder, volume, sensitivity, erase progress

**Cheddar Chase engine**
- [x] Third-person blocky avatar with walk/run/jump animation
- [x] Orbit camera with wall collision, ceiling clamp
- [x] iPad: fixed joystick (bottom-left), big jump (bottom-right), run toggle, contextual yellow Use button, pause (top-right), right-side camera drag, all multi-touch
- [x] Desktop: WASD, pointer-lock mouse look, Space, E, Shift, Esc, wheel zoom
- [x] Collision: walls, doors, platforms, props, plank bridges, vents, ceilings
- [x] Giant mouse AI: patrol, line-of-sight, hearing (louder when you run), BFS chase, can't enter safe rooms, footsteps get louder as it comes closer, heartbeat
- [x] Catch → squeak (gentle) or close-up (spooky) → back to the checkpoint with all items kept
- [x] Checkpoint flags, "I'm stuck" button, goo/pit falls return you to the checkpoint
- [x] HUD counters (cheese, keys, plank, axe, secret key, soda), toasts, goals list, code numbers found

**Chapter 1 rebuilt from the real game (12 Dec 2026)**
- [x] Maze traced from the community Chapter 1 map (84×50 tiles incl. side areas)
- [x] All 9 cheese placements, Green/Red/Blue keys, stairs, stone hallway, large hole, keypad 3842 with jumbled code wall, lamps room, cola, teleporting table cheese, broken bridge + board, parkour room, Button Door with 30 s timer, exit door
- [x] Secret ending: White, Yellow, Grey, Purple keys; vents grey maze with Grey Maze Rat and 6 buttons; grey room wall map; red "?" teleport; stationary rat; Red Cheese cutscene; caught-with-Red-Cheese → Space; ??? hallway with 4 ready circles; Rat boss (Spin, Cheese Rain, Wedge Spin, Pound, shiny cheese wedges, hearts); pedestal orb; crown reward
- [x] Automated: level checker proves main + secret endings; browser playthrough of every step (54 checks)
- Assumptions (not stated by the wiki/map): exact table/cheese spots inside rooms, parkour room layout, grey-maze layout (procedural), boss HP (8) and player hearts (5), where the bridge "falls" you back into the maze

**Content (older)**
- [x] Chapter 2 – The Swiss Maze (7 cheese, 3 lock rooms, plank pit, portal vault with 6-digit code, boss-chase arena)
- [x] Chapter 3 – The Factory Depths (opening obstacle course, lockers, axe + plank walls, 2 key doors, 10 cheese, space finale in low gravity)
- [x] Chapters unlock in order; the secret can only be reached by playing

## Testing ✅
- [x] `npm run test:levels`: every chapter is completable, every pickup is reachable, no mouse can reach a spawn room (also runs in CI before deploy)
- [x] Headless browser playthrough (iPad viewport): walking, wall blocking, platform jump, goo & pit respawn, every key/door/keypad/plank/button/locker/axe/portal, all three exits, the secret ending, the space low-gravity jump, mouse catch & respawn, safe room, saves persisting after reload
- [x] Multi-touch: joystick + camera drag at the same time, jump, pause, menu taps
- [ ] Real-device check on the family iPad (frame rate, Safari quirks), after the first deploy
- [ ] Confirm the live GitHub Pages URL loads (needs Pages source = GitHub Actions)

## Notes on accuracy to the original
- Followed the published walkthrough structure: 3 chapters + a secret ending. Ch1: cheese, coloured keys, keypad code, plank, obstacle course, button. Ch2: holey maze, lock rooms, portal to a keypad room, portal that starts a boss chase. Ch3: opening obstacle course, drop to hallways, axe for plank walls, lockers, finale with a cheese in orbit. Secret: secret key, colour-changing lamp room, hole, locked door, teleporter, computer.
- Exact map layouts, codes and counts are **original** (not copied). Uncertain details were not invented as "original" mechanics.
- The drink collectible is an original "Fizzy Fromage Soda" (it does nothing except make you burp).

**Chapters 2 & 3 rebuilt from published walkthroughs (12 Dec 2026)**
- [x] Ch2: every element of the walkthrough (see README); boss-chase rats chase immediately with a head start; 30 s maze wall
- [x] Ch3: all 15 cheese in the walkthrough order, keycards, computer key + hold-to-hack, toolbox repair, axe, fire extinguisher, rafters, count wall, end-game teleport, cheese hallway, glowing door, orbit
- [x] New mechanics: keycards (not used up), lever, glass window, jumpable gaps, multi-item lockers, computers, fire, scripted hallway, flag doors
- [x] Tests: solver + browser playthroughs for all three chapters (Ch1 54 checks, Ch2/3 74 checks)
- Assumptions: no map image was available for Ch2/Ch3, so room positions follow the walkthrough directions; Ch2 guide doesn't say where the Blue/Red keys are (placed in the plank room / end of the boss chase) or where two cheeses are (plank room, end of the chase); Ch3 computer 2's effect isn't stated (it powers the broken computer next to it)
- Mouse redesigned: simple low-poly brown field mouse, gentle catch by default

**Garden Grove (12 Dec 2026)**
- [x] Second Little Worlds game: seed/sell/gear stalls, 19 crops, multi-harvest, weights, 5-minute restocks, weather + mutations, lightning, sprinklers, watering can, eggs & pets, bigger gardens
- [x] Offline growth from timestamps + welcome-back summary; IndexedDB autosave every 10 s and on hide
- [x] Tested: buy/plant/grow/harvest/sell loop, 2-hour offline growth, wet/frozen/shocked mutations, value formula, gear, egg hatch, save across reload (28 checks)

**Garden Grove update (12 Dec 2026)**
- [x] Easier coins: daily gift chest with streaks, shiny coin pickups, golden/rainbow butterflies, rotating quests, better starter crop prices, +500 thank-you gift for existing gardens
- [x] Bigger garden: 8×5 beds, start with 4, up to 8; old saves upgraded automatically (plants keep their spots)

## Next
- [ ] Trace Ch2/Ch3 corridors if community map images become available

## Ideas
- [ ] Sound/music polish, mouse growl variations
- [ ] Mini-map (optional, grown-ups toggle)
- [ ] More Little Worlds games in the hub
- [ ] Optional colour-blind friendly key shapes

## Garden Grove — family multiplayer (2026-12-12)
- `src/net/net.js`: private rooms by 4-digit code over PeerJS (WebRTC data channels). Host relays messages and gives out garden slots (max 4 players). Heartbeat every 4 s; anyone silent for 15 s is dropped. Explicit `bye` on leave and page close. `?net=local` switches to a BroadcastChannel transport for automated tests.
- `src/garden/neighbor.js`: draws a neighbour's plot (fence, beds, name sign, plants and fruit growing from their snapshot, clock skew corrected) 64 units to the side per slot, plus their avatar with name tag and emote bubble.
- Messages: `pose` (8/s), `garden` snapshot (on join and after every save, debounced), `emote`, `water` (owner applies the boost). No free-text chat exists anywhere.
- Visitors can only water; harvesting, planting and digging only work in your own beds.
- Pause menu has the Play together panel (name, host, join, player list, leave). Emote bar and room badge appear while connected.
- Test: `tests/mptest.mjs` — 9 checks (host/join, side-by-side placement, seeing plants and walking, watering, emotes, no harvesting a neighbour's crops, leaving, wrong code).
- Not available in the claude.ai artifact copy (sandbox blocks network); works on GitHub Pages.

## Pawprint Clinic (2026-12-12)
- Files: `src/clinic/data.js` (species, pretenders, symptoms/items, rooms, tells, upgrades, uniforms, `shiftConfig`), `src/clinic/models.js` (plain low-poly animals with dot eyes only, beds, shelves, desk, gate, cocoa machine, chart), `src/clinic/clinic.js` (ClinicGame, kind 'clinic').
- Save key `clinic`: next shift, coins, stars per shift, upgrades, uniforms. A shift isn't saved mid-way; quitting restarts it.
- Photo/camera pictures are rendered into a 256×256 render target and shown in the desk panel; pretenders with the 'photo'/'camera' tell reveal their true animal there.
- Desk camera assist: when standing at the desk with a patient at the window, the camera turns to face the window (any manual look pauses it for 2.5 s).
- Mini-games are HTML overlays (`#cmini`) that pause the shift; "Do it later" closes them without penalty.
- Gentle rules: no deaths, no chasing monsters. Mistakes count as "little mix-ups" and only affect stars.
- Test: `tests/clinictest.mjs` — 18 checks (desk, check-in, walking to rooms, scan, wrong/right item, shelves, turning away pretenders, photo/camera, shooing, all 3 mini-games, cocoa, shift end + save, shop, reload, shift-2 unlocks).

## How Clouds Work (2026-12-13, first called Storm Maker)
- `src/storm/storm.js`: StormGame (kind 'storm') draws on its own full-screen 2D canvas (`#storm`) over an empty 3D scene; the joystick HUD is hidden. Pointer events only; big buttons.
- Parent decisions: no voice lines or recordings; no lightning tower or bolts near buildings (clouds over land flash from the inside, bolts only far out over the sea); stepping stones instead of counting; calm avatar reactions; simple captions + story chips explain each step; the child controls when a full cloud flashes, slow motion, loudness, earmuffs and words on/off.
- Captions are queued (`caption(text, chip, now)`) so each sentence stays up long enough to read (longer in slow motion).
- Beat mode: 8-step loop (0.32 s/step, 0.5 s in slow), live taps are quantised to the current/next stone, max 3 sounds per stone. Drum sounds are synthesised.
- Thunder is synthesised (filtered noise): volume and brightness depend on distance × loudness choice; walls ×0.6 and earmuffs ×0.4 plus a lower filter.
- Avatar and cat are plain (dot eyes only). Nothing is saved; it's free play.
- Test: `tests/stormtest.mjs` — 17 checks.

## Paint Pals (2026-12-21)
- `src/paint/gen.js`: seeded maze generator (depth-first maze → colour doors spaced along the start→exit path → regions; loops only inside a region so doors can't be bypassed; bucket i in region i; brushes in dead ends; Smudge starts behind the first door; ~28% of walls next to floor painted with a colour you can hold there). `checkLevel` proves every level is finishable; `scripts/check-paint.mjs` checks all 40.
- `src/paint/paint.js`: PaintGame (kind 'paint'). Instanced walls per colour (grey until you first pick up that colour). Doors slide into the floor. Hiding = holding a colour, moving slowly, within 1.4 of a wall of that colour. Smudge: wander/chase with grid BFS + line of sight (9 tiles), loses you when hidden; catch = splat back to last bucket with 2.5 s grace.
- Save key `paint`: { unlocked, stars }.
- Test: `tests/painttest.mjs` — 10 checks (level picker, door hint, bucket + wall colour, door opens, hiding, chase + splat, brushes, exit win + unlock, save after reload, level 14).
- 2026-12-21 update: chapters (Cheddar Chase style). `CHAPTERS` in gen.js define name/theme/size/rooms/gates (colour or tool)/brushes/smudges/speed/story; `makeChapter(id)` tries seeds from the chapter seed until `checkLevel` passes (tools included) and caches it. `buildMaze` is shared with the bonus mazes (`makeLevel`). Tool doors 'K','W','X','T'; ':' = safe start tile (Smudge path-finding treats it as a wall; no catch there). Themes add decorations that recolour when that colour is owned. Save: paint.chapters[id] = { done, stars }. Test: `tests/painttest2.mjs` — 14 checks (menu locks, story card, safe spot, every gate of chapter 1 in order, tool hint, brushes, win + unlock, chapters 2–3 build, bonus mazes).
- 2026-12-21 (later): Cheddar Chase-style view — WALL_H 6, camera close behind (dist 9, pitch 0.35) with the same wall-avoiding camera and ceiling clamp; heartbeat + vignette while chased. Smudge is a bold black stick figure (`makeStickman`: hollow-look head with a back-face rim, hip-widening body, knees, round fists, wedge feet; scaled 1.2). Hidden players can't be splatted even on contact. Chapter 4 "Smudge's Cloud Castle" (castle theme, battlements). Tests: painttest2 now 16 checks incl. the hidden-contact check.
- 2026-12-21 (latest): back to the overhead maze view (WALL_H 2.6, camera pitch 0.9 / dist 19) at the parent's request; hiding still fully protects; Smudge stays the bold black stick figure.

## Sky Islands (2026-12-21)
- `src/flight/data.js`: world (26 km), islands, airports (runway heading/length/elevation), aircraft params (stall, vmax, thrust, pitch/roll rates, rotate speed, min runway), liveries, `fits()`, analytic `terrainHeight()` shared by mesh and physics (airports flattened).
- `src/flight/models.js`: ocean, vertex-coloured terrain (220×220), runways with canvas markings, taxiways, aprons, terminals, towers, hangars, town, lighthouse, heliport, seaplane dock, instanced palms, clouds, volcano smoke; procedural aircraft per shape (highwing, float, jet2, jet4, cargo, biplane, heli) with livery colours, retractable gear group, spinning props/rotors.
- `src/flight/flight.js`: FlightGame (kind 'flight'). Planes: thrust − drag(v²) + lift capped at 1.12 g (so the plane goes where the nose points), keel damping, bank-to-turn, stall nose-drop, ground steering/rotation/brakes/reverse, alt hold. Helicopter: collective = throttle (0.5 hovers), stick tilts. Touchdown checks sink rate, bank, pitch, gear and surface; landing rating + logbook. Chase/cockpit/free cameras; engine sound; minimap.
- Save key `flight`: logbook. Test: `tests/flighttest.mjs` — 13 checks.

### Sky Islands aircraft (Dec 2026 overhaul)
All 9 aircraft have been rebuilt as original custom-mesh models with real-world proportions: airfoil wings with moving control surfaces, hollow-intake engines with spinning fans, animated retracting gear, PBR materials, sky reflections, baked AO and original airline liveries. See FLEET_CHECKLIST.md. QC viewer: `tools/craft.html?id=twinjet`.
The tests also caught and fixed two older physics bugs: the bank-leveling sign, which flipped seaplanes on waves, and the seaplane lift-off hand-off.
