# Art Direction Trials — Studio Brief

This document defines the shared rules, constraints, creative briefs, and deliverables for the three independent visual development teams competing in **The Art Direction Trials**.

## Required Reading (read before coding)

- [fixture/README.md](fixture/README.md) — shared neighborhood geography, scale rules, architectural families, lifecycle states
- [fixture/siteplan.png](fixture/siteplan.png) — top-down site plan showing continuous roads, parcels, footprints, landscape, people
- [fixture/specimen-contract.md](fixture/specimen-contract.md) — required `window.__TRIAL__` API and URL query parameters
- [Vision](../../simwhere-docs/handbook/vision/index.mdx) — what we are making and why (non-negotiable principles)
- [Art direction](../../simwhere-docs/handbook/art-direction/index.mdx) — existing art direction and evaluation criteria (§10)

## Ownership & Isolation Rules (hard rules)

- **Write ONLY inside your assigned directory** (`experiments/art-trials/studio-a/`, `studio-b/`, or `studio-c/`).
- **NEVER edit** `fixture/`, `tools/`, `reference/`, `web/`, `docs/`, `experiments/visual-studies/`, `AGENTS.md`, `README.md`, or another studio's directory.
- **Do NOT run `vite build`** — concurrent builds collide in `dist/`. Use your assigned dev server port (`5181` for A, `5182` for B, `5183` for C) with `TRIAL_ID=a|b|c`:
  ```bash
  cd experiments/art-trials
  TRIAL_ID=a ../../web/node_modules/.bin/vite --port 5181 --strictPort
  ```
- If you find a bug or issue in `fixture/` or `tools/`, **report it in your message back** instead of editing shared files.
- **Invariant I11:** Every rendered person, vehicle, and lit window must correspond deterministically to fixture data (`people`, `vehicles`, `state`, `litAtNight`). Decorative details (plants, fences, props, weathering) must derive deterministically from fixture properties (`seed`, `family`, `state`, `gardenMaturity`, `overgrowth`, `condition`). Do NOT invent extra people, motor vehicles, or unrelated sim objects.
- **UI Gate (`AGENTS.md` §7):** "The city is the interface." No persistent chrome beyond a tiny time control (slider or `N` key) and a small selection label/card shown when a building is clicked.

## Budget & Constraints

- **Source limit:** ≤ 3,500 hand-written source lines inside `studio-x/src/` (`wc -l`).
- **Dependencies:** No new npm dependencies (`three`, `vite`, TypeScript, Canvas2D, WebGL2 are already available via the shared `node_modules`).
- **Image generation:** ≤ 20 `image-generator` calls total per studio. Log EVERY call with its prompt and post-processing in `studio-x/ASSET_LOG.md`. Concept art may be saved under `studio-x/concept/`, but concept art is NOT the deliverable.
- **Asset payload:** ≤ 20 MB total assets under `studio-x/` (excluding captured `shots/`).
- **Scope:** One working specimen page (`studio-x/index.html` + `src/`). Do not implement simulation logic, production asset pipelines, or unrelated gameplay features.
- **Refinement cap:** After your first full self-capture (`node tools/capture.mjs`), perform at most **2 refinement passes**, then stop.

## Required Interactive Controls

- Pan and zoom appropriate to the medium (optional rotation).
- Click-select buildings (displays minimal label with id, household/name, family, state, signature).
- Day/night transition (tiny slider or `N` key, plus URL `time` param).
- Full `window.__TRIAL__` implementation and URL params per [fixture/specimen-contract.md](fixture/specimen-contract.md), including `tile=N` for scale/perf testing (may look plain).

---

## Shared Sections (verbatim from the Creative Director brief)

### 3. Explore how buildings tell stories

Every studio must demonstrate how its visual language represents the same property through four states:

1. Newly constructed.
2. Established and inhabited.
3. Expanded or improved.
4. Vacant and deteriorating.

Preserve recognizable architectural identity across these states.

A house should feel like the same house throughout its history.

Explore how extensions, gardens, materials, maintenance, vegetation, lighting and other visible details communicate changes in the underlying simulation.

Do not merely swap between unrelated building models or use arbitrary status colors.

The city itself is our primary interface. Its appearance must communicate meaningful information.

### 4. Establish scale and infrastructure

Each experiment must demonstrate:

- A coherent scale relationship among people, buildings, roads and vegetation.
- Continuous roads and properly resolved intersections.
- Buildings oriented toward their access roads.
- Recognizable entrances and property boundaries.
- Clear distinctions between public and private space.
- A legible neighborhood composition.

Consider how the same visual principles would scale from a rural hamlet to a dense metropolitan neighborhood.

Do not build the metropolis yet.

### 5. Produce working specimens

Concept art may be generated using available image-generation tools, but concept art is not the deliverable.

Each studio must implement a small working rendering specimen that can be inspected in the browser.

Support camera navigation appropriate to the medium, building selection and a representative day/night transition.

Reuse existing presentation infrastructure where practical. Do not force every experiment to use an identical renderer if doing so undermines its visual philosophy.

Keep the experiments isolated and lightweight.

Do not implement simulation logic, production asset pipelines or unrelated gameplay features.

---

## Studio Briefs (verbatim)

### Studio A — The lost future of SimCity

Imagine the visual language of SimCity 4 had continued evolving for another twenty years.

Create a modern interpretation of detailed isometric city-building artwork.

Explore 2.5D rendering, pre-rendered assets, orthographic 3D or a hybrid approach.

Prioritize:

- Rich architectural detail.
- Believable proportions.
- Distinct property boundaries.
- Carefully composed building facades.
- Recognizable architectural families.
- Gardens, fences, paths and driveways.
- Exceptional readability at city-building distances.
- Visual richness without photorealism.

The result should evoke the pleasure of discovering an extraordinarily detailed illustrated city.

Do not reproduce copyrighted game assets.

**Studio A technical note:** Pre-baking sprites (either offline via Playwright scripts in `studio-a/tools/` or at load time via render-to-texture) is allowed. Document the asset production cost per new building variant in your README.

### Studio B — The living architectural model

Imagine an accomplished architectural model maker collaborated with the creators of a contemporary cozy construction game.

Create an original stylized 3D world that feels handcrafted, inhabited and alive.

Prioritize:

- Beautiful architectural geometry.
- Natural variation within coherent building families.
- Convincing materials and proportions.
- Subtle imperfections.
- Organic landscaping.
- Atmospheric lighting.
- Expressive but restrained animation.
- A world that rewards closer inspection.

Avoid generic low-poly asset-pack aesthetics, oversized spherical trees and toy-like game pieces.

The world should feel miniature because of its intimacy and craftsmanship, not because everything resembles a plastic toy.

### Studio C — Pixel art without nostalgia as a crutch

Imagine a modern city-building game that treats pixel art as a sophisticated artistic medium rather than a technological limitation.

Create a contemporary isometric pixel-art interpretation of the neighborhood.

Explore:

- Deliberate pixel density.
- Expressive architectural silhouettes.
- Carefully constructed palettes.
- Readable infrastructure.
- Layered environmental detail.
- Animated inhabitants and environmental elements.
- Modern lighting techniques compatible with the medium.
- Efficient asset variation.

The result should feel contemporary, intentional and premium.

Do not simply imitate SimCity 2000 or apply a pixelation filter to the existing renderer.

**Studio C technical note:** A runtime pixelation or down-sample shader over a 3D scene does NOT satisfy the brief. 3D-assisted authoring is acceptable only if the final sprites are pixel-clean, palette-constrained, and hand-directed. Pixel scale must be integer.

---

## Deliverables (each studio)

1. `studio-x/index.html` and `studio-x/src/` (must typecheck cleanly: `../../web/node_modules/.bin/tsc -p studio-x/tsconfig.json`).
2. Self-captures in `studio-x/shots/` via:
   ```bash
   node tools/capture.mjs --target <a|b|c> --url http://127.0.0.1:<5181|5182|5183>/studio-<a|b|c> --out studio-<a|b|c>/shots
   ```
   Inspect your own captured PNGs with `read_file` before finishing.
3. `studio-x/README.md` in spike format (**Question**, **Method**, **Result**, **What it does not prove**), plus:
   - Visual philosophy
   - How buildings tell stories across the 4 states (R05)
   - Scale and infrastructure approach
   - Hamlet → metropolis scaling argument
   - Asset pipeline with an **estimate** (explicitly labelled as an estimate) of person-hours / agent-hours per new building variant and per new architectural family
   - What didn't work
   - Uncertainties
4. If any `image-generator` calls were used, `studio-x/ASSET_LOG.md` documenting each call (prompt, output file, post-processing).
