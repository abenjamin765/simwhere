# Simwhere *(working title)*

**A living architectural miniature. You make room, and a place grows into it.**

Simwhere is a city-building game for the browser and desktop (macOS, Windows, Linux). It imagines what the original city builders might have made if they had spent thirty years perfecting the *experience* instead of chasing realism and feature count.

You play an **unseen, enduring steward**. You lay roads, designate land and build public places. Named households decide for themselves whether to come, stay, work, open a corner bakery or leave, and every one of those decisions can be inspected and explained. Over time your hamlet may become a town, then a city with centuries of history. The city belongs to its inhabitants. You shape the conditions they live in.

## Status

**M0 Foundations: design complete, awaiting formal director acceptance.** An M1 visual diorama exists in `web/`, with screenshots, a recording, and Chrome / M1 Max FPS evidence. Other M1 environments remain untested. `crates/` is absent, so the M1 simulation track has not started. M1 is not accepted.

## Documents (authoritative)

Project docs live in the Astro site at [`simwhere-docs/`](simwhere-docs/). MDX sources are under `simwhere-docs/handbook/`. Preview with `npm run dev` from `simwhere-docs/`.

| Doc | Purpose |
|---|---|
| [Vision](simwhere-docs/handbook/vision/index.mdx) | Experience, player role, differentiation, principles |
| [Game design](simwhere-docs/handbook/experience/game-design.mdx) | Core loop, player reach, discovery, the first playable and its first ten minutes |
| [Simulation model](simwhere-docs/handbook/world/model.mdx) | Simulation objects, behaviours, state ownership, invariants |
| [Architecture](simwhere-docs/handbook/architecture/index.mdx) | Technical architecture, alternatives, contract, validation plan |
| [Art direction](simwhere-docs/handbook/art-direction/index.mdx) | Visual philosophy and evaluation criteria |
| [Roadmap](simwhere-docs/handbook/roadmap/index.mdx) | Milestones with observable acceptance criteria |
| [AGENTS.md](AGENTS.md) | Rules, ownership boundaries and workflow for development agents |

## Technical direction (summary)

- **Simulation:** pure, deterministic Rust library (`crates/sim`), integer/fixed-point math, seeded RNG, command-driven, testable headless via `crates/sim-cli`.
- **Browser:** sim compiled to WebAssembly and run in a Web Worker. Presentation in TypeScript with Three.js (WebGL2) and Vue for small DOM overlays.
- **Desktop:** Tauri wraps the same web build. Electron is the fallback if webview validation fails.
- **Persistence:** versioned binary snapshots, stored in IndexedDB (web) or files (desktop).
- **Fully offline.** No server, no accounts, no LLMs in simulation decisions.

See [Architecture](simwhere-docs/handbook/architecture/index.mdx) for the tradeoffs.

## Repository layout (target)

```
crates/sim/  crates/sim-wasm/  crates/sim-cli/   simulation, contract, headless runner
web/                                             TypeScript app (render, ui, input, bridge, platform)
desktop/                                         Tauri shell
tests/replays/                                   golden deterministic replays
experiments/                                     isolated spikes, each documented
simwhere-docs/                                   Astro documentation site
```

## Originality

All code, art, names and creative expression are original. We admire SimCity 2000/4, Townscaper, The Sims and Civilization, but we do not copy their assets, UI or branding. "Simwhere" is a placeholder title.
