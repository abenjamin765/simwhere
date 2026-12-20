# Art Direction Trials — Independent Review

> **Reviewer role:** Independent Art Reviewer (did not author Baseline, Studio A, Studio B, or Studio C).
> **Methodology:** Fresh production build (`vite build --config review/vite.review.config.ts`) served on `127.0.0.1:5190`, Baseline freshly captured from `127.0.0.1:5179`. **All 46 rendered screenshots** and **25% blurred squint tests** were inspected *blind* — and live interactivity (`N`, time slider, wheel zoom, drag pan, click-select, `hud=0`) was probed — **before** reading any studio `README.md`, `ASSET_LOG.md`, or `src/` file.
> **Artifacts:** [metrics-summary.json](metrics-summary.json) · [squint-grid.png](squint/squint-grid.png) · [shots/](shots/)

---

## Executive Summary & Ranking

| Rank | Specimen | Primary Strength | Primary Liability | Weighted Summary |
|---:|---|---|---|---:|
| **1** | **Studio B** — *The Living Architectural Model* | Best overall `ART_DIRECTION.md` alignment: oiled walnut strata plinth, warm terracotta vs. slate hierarchy, strongest `far-day` 25% squint read, rich inhabited craft (brick pots, beehives, spoked handcart). | Unbatched static meshes (`3,628` draw calls → `40.8 FPS` at `far` on M1 Max); flat oval leaf-card slices; `depthTest: false` selection brackets piercing roof; cropped plinth tips. | **7.74 / 10** |
| **2** | **Studio C** — *Pixel Art Without Nostalgia* | Genuine contemporary 2:1 dimetric charm, fastest steady-state runtime (`230.0 FPS` `far`, `1` draw call), best unobstructed `near-day` & R05 lifecycle framing, most expressive `vacant` moss/ivy decay. | **Occupied & `new` windows glow yellow at 12:00 noon**; 76%-continuous smooth lamp halos & radial vignette dilute pixel purity; diagonal zig-zag river chevrons; highest multi-angle asset-production cost. | **7.66 / 10** |
| **3** | **Studio A** — *The Lost Future of SimCity* | Rich drafted facade detail (quoins, shutters, stone terrace, bridge voussoirs, towering M01 mill), best yellowed overgrown `vacant` yard & `near-night` asphalt lamp sheen, smartest 3D metropolis LOD plan (`tile=4`: `166.5 FPS`). | Weakest `far-day` 25% squint (river vanishes into olive smudge); abruptly terminating river endcaps; spiky vertical leaf cards; dead-end road slabs on bare lime hills; `40.23 MB` texture footprint; `2,841` draw calls (`45.0 FPS` `far`). | **7.14 / 10** |
| **4** | **Baseline** — *M1 Diorama* | Strong dark-table plinth framing, crisp pure color-blocking on squint, fast (`294.0 FPS` / `507` dc even with `373k` tris), warm minimal UI card. | Stepped disjoint road tiles, identical red-roof cottages, peg-cone pawn figures, blobby sphere trees, flat blue river strip, no gardens/fences/parcels, no `vacant` state, 2 console 404 errors. | **6.14 / 10** |

> **Bottom line:** Scores between **Studio B (`7.74`)** and **Studio C (`7.66`)** are close (0.08 pt) *solely* because Studio C's static 1-draw-call blit crushes B's unmerged 3,628-draw-call scene on today's raw FPS measurement. **Strategically, Studio B is the clearest core direction for Simwhere:** its draw-call bottleneck is a straightforward static-mesh merge (Baseline already renders `2×` more triangles than B at `294 FPS`), whereas Studio C's multi-rotation pixel-art authoring burden, noon-lighting/water defects, and rigid 2:1 grid limits compound sharply as cities, seasons, and regional styles grow. See **Hybrid Opportunities** below for the specific wins worth borrowing from **A** and **C**.

---

## Criteria-by-Criteria Review (Reasoning First, Scores Secondary)

### 1. Visual Identity and Artistic Quality (25%)

- **Baseline** frames the world nicely on a beveled dark walnut plinth over a quiet void and ships a warm, understated cream inspector card (`near-select.png`). Beyond framing, it reads as an early geometric prototype: identical cream-and-red cottages, dark cabins that vanish at night, peg-cone pawn figures with white ball heads, smooth clustered olive spheres, bare grey-tan hilltops, a flat sky-blue water strip, and flat circular translucent night-glow stickers on lawns. **Score: 5.5**
- **Studio A** succeeds unmistakably at evoking *SimCity 4* evolved into a sunlit architectural illustration: stone corner quoins, paneled doors, recessed sash windows, blue louvered shutters, limestone south terrace, striped mowed lawns, two-arch dressed stone bridge with voussoirs, and a handsome 3-storey ashlar watermill (M01) with churning wheel wake. Its `near-night.png` asphalt sheen under warm amber streetlamps is the most believable street surface of the trials. **Defects holding it back:**
  1. **River terminates as an airbrushed smudge** inside grassy terrain at both SW and NE edges (`far-day.png`, `far-night.png`) instead of flowing past the valley edges (`terrain.ts` extends the water ribbon `±60 m`, but `distToRiver` clamps at the segment ends so the terrain endcap rises above `y = 0.08` and swallows the water).
  2. **Mill Road dead-ends** as flat truncated grey rectangles on bare, undifferentiated lime-green hills (`far-day.png`).
  3. **Severe leaf-card slicing** up close (`near-day.png`, `lifecycle-*.png`): vertically tilted flat quads intersect as sharp bright/dark green blades through oak and lime canopies.
  4. **Hard diagonal moonlight shadow cutoff** east of M01 in `far-night.png`, **pipe-like bright orange ridge cap** on clay roofs (`lifecycle-*.png`), and **uniform diagonal mowed stripes** across the rural Village Green `G01` that even peek through darkness. **Score: 7.4**
- **Studio B** is the most cohesive realization of `docs/ART_DIRECTION.md` §1 (*crafted, inhabited, legible*): oiled walnut plinth with crisp multi-layer geological strata and glassy resin river cross-section (`far-day.png`), rich terracotta pantile roofs contrasting against slate gables, brick gable chimneys with twin terracotta flue pots, oxidized copper downpipes, R04's beekeeper & WBC beehives, a spoked wooden handcart loaded with flour sacks on Mill Road (`near-day.png`), and cozy blue-night miniature lighting without sticker-like ground discs. **Defects holding it back:**
  1. **Flat oval dappled leaf-card discs** poke horizontally out of the Village Green oak and R05's fruit tree (`lifecycle-established-day.png`), exposing alpha-card construction.
  2. **Bottom, left, and top corners of the walnut plinth clip** tightly against the `far-*` viewport edges (Baseline leaves generous dark breathing room).
  3. **Faint pale circular haze/specular dots** appear on roads and grass at night (`near-night.png`, `lifecycle-vacant-night.png`) alongside a crisp bright cyan river surface that sits slightly uncomfortably inside `far-golden.png`'s warm shadows and has overly straight planar banks without reeds/pebbles.
  4. **Selection brackets (`depthTest: false`) pierce straight through R05's roof and oak canopy** (`near-select.png`, confirmed in `architecture.ts:438`). Faint shadow spill also hits the dark table void on `far-golden.png`. **Score: 8.2**
- **Studio C** delivers a genuinely contemporary, charming 2:1 dimetric pixel-art aesthetic — zero dated SimCity 2000 harshness, rich hue-shifted 5-step ramps, selective exterior darkening (`sel-out`), crisp stonework/timber/chimneys, lively crosswalk stone setts at X1, adorable pixel smoke wisps, and a warm parchment card matching pixel rhythm. **Defects holding it back:**
  1. **Noon-lit windows bug (critical):** `lighting.ts:71` keeps `em = 0.24` on `matId == 11` (and `0.12` on lamp glass `matId == 12`) even at `u_nightFactor == 0.0`, layered atop already-yellow albedo (`PAL.litCore`/`litMid`/`litEdge` in `buildings.ts:135`). Occupied and `new` houses glow fiercely yellow at **12:00 noon** (`far-day.png`, `near-day.png`, `lifecycle-new/established/expanded-day.png`).
  2. **Smooth gradients undermine pixel purity:** `lighting.ts:93` applies `76%` continuous quadratic falloff (`t * t`) with only `24%` Bayer dithering around streetlamps, and `lighting.ts:102` adds a smooth radial screen vignette — visibly producing soft airbrushed dark patches on `far-day.png` SW lawn and blurry lamp glows on `near-night.png`.
  3. **Buggy water wave pattern & hillside contour ring:** `terrain.ts:387–388` generates jarring diagonal white zig-zag chevrons repeating along the river, while the SE hillside shows a concentric contour staircase around a square inner terrace ring (`far-day.png`).
  4. **Trees read slightly mushroom/pillowy** (smooth gradient-shaded hemispheres quantized to pixels rather than distinct leafy clusters), and the thin 1-logical-pixel `selectEdge` wireframe slices over roof & tree at `depth = 31900` (`renderer.ts:359–362`). **Score: 7.6**

---

### 2. Readability at Gameplay Distances (20%)

*(Based directly on [squint/squint-grid.png](squint/squint-grid.png) — 1440×900 downsampled to 25% with `2.2 px` Gaussian blur — plus `far-day`, `near-day`, and `near-night`.)*

- **Baseline** passes 25% squint chromatic zoning remarkably well: bright red homes, black workshops, tan roads, bright blue river, and sage trees separate immediately even at 25% blur. However, at `far-day` buildings feel tiny and scattered, road steps break visual flow, and dark workshops nearly vanish at `near-night`. **Score: 7.2**
- **Studio A** **struggles most on `far-day` 25% squint:** the river dissolves into a murky dark olive smudge blended into riverbank trees; pale grey-tan roads and sandy Orchard Lane share values with light plaster walls and muted mauve-pink roofs; homes vs. `C01`/`W01`/`M01` blur together into muted pastel greys. At `near-day` and `near-night`, crisp parcel boundaries, kerbs, and warm lamp pools recover readability strongly, though `T_G01_1` heavily occludes R05's east extension. **Score: 6.3**
- **Studio B** achieves the **strongest `far-day` 25% squint read** among the three studios: dark-charcoal cross roads flanked by pale footways cut unmistakably across green meadows; the bright blue river slices cleanly across the walnut plinth; warm terracotta roofs cleanly differentiate cottages from dark slate/timber work (`W01`, `M01`). Caveats: `R06`'s pale-slate townhouse reads slightly close to civic/work when blurred, `T_G01_1` obscures R05's east wing, and the tight plinth crop softens edge breathing room. **Score: 8.5**
- **Studio C** achieves the **cleanest, most unobstructed `near-day` layout** (compact trees never swallow R05 or the intersection!) and a strong `far-day` squint read (bright river, warm terracotta vs. cool slate roofs, dark roads, clear parcel hedges). Docked because glowing noon windows distort focal hierarchy at both distances, the smooth dark SW vignette muddies the left lawn, and M01's dark waterwheel gets lost between dark stone shadow and bright white river chevrons at `far-day`. **Score: 7.8**

---

### 3. Object Identity & State Storytelling incl. R05 Lifecycle (20%)

> **Shared fixture note (fairness check):** In `fixture/neighborhood.json`, `R05` sits south of Mill Road with `frontEdge: "north"`, placing its primary door, porch, and dormer *away* from the default SE→NW camera, while its signature says *"blue door, sundial on the south wall"*. All three studios independently kept the primary blue door + porch on the north wall (inspectable via `Q`/`E`) and added a matching blue rear garden door beside the south-wall sundial. This is a smart, consistent adaptation to a real fixture/camera tension — **not** a bug in any studio.

- **Baseline** fails the lifecycle brief: `new` is 4 stakes and a white square on empty grass; `established` is a 1-storey cottage; `expanded` adds a 2nd storey vertically with zero garden/yard/extension/shed storytelling; **`vacant` does not exist**; and all residential cottages are identical clones. (Warm inspector card with factor chips is its one storytelling win.) **Score: 3.5**
- **Studio A** delivers rich, believable R05 continuity across all 4 states: `new` (bright fresh plaster, bare dirt yard, wooden duckboard, brick pallet, timber planks, topsoil mound, staked sapling, temporary hurdle fence — docked slightly for solid salmon-orange brick box); `established` (striped lawn, paved limestone terrace with bench, lush raised vegetable beds, flower borders, blue shutters & blue gate, fruit trees); `expanded` (adds east extension, north porch, dormer, SW shed, cold frame, stepping stones, 3rd fruit tree — though **heavily occluded** behind `T_G01_1` and roof ridge); `vacant` (**best neglected-yard yellowing & overgrowth**, sagging/broken gate pickets, horizontal boarded windows, notice on door, moss/damp blotches — slightly polka-dot orange on the east gable — **completely dark at night**). Minus: `C01` shopfront shares house roof hue (only the striped awning distinguishes it) and `R06` (`new`) drops into bare rectilinear dirt with zero edge blend. **Score: 8.2**
- **Studio B** edges Studio A on architectural storytelling craft: brick chimneys with twin terracotta pots, copper downpipe, **best `vacant` roof moss mottling & X-crossed window boards**, white wax-sealed notice, tipped empty terracotta pot, **completely dark at night** while neighbor R04 glows warmly, plus R04's beekeeper & beehives and Miller's flour-sack handcart. Minor blemishes: `new` features two smooth intersecting dome lumps for the dirt pile; `R06` (`state: new`) looks finished on plain grass with only a tiny sapling (no bare dirt yard); `vacant` grass stays too neatly short/green (spiky weed tufts help, but A's yellowed lawn reads more abandoned); and `T_G01_1` occludes R05's east wing. **Score: 8.4**
- **Studio C** has **by far the best R05 lifecycle framing** (east extension, north porch, core cottage, all 3 fruit trees, and SW shed on gravel pad all read cleanly without oak occlusion!) and **arguably the strongest `vacant` wall/roof decay** (green-olive moss patches on both cottage and shed roofs, climbing dark ivy, X-boarded dark windows, faded notice, mossy beds, zero night lights beside warmly glowing R04). **Held back sharply by:** (1) occupied & `new` windows glowing yellow at 12:00 noon (destroying day/night contrast and making `new` look artificially cozy), (2) fragile orange wireframe temp fence crossing right over mature hedges in `new`, (3) oversized yellow disc sundial looking almost like a brass clock/cheese wheel, and (4) floating-looking pale square pad offset beneath the SW shed. **Score: 7.6**

---

### 4. Scalability from Village to Metropolis (15%)

- **Baseline** runs very fast (`294.0 FPS` at `507` draw calls) but lacks architectural variation, parcel density, or a multi-tier LOD plan; tile-stepped roads break visually at larger scales. **Score: 6.0**
- **Studio A** presents the **smartest 3D metropolis scaling blueprint**: real-time parametric 3D near + `InstancedMesh` mid + *SimCity 4*-style pre-baked relightable orthographic impostors far. Its `tile=4` benchmark genuinely renders 16 neighborhoods (primary full-detail + 15 simplified `InstancedMesh` boxes/cones/dodecahedrons) at **166.5 FPS** (`762` dc, `103,444` tris). Unbatched primary buildings (`2,841` dc at `far`) and `40.23 MB` uncompressed texture estimate need merging/ORM packing first. **Score: 7.8**
- **Studio B** gives the cleanest long-term **geometric & VRAM foundation** (`12.14 MB` textures, single source of truth for arbitrary rotation/orbit, curved roads, multi-storey urban canyons, and seasonal grading). However, its current unbatched builders emit **`3,628` draw calls at `far`**, and `tile=4` is a **simplified apples-to-oranges benchmark** (clones detailed buildings without terrain, trees, water, or inhabitants; frustum culling leaves only `18,696` visible triangles yet still `1,184` draw calls at `92.7 FPS`). Plinth-to-region framing also remains *Open*. **Score: 7.2**
- **Studio C** is **architecturally built for massive sprite counts**: explicit multi-tier density (`s=5` `1×`, `s=8` `2×/3×/4×`) eliminates shimmer, and rendering is a single fullscreen quad (`1` draw call today!). **Important caveats:** CPU static-scene bake stalls on active pan/zoom/edit/rotation; `tile=4` omits water animation and forest trees (`0 water px`) and spikes JS heap to **`98.39 MB`**; and curved arterial roads, diagonal city blocks, continuous zoom, and tall urban canyons remain **unproven** on a strict 2:1 integer pixel grid. **Score: 8.0**

---

### 5. Asset Production & Maintenance Feasibility (10%)

*(Small, AI-assisted team; all specimens stay far under the `3,500` LOC and `20 MB` asset budgets, with zero new dependencies and clean `tsc --noEmit`.)*

- **Baseline** (`2,405`? — existing `web/` diorama, tiny procedural footprint) is trivial to maintain, though limited aesthetically without upgrading geometry/materials. **Score: 8.0**
- **Studio A** (`2,445` LOC across 8 files, `1.28 MB` total excl. `shots/`, `1/20` image-gen calls — concept only) downloads **zero runtime image assets**. Maintenance burden is moderate: `textures.ts` is 560 LOC generating `40.23 MB` of uncompressed RGBA canvases, and the optional offline SC4-style impostor pipeline would add 1–2 person-days of build-tooling overhead. **Score: 7.4**
- **Studio B** (`2,611` LOC across 9 files, `1.87 MB` total excl. `shots/`, `2/20` image-gen calls — concept only) downloads **zero runtime image assets** and uses **`3.3×` less texture VRAM (`12.14 MB`)** than A. Crucially, one parametric 3D grammar automatically generates *every* rotation, zoom level, shadow angle, and future season — no sprite sheets to keep synchronized. Main risk: unmerged builders need a static geometry-batching compiler, and close-up hero props eventually hit a procedural-noise ceiling. **Score: 7.8**
- **Studio C** (`2,405` LOC across 9 files, `0.16 MB` total excl. `shots/`, `2/20` image-gen calls — *note: concept JPGs remain in external subagent artifact dirs due to sandbox copy restriction, honestly logged in `ASSET_LOG.md`*) is leanest on disk, **but carries the highest "beautiful but impractical" production risk** (see Asset Sustainability Analysis below). **Score: 5.8**

---

### 6. Rendering Performance (10%)

*(Scored strictly on **Measured** `1920×1080` Apple M1 Max headless Chrome/Metal, vsync disabled — see full table below distinguishing Measured vs. Estimated.)*

- **Baseline**: `far` **294.0 FPS** (`3.40 ms`, `507` dc, `373k` tris) — fast even with 2×–3× more triangles than A/B, proving draw calls dominate. *(2 console 404s.)* **Score: 9.2**
- **Studio A**: `far` **45.0 FPS** (`22.22 ms`, p95 `37.0 ms`, `2,841` dc, `40.23 MB` tex) — **below the 50 FPS target even on M1 Max**. `near` `71.0 FPS`, `tile=4` `166.5 FPS`. **Score: 4.8**
- **Studio B**: `far` **40.8 FPS** (`24.53 ms`, p95 `35.1 ms`, `3,628` dc, `12.14 MB` tex) — **below the 50 FPS target even on M1 Max**. `near` `77.4 FPS`, `tile=4` `92.7 FPS`. **Score: 4.5**
- **Studio C**: `far` **230.0 FPS** (`4.35 ms`, p95 `6.8 ms`, `1` dc), `near` **560.2 FPS** (`1.78 ms`), `tile=4` **341.5 FPS** (`2.93 ms`). Docked slightly from 10 for `98.39 MB` `tile=4` heap, per-frame full-surface `texSubImage2D` upload (`~10.4 MB/frame` at `far` 1080p), and unmeasured pan/edit CPU re-bake stalls. **Score: 9.0**

---

## `docs/ART_DIRECTION.md` §10 Evaluation Tests

| Test | Baseline | Studio A | Studio B | Studio C |
|---|---|---|---|---|
| **Screenshot test** *(UI hidden, wallpaper-worthy?)* | **Partial** — strong plinth silhouette, prototype village | **Pass (with caveats)** — `near-night` shines; `far-day` river/road endcaps hurt | **Pass** — warmest museum-plinth composition (`far-*` needs wider margin) | **Pass (with caveats)** — charming `near-night`/`far-golden`; noon lights & river bands hurt |
| **Squint test** *(25% blur: homes, work, roads, water, green)* | **Pass** — crispest pure chromatic blocks | **Fail (`far-day`) / Pass (`near-day`)** — river & roads blur into green/grey | **Pass** — strongest `far-day` studio squint | **Pass (marginal)** — strong separation, noon windows & SW vignette distract |
| **Ten-second read** *(what's happening?)* | **Partial** — road/houses clear, pawn figures vague | **Pass** — village life, shops, mill, gardens legible | **Pass** — mill, bridge, handcart, beekeeper, cottages read instantly | **Pass** — shopfront awning, crosswalk, mill, cottages read instantly |
| **Recognition** *(find "your" house 5 min later)* | **Fail** — identical cottages | **Pass** — blue door/shutters, sundial, terrace, unique yard props | **Pass** — blue door, sundial, brick pots, beehives, roof contrast | **Pass** — blue door, big sundial, moss/extension, clear yard |
| **Night test** *(where people live & activity is)* | **Partial** — sticker glow discs; dark mill/work vanish | **Pass** — warm lamp pools & asphalt sheen; vacant R05 dark | **Pass** — cozy amber glow, lantern halos; vacant R05 dark | **Pass (night only)** — cozy pools; vacant R05 dark *(day windows fail!)* |
| **Performance** *(≥ 50 FPS @ 1080p baseline GPU)* | **Pass** *(M1 Max `294 FPS`; unverified on iGPU)* | **Fail** *(`45.0 FPS` @ `far` on M1 Max)* | **Fail** *(`40.8 FPS` @ `far` on M1 Max)* | **Pass (static cam)** *(`230 FPS` M1 Max; pan re-bake unverified)* |
| **Not-generic test** *(reads "handmade" vs. asset pack)* | **Fail** — cube houses & cone pawns | **Pass** — bespoke drafted SC4 vernacular | **Pass** — museum strata plinth + tactile masonry | **Pass** — distinctive modern dimetric pixel craft |

---

## Performance Benchmarks — Measured vs. Estimated

### Measured (Fresh Review Pass)
Environment: **Apple M1 Max, headless Chrome/Metal, 1920×1080, vsync disabled**, unpaused. *(Note: `tile=4` `transferKB` `2.2–3.1 KB` reflects HTTP browser caching from prior `far` navigation in the same context; README self-captures varied ±10–25% due to normal Metal/GC noise — e.g. A `47.8`, B `43.5`, C `189.1` at `far` — without changing any conclusion.)*

| Target | View | Avg FPS | Avg ms | p50 ms | p95 ms | `renderMs` | Draw Calls | Triangles | Tex Est. (MB) | Heap (MB) | Transfer / Decoded (KB) | Console Errors |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Baseline** | `far` | **294.0** | 3.40 | 2.9 | 7.9 | 2.8* | 507 | 373,190 | 11 tex | 14.36 | 184.6 / 657.1 | 2 (404) |
| **Baseline** | `near` | **255.3** | 3.92 | 3.4 | 8.8 | 1.2* | 490 | 372,570 | 11 tex | 15.53 | 184.6 / 657.1 | — |
| **Studio A** | `far` | **45.0** | 22.22 | 21.5 | 37.0 | 20.1 | **2,841** | 113,054 | **40.23** | 43.19 | 164.0 / 607.6 | 0 |
| **Studio A** | `near` | **71.0** | 14.09 | 13.4 | 29.3 | 11.8 | 1,161 | 84,550 | 40.23 | 52.91 | 164.0 / 607.6 | — |
| **Studio A** | `tile=4`† | **166.5** | 6.00 | 5.7 | 10.7 | 4.5 | 762 | 103,444 | 40.23 | 70.59 | 2.5 / 607.6 | — |
| **Studio B** | `far` | **40.8** | 24.53 | 24.1 | 35.1 | 22.6 | **3,628** | 182,952 | **12.14** | 33.50 | 166.3 / 613.1 | 0 |
| **Studio B** | `near` | **77.4** | 12.92 | 12.6 | 17.3 | 12.9 | 1,387 | 122,138 | 12.14 | 43.54 | 166.3 / 613.1 | — |
| **Studio B** | `tile=4`† | **92.7** | 10.79 | 10.6 | 14.9 | 9.4 | 1,184 | 18,696 | 12.14 | 75.18 | 3.1 / 613.1 | — |
| **Studio C** | `far` | **230.0** | 4.35 | 4.1 | 6.8 | 3.6 | **1** | 2 | 19.78 | 68.34 | 37.1 / 102.2 | 0 |
| **Studio C** | `near` | **560.2** | 1.78 | 1.2 | 4.3 | 1.4 | **1** | 2 | 4.94 | 55.40 | 37.1 / 102.2 | — |
| **Studio C** | `tile=4`† | **341.5** | 2.93 | 2.9 | 4.1 | 2.7 | **1** | 2 | 19.78 | **98.39** | 2.2 / 102.2 | — |

*\*Baseline reports internal `frameTimeMs` rather than `TrialStats.renderMs`.*
*†`tile=4` is **not** apples-to-apples across studios: **A** renders full primary tile + 15 simplified `InstancedMesh` tiles; **B** clones full buildings only (omits terrain, water, trees, inhabitants; frustum culling leaves `18.7k` tris); **C** re-blits cached sprites across tiles with water animation & forest trees disabled (`0 water px`).*

### Estimated (Extrapolated — NOT Measured)

| Scenario | Studio A *(est.)* | Studio B *(est.)* | Studio C *(est.)* |
|---|---|---|---|
| **Static-mesh merge / instancing headroom** | `2,841 → ~250–380 dc` (`far` → ~160–240 FPS on M1 Max) | `3,628 → ~280–450 dc` (`far` → ~150–230 FPS on M1 Max; Baseline proves 373k tris run at 294 FPS!) | Already `1 dc`; main gain is partial dirty-rect `texSubImage2D` instead of 10.4 MB/frame full upload |
| **Integrated Intel UHD 620 / low-end laptop @ 1080p (current code)** | **~8–16 FPS** *(CPU/driver draw-call bound + 40 MB bandwidth)* | **~6–14 FPS** *(3,628 dc + 9 PointLights + alpha overdraw)* | **~35–60 FPS static** *(drops sharply to ~5–15 FPS bursts during pan/zoom CPU re-bake)* |
| **Integrated UHD 620 (optimized production architecture)** | **~50–65 FPS** *(with impostor LOD + ORM atlas)* | **~50–65 FPS** *(with merged buildings, baked/limited lights, 2048px shadows, alpha-cutout trimming)* | **~60+ FPS** *(if converted to GPU instanced sprite atlas + GPU water shader, dropping CPU bake)* |
| **M5 Metropolis (2,000+ buildings, varied families)** | Strong **if** SC4-style relightable impostor atlas is built | Strong **if** 3-tier LOD + instanced foliage/roofs + atlas PBR | Strong **if** GPU sprite atlas is built *(memory scales with unique cached sprite sheets × 4 rotations × 4 states)* |

### Bundle & Asset Footprint (Independently Measured)

| Metric | Studio A | Studio B | Studio C |
|---|---:|---:|---:|
| Hand-written source LOC (`studio-x/src/*.ts`, cap ≤ 3,500) | `2,445` (8 files) | `2,611` (9 files) | `2,405` (9 files) |
| Production JS bundle chunk (gzipped, excl. shared `three` 518 kB & `geometry` 27 kB) | `74.94 kB` (`26.35 kB`) | `77.50 kB` (`28.05 kB`) | `74.45 kB` (`26.95 kB`) |
| Total directory bytes excl. `shots/` (cap ≤ 20 MB) | `1.28 MB` (`1,337,501 B`) | `1.87 MB` (`1,956,224 B`) | `0.16 MB` (`170,912 B`)* |
| `image-generator` calls (cap ≤ 20; all look-dev only) | `1 / 20` | `2 / 20` | `2 / 20` |
| TypeScript check (`tsc --noEmit`) | Pass | Pass | Pass |
| Interactivity probe (`N`, slider, zoom, pan, click-select, `hud=0`) | Pass (all 6) | Pass (all 6) | Pass (all 6) |

*\*Studio C's two `image-generator` JPGs sit in external subagent artifact directories (not copied into `studio-c/concept/` due to sandbox path restrictions).*

---

## Asset Sustainability Analysis *(Estimates)*

| Dimension | Studio A *(Hybrid 3D + baked PBR/impostors)* | Studio B *(Parametric 3D + procedural PBR)* | Studio C *(2:1 Dimetric Pixel Art)* |
|---|---|---|---|
| **New building variant** | 0.5–1.5 agent-hrs / 2–4 person-hrs | 1.5–3 agent-hrs / 2–4 person-hrs | 0.5–1.5 agent-hrs **+ 1–3 human pixel-artist hrs** |
| **New architectural family** | 4–8 agent-hrs / 1–2 person-days (+ optional impostor script) | 1–2 agent-days / 2–3 person-days | 3–6 agent-hrs **+ 8–16 human pixel-artist hrs** |
| **Adding 4×90° rotations / orbit / seasons** | Free in 3D near; **4× re-bake** for impostor LODs | **Free** (one parametric 3D model + shader grading) | **4× sprite effort** (or mirrored pair + lighting/normal verification); no free orbit |
| **Accretion (`new` → `established` → `expanded` → `vacant`)** | Native (additive sub-meshes & texture swaps) | Native (additive sub-meshes & material patina) | Fragile (requires clean z-sorted sub-sprites per addition × 4 rotations × density tiers) |
| **"Beautiful but impractical" risk** | **Medium** — managing two visual truths (live 3D vs. pre-baked impostors) plus `40.23 MB` canvas RAM | **Low–Medium** — single source of truth; main effort is writing a clean geometry-merger & better tree generator | **High** — algorithmic pixel rasterization hits a charm ceiling quickly; AI image-gen cannot reliably keep multi-angle, palette-locked, normal-mapped, state-accreting sheets consistent; hand-pixeled quality multiplies labor dramatically across families, states, and regional styles |

---

## Hybrid Opportunities (Recommendations Only — Not Implemented)

The strongest production direction for Simwhere is **Studio B's living architectural model chassis**, selectively reinforced with specific proven ideas from **A** and **C**:

1. **Keep from Studio B (Core Chassis):**
   - Beveled oiled walnut plinth with geological strata & glassy resin river cut-edge (pull `far` camera back ~12% so all plinth corners breathe inside the dark table void).
   - Warm terracotta-clay vs. cool-slate roof hierarchy (`far-day` squint winner), brick chimneys with twin terracotta pots, copper gutters/downpipes, R04 beehives + beekeeper, flour-sack handcart, and lean `12.14 MB` VRAM budget.
   - Single parametric 3D truth supporting free orbit, `Q`/`E` 90° snap, curves, tall blocks, and future seasons.
2. **Adopt from Studio A:**
   - **Private-garden polish & vacant decay:** striped lawns on *domestic parcels only* (never on public greens), stone corner quoins/shutters/flower boxes, duckboard construction planks (`new`), yellowed overgrown turf + broken/sagging picket slats (`vacant`), and **subtle night macadam lamp-pool sheen** (warmer and cleaner than B's dark matte asphalt).
   - **Water richness:** emerald-teal translucent depth with animated wheel/pier wake foam (fixed so the river never gets clipped inside terrain ends).
   - **Metropolis LOD tier:** `InstancedMesh` district proxies (and optionally 4-angle relightable impostor atlases **only** at far regional zoom if M5 measurements demand it).
3. **Adopt from Studio C:**
   - **Canopy & sightline discipline:** compact, layered foliage profiles that frame — rather than swallow — neighboring house walls, plus subtle cool-indigo night shadow tinting so trees retain sculpted depth instead of crushing to black.
   - **Urban ground craft & vacant mood:** stone-sett crosswalks at key village junctions, mossy cottage + shed roofs paired with climbing ivy, and crisp compact inspection typography (`R05 · COTTAGE`).
   - **1-draw-call mindset:** static ground/parcel detail baking into shared chunk textures where practical rather than spawning thousands of micro-meshes.

---

## Key Bugs & Open Caveats per Specimen

- **Studio A:** (1) River terminates in blurred oval endcaps inside grass; (2) dead-end grey road stubs on empty lime hills; (3) spiky vertical intersecting leaf cards; (4) `far-day` 25% squint fails on river/road/work contrast; (5) hard NE moonlight shadow cutoff (`far-night.png`); (6) `40.23 MB` uncompressed texture estimate & `2,841` draw calls (`45.0 FPS` `far`); (7) village-green mowing stripes & `T_G01_1` occluding R05; (8) salmon-orange brick pallet & spotted gable decay; (9) `tile=4` uses simplified box/cone proxies on neighbor tiles.
- **Studio B:** (1) `3,628` draw calls at `far` (`40.8 FPS` on M1 Max); (2) `depthTest: false` selection corner chevrons pierce straight through R05's roof & oak tree; (3) flat oval dappled leaf-card discs poke horizontally out of oak/fruit canopies; (4) faint pale haze/specular spots on roads & lawn at night; (5) `far-*` plinth corners clip viewport edges & faint shadows bleed onto table void at golden hour; (6) `new` dirt pile looks like two intersecting domes & `R06` (`new`) lacks bare construction earth; (7) `vacant` lawn stays neatly green; (8) straight planar riverbanks without reeds/pebbles; (9) `tile=4` omits terrain/trees/water/inhabitants and frustum-culls to `18.7k` tris.
- **Studio C:** (1) **Critical:** occupied & `new` windows glow yellow at **12:00 noon** (`em = 0.24` + yellow base albedo; lamp glass stays `em = 0.12`); (2) continuous 76% quadratic radial lamp halos & screen vignette undermine pixel purity; (3) diagonal white zig-zag river wave chevrons & square contour-ring hillside artifact; (4) 1px logical selection wireframe draws over roof & oak (`depth = 31900`); (5) fragile orange temp fence cuts across hedges in `new`; (6) oversized yellow disc sundial & slightly offset pale pad beneath SW shed; (7) mushroom/pillowy gradient-shaded trees; (8) `tile=4` disables water animation & forest trees (`0 water px`) and spikes JS heap to `98.39 MB`; (9) 2 concept JPGs not copied into `studio-c/concept/`; (10) CPU re-bake latency during live pan/zoom/edit unmeasured.
- **Baseline:** (1) Disjoint stepped square road tiles; (2) no `vacant` state or parcel/garden storytelling; (3) identical cottages & peg-cone pawn people; (4) hard circular night-glow discs on lawns; (5) 2 console 404 errors.
- **Shared Fixture Caveat:** `R05`'s `frontEdge: "north"` faces away from the default SE→NW camera while its signature asks for *"blue door, sundial on the south wall"*, and park oak `T_G01_1` sits immediately east of R05's `side_extension`. Consider adding a slightly shifted `lifecycle` azimuth/target or repositioning `T_G01_1` in any follow-up M2 fixture.
