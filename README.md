# EMBERFALL — Survive the Long Night

An original 2D top-down survival game for the make.fun bounty
"Make the best survival game". No libraries, no network, no downloads:
every pixel is drawn in code and every sound is a WebAudio oscillator.

## How to play

Serve the `game/` folder with any static server, then open
`game/index.html` in a desktop browser:

```sh
node serve.ts
# or: python3 -m http.server --directory game 8080
```

Then open http://localhost:8080 (or open `game/index.html` directly).

- **WASD / arrows** — move (hold Shift to sprint)
- **Click or E** — gather a tree / rock / bush / flint, or fight a wolf
- **1–8** — select a hotbar slot; **E** eats food or lights a torch
- **C** — crafting panel (campfire, torch, axe, pick, shelter, meals)
- **Space** — dodge roll
- **P / Esc** — pause; **R** — restart after game over

## The loop

Gather wood, stone, berries and flint by day. Craft a campfire before
dusk — it gives light, warmth, and cooks food. Wolves hunt at night:
they fear firelight and drop meat when beaten. Hunger drains faster at
night, warmth drains in rain and darkness. Survive as many days as you
can; your score grows with every gather, craft, wolf beaten and dawn
survived.

## Files

- `game/src/config.js` — all tunables
- `game/src/random.js` — deterministic seeded RNG
- `game/src/world.js` — island generation, nodes, wolves, structures
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — WebAudio synth effects
- `game/src/render.js` — all drawing: world, light, HUD, screens
- `game/src/main.js` — game loop and rules
- `game/src/style.css` — page chrome

The seed shown on the title screen (`20261130`) rebuilds the same
island every run.
