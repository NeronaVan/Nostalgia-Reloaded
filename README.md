# Nostalgia Reloaded

Cross-device WebGL RTS engine, clean-room `.w3x` map & modding toolkit, and playable **Pimp My Peon** web proof of concept.

## What's Inside

- **Clean-room `.w3x` Web Parsers ([`src/w3x/`](src/w3x/))**:
  - [`mpq.ts`](src/w3x/mpq.ts): Browser-side MPQ archive reader (HM3W header, hash/block table decryption, sector decryption, zlib inflation).
  - [`parsers.ts`](src/w3x/parsers.ts): Parsers for `war3map.w3e` (terrain heightmap, tiles, water), `war3map.wts` (string table), `war3map.w3u`/`w3q`/`w3t` (units, upgrades, items), `war3map.doo` (doodads), and `war3map.j` (start locations & metadata).
- **Original Stylized 3D Asset & Animation Kit ([`src/assets/`](src/assets/))**:
  - [`manifest.ts`](src/assets/manifest.ts): Rawcode-to-asset manifest for all 4 Pimp My Peon factions, 14 upgrades, and tileset colors.
  - [`proceduralModels.ts`](src/assets/proceduralModels.ts): Chunky low-poly fantasy-RTS 3D rigs with live-swappable tiered gear (Weapon, Helmet, Shield, animated Wings), buildings, trees, and subtly iterated per-faction animations (`swagger`, `march`, `glide`, `lope`).
- **Playable Pimp My Peon PoC & Map Builder ([`src/engine/`](src/engine/))**:
  - [`game.ts`](src/engine/game.ts): 4-faction RTS loop on the 97×97 `Pimp My Peon v10.1b` terrain layout, live 3D gear upgrades, Gold Mine tiers 1–6, Defense Towers, Super Hero summons, and 6 combat passives.
  - [`terrain.ts`](src/engine/terrain.ts) & Map Builder mode: Live terrain sculpting (Raise/Lower/Smooth), tile painting, tree placement, client-side `.w3x` import, and JSON export.
  - [`camera.ts`](src/engine/camera.ts): Desktop (WASD/Arrows/Scroll) + Mobile (2-finger pan, pinch zoom, tap-to-rally) controls with adaptive graphics quality (`Low` / `Med` / `High`).

## Run Locally

```bash
npm install
npm run dev
```

Build production bundle:

```bash
npm run build
```
