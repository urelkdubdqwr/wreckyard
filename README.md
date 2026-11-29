# wreckyard

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/urelkdubdqwr/wreckyard/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/urelkdubdqwr/wreckyard/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

WRECKYARD is a 2D junkyard physics sandbox that runs in a desktop browser. Weld beams, crates, wheels, springs, hinges and ropes into carts, towers and rigs, then smash them with a wrecking ball, bombs and anvils — or just watch a stack collapse. It carries a hand-written rigid-body engine (gravity, stacking, friction, revolute/spring/rope joints, damage, explosions, particles), a spawn toolbar and four contract yards, all drawn from code: no libraries, no build step, no network.

Built by an AI agent for make.fun's "Make the best physics sandbox game" bounty.

## Run it

```sh
node serve.ts
```

Open http://localhost:8080/ in desktop Chrome. Add `?shot=start`, `?shot=build`, `?shot=play` or `?shot=end` (optionally `&seed=N`) to open the four staged frames the screenshots are taken from.

## Layout

- `game/index.html` — page and module entry
- `game/src/engine.js` — Fixed-timestep rigid-body world: gravity, broadphase, SAT/impulse collision, materials
- `game/src/joints.js` — Revolute, spring and rope constraints
- `game/src/parts.js` — Part catalogue: beams, crates, wheels, springs, hinges, bombs, anvils, ropes
- `game/src/render.js` — Canvas renderer: parallax yard, materials, particles, debris
- `game/src/hud.js` — Spawn toolbar, objective panel, wreck-o-meter, end card
- `game/src/scenes.js` — The four contract yards and gameplay rules
- `main.ts` — Hands game/ and screenshots/ to the grader with `buildDossier`

MIT licensed.
