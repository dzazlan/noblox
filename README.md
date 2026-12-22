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
| 2 – The Emmental Maze | Built from the published walkthrough | No safe zone. L-shaped spawn hallway with a walled corner room and a window to a secret room; ladder over the wall + lever into the maze; ventilation zone with the secret passage portal (Yellow Key + cheese, red flash); Broken Road with jumpable gaps (Green Key); yellow lock room = wooden plank room (Blue Key, drop down); green lock room portal → **boss chase** with rats behind you (Red Key); blue lock room **jump map** whose button opens the spawn walled room; that room's button opens the maze walled room **for 30 seconds**; red lock room in an A-shaped corridor (cheese in front) → keypad room scare → iron door **129734**; 7 cheese, exit |
| 3 – The Office Labyrinth | Built from the published walkthrough | 15 cheese. Cheese obstacle course → drop into the hallway; hole in the wall → code door **1734** → **Blue Card**; office; orange/blue keycard doors; **Computer Key** and computers you hold to hack until the screen turns green; broken computer fixed with a **toolbox**; lockers (board, axe, toolbox, fire extinguisher, silver key); plank walls; pillar to the **rafters**; **fire** put out with the extinguisher; **cheese-count wall**; sent back to the start for the end game; **Red Card** door → final cheese → scripted **cheese hallway**; **glowing door** → **cheese in orbit** |

Chapters unlock in order. Like the original, the secret ending lives in Chapter 1 and only opens after you've escaped once.

Chapter 1's maze was traced from a community map image with `scripts/map-tools/digitize.py` (yellow corridors → tile grid, label gaps reconnected) and assembled with `build_ch1.py`; the walkthrough details come from the Cheese Escape Wiki (CC-BY-SA).

All levels, models, textures and sounds are original and generated in code. No files from any other game are used.

## Garden Grove 🌱

A cosy garden game inspired by Roblox garden games (our own version: own name, models and characters, no Robux, no stealing).

* Start with 100 coins and 4 big garden beds (40 spots each, up to 8 beds). Buy seeds at the **SEEDS** stall (new stock every 5 minutes; rare seeds appear rarely), plant them, harvest, and sell at the **SELL** stall.
* 19 crops from Common to Prismatic: carrots, strawberries, blueberries, tulips, tomatoes, daffodils, corn, watermelons, pumpkins, apples, bamboo, coconuts, cacti, dragon fruit, mangoes, grapes, mushrooms, peppers and a beanstalk. Single-harvest crops clear the bed; bushes and trees **keep fruiting**.
* **Mutations**: Gold ×20 and Rainbow ×50 (rare when fruit grows), Wet ×2 (rain), Chilled ×2 (snow), **Frozen ×10** (Wet + Chilled), **Shocked ×100** (lightning), Moonlit ×2 (night), Pollinated ×3 (bee pet). Value = base × (weight ÷ base weight)² × variant × (1 + Σ(mutation − 1)).
* **Weather** changes every few minutes: sunny, rain, thunderstorm, snow, moonlit night, and a rare rainbow.
* **Gear**: watering can, sprinkler, golden sprinkler, pet eggs (bunny, puppy, bee) and bigger gardens (up to 6 beds).
* **Easy coins for kids**: a daily 🎁 gift chest (bigger every day in a row), ✨ shiny coins to pick up, 🦋 golden butterflies to catch (rainbow ones give rare seeds) and ⭐ simple quests with coin rewards. Starter crops sell for more and grow faster.
* **Keeps growing while offline**: growth is based on real time, so plants grow while the iPad is off. You get a "welcome back" message when you return.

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

### 👨‍👩‍👧 Play together (Garden Grove)
Family-only multiplayer, so you can be each other's neighbours:
1. One person opens Garden Grove → ⏸ → types a name → **🏠 Host a room**. A 4-digit code appears.
2. The other opens Garden Grove on their own device → ⏸ → types the code → **Join**.
3. Your gardens sit side by side (up to 4). Walk over and visit, water each other's plants with the watering can (the owner gets a boost and a "💧 watered your…" message), and send waves with the emote buttons 👋 ❤️ 👍 😂 🌱.

Safety: there is no chat and no public list of rooms. Only someone who knows the code can join, and the room disappears when the host leaves. Visitors can't harvest or dig up your plants. Connections are peer-to-peer (WebRTC) using the free PeerJS cloud only to introduce the two devices; game data goes directly between them. Both devices need internet.

## 🐾 Pawprint Clinic
A cosy evening shift at an animal clinic — an original, kid-friendly take on the "anomaly hospital" idea, with nothing scary in it.
- **Front desk:** animals walk up to the window. Look closely: a costume zipper 🤐, sneakers 👟 or ears that don't match mean a sneaky pretender (a raccoon, fox or goose in a costume). From shift 2 a 📷 photo can show who they really are, and from shift 3 the 📺 security camera. ✅ Check in real patients and say 🚪 Not today! to pretenders.
- **Rooms:** 🔬 scan the patient, then bring the right item from the Supplies shelves (🤧→🍯, 🐾→🩹, 🥵→🧊, 😣→🧴, 🤢→🍵, 😟→🧸 — a chart on the wall shows it). A wrong item just gets a "not that one!".
- **Special rooms:** X-ray (copy the lights), Heart Room (tap hearts, skip rain clouds), Fix-it Room (use the tools in order). They unlock on shifts 2, 3 and 4.
- **Extras:** shoo out pretenders that sneak in, mop up puddles, find the lost kitten, help 🚑 ambulance patients (shift 4+) quickly for double coins, and drink ☕ cocoa when you get sleepy.
- **Between shifts:** stars, coins, a shop with upgrades (quick scanner, roller shoes, comfy chairs, big cocoa mug, lucky bell) and uniforms. Shifts keep going with a few more patients each time.

## ☁️ How Clouds Work (for little ones)
A gentle sandbox to help a young child feel comfortable with clouds, rain and thunder — by seeing how they work and being in control. Simple captions explain each step.
- **Everyday clouds (the water cycle):** over the sea, tiny bits of water float up (evaporation) and the cloud grows bigger and darker; when it's full it rains, then shrinks again. Rain makes the flowers grow. Rubbing a full cloud squeezes the rain out. Tap a cloud to turn it into a fish, plane, turtle, heart or bunny.
- **Clear message:** dark clouds and rain clouds are labelled "no thunder" and the captions say so every time — most clouds, even dark ones, never make thunder.
- **The storm cloud (optional, ⛈️ button):** looks like a normal cloud. Rub it to fill it with sparkles; it waits for a tap, then flashes **inside itself, up in the sky** (nothing ever comes down). Story chips ✨⚡💨〰️🏠 light up as the air puffs and the sound walks along the stepping stones to the cosy house, where the avatar sips cocoa or pets the cat.
- **Every storm passes:** after two flashes (or ~25 s) the storm cloud drifts away by itself, a rainbow shows, and the captions remind him storms go away quickly.
- **His controls:** 🐢 slow motion, 🔈/🔉/🔊 loudness, 🎧 earmuffs, 📖 words on/off, ⛈️ storm cloud on/off, ☁️ remove clouds, 🔄 start over, drag a cloud off the side to send it away, 🌈 clear sky.
- **🥁 Beat mode:** five drum clouds (Crackle, Rumble, BOOM, Rain, Ting sun) and 8 beat stones that loop whatever he taps.
- **Hold 🏠** to leave.

## 🎨 Paint Pals
An original, kid-friendly paint maze with story chapters like Cheddar Chase, an overhead maze view, tools and a gentle chaser. The world has lost its colours — paint it back!
- **4 chapters** (each unlocks the next): 🖼️ The Grey Gallery (3 colours + key, 6 brushes), 🖍️ The Crayon Factory (4 colours + sponge + toy hammer, 8 brushes), 🌈 Rainbow Tower (all 6 colours + key, scissors, sponge, 10 brushes, two Smudges), 🏰 Smudge's Cloud Castle (all colours + all four tools, 12 brushes, two Smudges). Each has a story card, its own look (gallery paintings, giant crayons, tower flags) that gets its colour back as you find paint.
- **Paint buckets 🪣** — pick one up to hold that colour; all walls of that colour come back. **Colour doors** open when you walk in with the same colour.
- **Tool doors** — 🔑 golden key → locked door, 🧽 sponge → grey goo wall, 🔨 toy hammer → cardboard boxes, ✂️ scissors → ribbon gate. Tools are kept.
- **Hide by colour 🫥** — stand still next to a wall of your colour and Smudge can't see you. The **green circle** at the start is a safe spot Smudge never enters.
- **Smudge 🩶** — a bold black stick figure with a blank round head who likes things grey. Hiding really works: while you're hidden it walks right past you. If it reaches you: a soft grey splat back to your last bucket; you keep your brushes.
- **Find every brush 🖌️**, then the **rainbow exit 🌈**. Stars for no splats.
- **🎲 Bonus mazes** — 40 extra generated mazes.

## ✈️ Sky Islands
An original island-hopping flight game in the spirit of Roblox flight sims (own islands, airports, aircraft designs and liveries).
- **6 airports**: Coral Bay International (2.8 km runway, town, tower — every aircraft), Palm Key, Lighthouse Point, Turtle Island Strip (small), Lagoon Seaplane Base (water only), Volcano Peak Heliport. Bigger aircraft only spawn where the runway is long enough.
- **Hangar** with categories (Airliners, Light, Cargo, Amphibious, Helicopters, Stunt), 7 aircraft and 6 liveries.
- **Controls** (iPad): stick = pitch/bank (easy banking that levels out when released; the stunt biplane rolls freely), throttle slider, 🔑 engine, ⚙️ gear, 🪶 flaps (0–2), 🛑 brake (hold), ↩️ reverse/pushback, 🅰️ altitude hold, ⬅️➡️ rudder, 🎥 chase/cockpit/free camera, 💨 smoke + colour (stunt). Stick direction can be flipped in the pause menu.
- **Landing ratings** by sink rate (⭐⭐⭐ butter), a **logbook** (landings, butter landings, airports visited, flights between airports) and a minimap.
- Gentle failures: wheels up, too hard, too steep, or a land plane in the water → a puff of smoke and back to the airport. No multiplayer or chat.

### Sky Islands aircraft (Dec 2026 overhaul)
All 9 aircraft have been rebuilt as original custom-mesh models with real-world proportions: airfoil wings with moving control surfaces, hollow-intake engines with spinning fans, animated retracting gear, PBR materials, sky reflections, baked AO and original airline liveries. See FLEET_CHECKLIST.md. QC viewer: `tools/craft.html?id=twinjet`.
The tests also caught and fixed two older physics bugs: the bank-leveling sign, which flipped seaplanes on waves, and the seaplane lift-off hand-off.
