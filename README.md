# PLC playground: frontend

Angular 21 app for the PLC cabinet builder. Start the backend first, then:

```bash
npm install
npm start        # http://localhost:4200, /api is proxied to http://localhost:3000 (proxy.conf.json)
npm test         # vitest unit tests
```

## Layout

- `src/app/login` – log in / create account.
- `src/app/game/game.component.*` – page markup and the host that loads the catalog, saves and
  progress from the API and saves changes back (debounced, in order, with a keepalive flush on unload).
- `src/app/game/engine/` – the game, ported from the original single-file `plc-cabinet-builder.html`:
  - `drawing.ts` – SVG for every part.
  - `parts.ts` – part geometry, terminals, internal links.
  - `plc-compiler.ts` – typed compiler for the boolean PLC language (with tests).
  - `engine.ts` – build/wire/operate modes, snapping, wire routing, electrical simulation, tanks and
    pumps, connection check, missions and examples. Kept close to the original (and untyped, `@ts-nocheck`)
    so behaviour matches it; its contract with Angular is `types.ts`.
- `src/app/game/engine/layout.ts`, `cabinet-svg.ts` – wire and pipe paths shared with the engine, and a still picture
  of a saved build.
- `src/app/skills` – a player's skills page: `/skills` to edit it, `/skills/<username>` to share it. A shown workspace
  opens in a window that runs the engine with `view: true`: operating only, with no editing controls.
- `src/app/game/workbench.component.*` – the working area shared by the game and the debugging missions.
- `src/app/missions` – debugging missions made by players: `/missions` lists them, `/missions/new` makes one from a copy of any
  working workspace, `/missions/<id>` repairs one. The engine runs with `debug`: burnt wires and broken parts, and a
  repair passes when the machine answers every button, sensor and tank level as the original does.
- `src/app/stats` – `/statistics`, the developer's page with visits, API calls and users; also reports each visit.
- `src/app/core` – API types and service, auth (JWT in localStorage, interceptor, guards), save queue.

Names, help text and mission briefs come from the backend catalog.
