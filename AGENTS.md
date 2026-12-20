# AGENTS.md: Instructions for development agents

This repository is built by several AI agents (primarily Antigravity and Grok Build, with GPT for periodic design and architecture review) working with human owners. This file is binding for all of them.

## 1. Read before you work

Project docs live in the Astro site at `simwhere-docs/`. Read the MDX sources under `simwhere-docs/handbook/`. Preview the site with `npm run dev` from that directory.

1. `simwhere-docs/handbook/vision/index.mdx`: what we're making and why. The principles are non-negotiable.
2. The doc for your area (`experience/game-design.mdx`, `world/model.mdx`, `architecture/index.mdx`, `art-direction/index.mdx`).
3. `simwhere-docs/handbook/roadmap/index.mdx`: the current milestone and its acceptance criteria.

If your task seems to conflict with a doc, **stop and raise it** (§6). Don't resolve it silently in code.

## 2. Architectural boundaries (hard rules)

| Area | Path | May depend on | Must never |
|---|---|---|---|
| Simulation | `crates/sim` | std, small pure crates (serde, rand_pcg...) | Do IO, read clocks/env, use floats in state, know about rendering, use LLMs |
| Contract | `crates/sim-wasm`, `web/src/bridge` | sim, wasm-bindgen | Contain game rules |
| Headless runner | `crates/sim-cli` | sim | Contain game rules |
| Render | `web/src/render` | three, bridge types | Mutate sim state or decide outcomes; show anything without a sim counterpart (I11) |
| Interface | `web/src/ui` | vue, bridge | Add persistent chrome without director approval |
| Input | `web/src/input` | bridge | Change state except by emitting Commands |
| Platform | `web/src/platform`, `desktop/` | Tauri APIs | Contain game logic. Platform-specific code stays here and stays minimal |

Agency rules (see the simulation model §5):
- The player issues **commands** that change *conditions* (public realm, world). Inhabitants make **decisions** in the sim step. A steward command must never write household, person or business state.
- Sandbox commands live in a separate enum, are logged, and set `sandbox_used`. Interventions must record the `StewardIntervention` factor.

Determinism rules: ordered storage by ID, all randomness from World's RNG, systems run in the fixed order in the simulation model §4, integer/fixed-point math. Any change that alters replay hashes must say so explicitly and update the golden files *in the same change*, with a reason.

## 3. Ownership

| Domain | Owner role | Typical agent |
|---|---|---|
| Design docs (`simwhere-docs/`) | Game director (human owners + director agent) | Changes by proposal only |
| Simulation & contract | Simulation engineer | Grok Build or Antigravity |
| Render, art, interface, input | Visual game developer | Antigravity (visually capable) |
| Platform & build | Either, by assignment | — |
| Review | Reviewer | GPT, writing to `simwhere-docs/handbook/decisions/reviews/` |

A work package names its owner. Agents don't edit outside their package's paths unless the package says so. **Contract changes** (`sim-wasm` + `bridge`) touch both sides in one package, and the package description must say so.

## 4. Work packages

- **Small and independently verifiable:** ideally a day or less of agent work, one observable outcome.
- Every package states: goal, paths touched, acceptance demonstration, and doc sections it relies on.
- **Demonstrate, don't report.** Finish with evidence:
  - Simulation: a `sim-cli` run (command and output excerpt), tests passing, replay hashes.
  - Visual: screenshots or a short recording at specified times and zooms, plus an FPS measurement.
  - Both: what you tried that *didn't* work, and what remains uncertain.
- A feature checklist without a demonstration doesn't count as done.

## 5. Engineering expectations

- Prefer the simplest thing that meets the acceptance criteria. No frameworks, plugin systems, ECS crates or generic abstractions until two concrete uses need them.
- Tuning values (weights, thresholds, rates) go in data files, not scattered constants.
- Tests: unit tests next to code; invariants as property tests; golden replays in `tests/replays/`. Sim behaviour must be checkable without a renderer.
- Spikes go in `experiments/<name>/` with a README: question, method, result, what it does *not* prove. Spikes never become production code by accident.
- Keep dependencies few and well-maintained. Justify each new one in the PR/commit description.
- Original work only. No copied assets, names, UI or code from existing games.

## 6. Changing decisions

Docs mark statements as **Decided**, *Hypothesis* or *Open*.
- To change a **Decided** item: write a short proposal (`simwhere-docs/handbook/decisions/proposals/YYYY-MM-DD-topic.mdx`: context, proposal, consequences) and get director approval before implementing.
- Validating a *Hypothesis* (with evidence) or proposing an answer to an *Open* question is welcome. Update the doc with the evidence in the same change.
- Reviews (`simwhere-docs/handbook/decisions/reviews/`) are advisory. The director records the resolution in the relevant doc.

## 7. UI review gate ("the city is the interface")

Before adding any on-screen element, answer: can this be shown *on the miniature* instead (light, motion, signage, a figure's behaviour)? Does it respect the player's attention? Does it appear only when relevant? If an element fails, it needs director approval.

## 8. Definition of done (any package)

- Acceptance demonstration supplied.
- Tests pass natively and (for sim changes) under WASM.
- No boundary or agency rule violated.
- Docs updated if behaviour, contract or decisions changed.
