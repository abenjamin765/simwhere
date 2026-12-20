# Studio B — The Living Architectural Model

> Spike report for **The Art Direction Trials** (`experiments/art-trials/studio-b/`).
> Exclusively renders the shared **Mill Road & Orchard Lane** fixture with **zero simulation logic**, **zero external runtime assets**, and **zero new npm dependencies**.

## Question

Can a stylized, handcrafted 3D **living architectural model** — built purely from parametric Three.js geometry, procedural Canvas2D PBR textures, layered botanical trees, subtle imperfections, and atmospheric day/golden/night lighting — communicate architectural identity, building lifecycle stories, coherent human scale, and living motion without looking like a generic low-poly asset pack or plastic toy, while staying lightweight in a browser?

## Method

- **Runtime:** Three.js `0.172.0` WebGL2 (`PCFSoftShadowMap`, `ACESFilmicToneMapping`, `PMREMGenerator` studio softbox reflections, `OrthographicCamera` at fixture SE→NW `azimuthDeg: 45, elevationDeg: 30`).
- **Source footprint:** **2,611 lines** (`wc -l studio-b/src/*.ts`, cap ≤ 3,500).
- **Asset payload:** **~1.7 MB** (`concept/*.jpg` look-dev references only, never loaded at runtime; cap ≤ 20 MB). Procedural textures generate ~12.14 MB of estimated GPU texture memory including mipmaps.
- **Image generation:** **2 / 20** `image-generator` calls logged in [ASSET_LOG.md](ASSET_LOG.md).
- **Fixture & Contract:** Strictly consumes `../fixture/fixture.ts` and `../fixture/geometry.ts`, implements full `window.__TRIAL__` API and all URL params (`view`, `time`, `paused`, `hud`, `state`, `select`, `tile=N`), and honors **I11** (8 named people `P01..P08`, 1 handcart `V01`, zero lit windows or chimney smoke when vacant).
- **Minimal UI (`AGENTS.md` §7):** Bottom-right time pill (slider + cycle button / `N` key) and bottom-left index-card selection label shown only when a building is clicked (`hud=0` hides all chrome).

### Controls
- **Left-drag:** Pan · **Right-drag / Shift+drag / Alt+drag:** Orbit azimuth & elevation
- **Scroll wheel / `+` `-`:** Zoom · **`Q` / `E`:** Smooth 90° isometric rotation steps
- **Click building:** Select (architectural brass corner frame + index card) · **`N`:** Cycle day / golden / night

---

## Visual Philosophy

Imagine an accomplished architectural model maker collaborating with a cozy construction game studio:
1. **Museum plinth presentation:** Subdivided valley terrain vertex-colored for meadow, banks, riverbed, and gardens, enclosed by geological soil/limestone strata cut-edges and seated on an oiled dark walnut frame with brass trim strips on a slate studio table.
2. **Crafted architectural joinery:** Dressed stone plinths, limewash plaster with subtle damp gradients and wall wobble, overhanging pitched clay-pantile and slate roofs with exposed rafter tails, half-round oxidized copper gutters/downpipes, gable bargeboards, brick chimneys with terracotta flue pots, recessed-look framed mullioned windows with projecting stone sills and weathered timber lintels.
3. **Six coherent architectural families:**
   - **Country Cottage** (`R01`, `R04`, `R05`, `R07`, `R10`, `R12`): 1.5-storey plaster-and-clay gables with end chimneys and distinct signatures (rose arch, WBC beehives, blue door + sundial, green shutters, dovecote, red door).
   - **Gabled Townhouse** (`R02`, `R06`, `R09`, `R11`): Steep street-facing slate gables, stone corner quoins and stringcourses, round gable oculus (`R02`), Juliet balcony (`R09`), flower boxes (`R11`).
   - **Rural Longhouse** (`R03`, `R08`): Low-eaved half-hipped wing with oak tie framing, cardinal weathervane (`R03`), lean-to cordwood stack (`R08`).
   - **Corner Shopfront** (`C01`): Flush-to-footway green bay window, striped canvas awning, gilded hanging corner sign, wooden produce crates.
   - **Joinery Workshop** (`W01`): Weathered chestnut clapboard timber frame, wide plank double doors, raised glazed clerestory roof lantern, stacked seasoned oak planks.
   - **Stone Watermill** (`M01`): 3-storey coursed limestone tower extending deep into the sloping riverbank, corner quoins, hoist beam/pulley, S-tie anchors, timber sluice flume, and animated Ø5.5 m overshot oak waterwheel at `[115.2, 2.0, 32.0]`.
4. **Organic layered landscaping:** No spherical blobs or faceted cones. Trees pair tapered bark-textured trunks and angled boughs with compact leaf-stippled inner cores wrapped in dense instanced `alphaTest` botanical leaf-sprig cards (plus drooping translucent willow frond curtains). Hedges combine stippled boxwood cores with protruding leaf sprigs.
5. **Atmospheric lighting & restrained living motion:** Continuous day/dawn/golden/night keyframe interpolation with warm amber window emission (occupied only), lantern glass + additive halos + curated warm point lights at crossroads/bridge/shopfront, animated GLSL resin-glass river shader with Fresnel glint and millwheel churn foam, rotating waterwheel, gently swaying trees, rising chimney smoke wisps (occupied only), walking bobbing figures (`P01..P08`), and spoked Miller's handcart (`V01`).

---

## How Buildings Tell Stories Across the 4 States (R05 — Moreau Cottage)

All four lifecycle states reuse the **exact same persistent cottage massing**, `seed: 105`, cream limewash vernacular, brick gable chimney, **blue front & rear doors (`#2d608e`)**, and **sculpted limestone-and-brass sundial mounted cleanly on the sunlit south wall**:

| State | Age | Visible Architectural & Garden Cues | Night State (I11) |
|---|---|---|---|
| **`new`** | 0 yrs | Fresh plaster & kiln-clean clay tiles, bare turned-earth parcel wash, temporary stake-and-rail site fence, wooden lumber pallet with stacked spare terracotta tiles, timber offcut, lumpy raw soil heap, staked sapling (`T_R05_SAP`). | Warm lit windows, active chimney wisps. |
| **`established`** | 15 yrs | Settled patina, clipped hedges, white picket frontage with blue gate posts, south flagstone patio with terracotta pots, planted perennial beds, two mature fruit trees (`T_R05_1..2`). | Warm amber laced windows, active chimney. |
| **`expanded`** | 28 yrs | **Same core cottage** + exact fixture additions: east `side_extension` (3.5×6 m lean-to with lead flashing & copper downpipe), north `porch` (2.4×1.6 m brick dwarf walls & open gable canopy + lantern), north `dormer` (lead-cheek pitched dormer), SW `garden_shed` (clapboard, blue door, rain butt), extra raised bed, stepping stones, third fruit tree (`T_R05_3`). | Warm amber windows (including dormer & extension), lit porch lantern, active chimney. |
| **`vacant`** | 45 yrs | **Exact same expanded massing**, darkened damp-streaked plaster, moss-mottled roof tiles, diagonal nailed timber planks across ground-floor windows, white wax-sealed notice placard on both blue doors, weathered picket fence, tipped terracotta pot, dead dark chimney, wild feathered grass & bramble tufts invading lawn and patio joints. | **Completely dark** — zero emissive windows, unlit porch lantern, zero smoke wisps. |

---

## Scale and Infrastructure Approach

- Exact **1 unit = 1 m** fidelity to `fixture/neighborhood.json` (`1.75 m` figures, `2.1×1.0 m` doors, `3.0 m` storeys, `6.5 m` Mill Road, `5.0 m` Orchard Lane, `1.8 m` / `1.5 m` raised flagstone footways with beveled granite kerbs).
- Single continuous extruded `carriagewayPolygon()` with `6 m` filleted corners at X1 and seamless deck transition onto **Millbrook Bridge (`B1`)** — a sculpted two-arch limestone viaduct with recessed barrel vault soffits, voussoir stones, central pointed cutwater pier, stringcourse cornice, and coped parapets.
- Automatic gate openings cut where every building's `frontPath` meets its front parcel boundary (`picket`, `stone_wall`, `hedge`, `fence`, or `open`), clearly distinguishing public realm (macadam carriageway, flagstone footways, Village Green `G01` diagonal gravel paths, Riverside Meadow `P02` footpath) from private parcel gardens.
- Every tree, fence post, hedge, bench, lamp, and person samples `heightAt(x, z)` (with bridge lamps/watcher pinned accurately to `deckElevation`).

---

## Hamlet → Metropolis Scaling Argument

The same handcrafted model grammar scales upward without changing the visual philosophy:
1. **Asset tiering & instancing:** This trial already runs **117.8 FPS** in `tile=4` (16 neighborhoods, 240 buildings) when outer forests and per-part trim are pared back. At metropolis scale, each architectural family compiles into **static merged per-building BufferGeometries** (collapsing ~120 window/rafter/quoin meshes down to ~4–6 material buckets per building) + 2–3 LOD tiers (hero close-up → simplified silhouette + baked facade texture card at district zoom → massed roof block at region zoom).
2. **Texture atlasing:** Moving from per-material CanvasTextures to a shared vernacular PBR atlas keeps VRAM flat across hundreds of variants while deterministic vertex color tints preserve individual household identity (`doorColor`, `wallTone`, `roofTone`).
3. **Vegetation & lighting:** Replacing individual hero tree `InstancedMesh` shells with global species-batched instanced foliage banks and switching distant local lamps to unlit emissive sprites + screen-space glow maintains ≥ 50 FPS across thousands of parcels.
4. **Plinth boundary:** At town/region scale, the walnut museum plinth wraps the entire region extent (or softly transitions into misty terrain hills beyond the playable valley — noted as *Open* in the art direction doc §11).

---

## Asset Pipeline & Cost Estimate

*Explicitly labelled as **estimates** based on building this specimen (no production asset tooling exists yet):*

| Deliverable | Method | Estimated Effort (1 artist/agent) |
|---|---|---|
| **New building variant** (same family, new proportions/signature/palette) | Adjust parametric grammar parameters + small bespoke signature prop in code + visual inspection | **1.5 – 3 agent-hours** (or **2 – 4 person-hours**) |
| **New architectural family** (e.g., chapel, schoolhouse, bakery, rowhouse) | New parametric builder function, facade rhythm, roof type, material accents, 4 lifecycle states, inspection shots | **1 – 2 agent-days** (or **2 – 3 person-days**) |
| **New procedural material set** (regional vernacular plaster/roof/stone) | Tileable Canvas2D albedo + bump generator + tuning under day/golden/night | **2 – 4 agent-hours** (or **0.5 person-day**) |

---

## Result (Self-Captured Verification)

All 12 shots captured cleanly at `1440×900` (with **0 console errors**) into `shots/`:
- `far-day.png`, `far-golden.png`, `far-night.png`
- `near-day.png`, `near-night.png`, `near-select.png`
- `lifecycle-new-day.png`, `lifecycle-established-day.png`, `lifecycle-expanded-day.png`, `lifecycle-vacant-day.png`
- `lifecycle-established-night.png`, `lifecycle-vacant-night.png`

Performance metrics (`1920×1080`, Apple M1 Max, headless Chrome/Metal, vsync disabled — see [shots/metrics.json](shots/metrics.json)):

| View | Avg FPS | Avg Frame (ms) | p95 (ms) | Draw Calls | Triangles | Texture Est. |
|---|---:|---:|---:|---:|---:|---:|
| `far` (200 m) | **43.5** | 23.0 | 27.9 | 3,628 | 182,952 | 12.14 MB |
| `near` (56 m) | **73.2** | 13.66 | 15.2 | 1,388 | 122,140 | 12.14 MB |
| `tile=4` (16× neighborhoods) | **117.8** | 8.49 | 9.7 | 1,184 | 18,696 | 12.14 MB |

*Relaunch command:*
```bash
cd experiments/art-trials && TRIAL_ID=b ../../web/node_modules/.bin/vite --port 5182 --strictPort
```

---

## What Didn't Work (Iterations & Refinement Passes)

1. **Initial capture — buried window panes:** Placing window glass at local `z = -0.04` recessed it *behind* the solid plaster wall box, completely hiding the emissive amber glow at night on every residential building. **Fixed in Pass 1** by mounting panes flush outward (`z = +0.025`) with proud frames/sills/lintels.
2. **Initial capture — sundial overlap & burgundy roof tint:** R05's sundial overlapped the west window lintel (`x = 27.15`), and red-tinted clay albedo multiplied against `#9b4936` turned roofs overly dark crimson. **Fixed in Pass 1** by shifting the sundial onto clear cream plaster (`x = 28.58, y = groundY + 2.25`) and generating neutral-warm luminance clay tiles.
3. **Pass 1 — exposed smooth foliage cores:** Swapping flat `IcosahedronGeometry` (which had facet seams and low-poly cracks) for smooth displaced spheres solved faceting, *but* sparse leaf cards left bare rubbery green cushions exposed on top of trees and hedges. **Fixed in Pass 2** by introducing a tileable stippled `leafCanopy` material, shrinking core lobes inside full-dome botanical `leafSprig` shells, and switching hedges to clipped stippled boxwood cores wrapped in leaf sprigs.
4. **Selection bracket depth test:** Setting `depthTest: false` on R05's corner brackets ensured visibility above patios/hedges, but in `near-select.png` it causes the rear north bracket to draw visibly across R05's roof slope.

---

## What This Specimen Does Not Prove / Uncertainties

- **`far` FPS gap (43.5 vs ≥ 50 FPS target):** Per-part architectural meshes (window bars, sills, lintels, bargeboards, quoins, rafter tails) generate **3,628 draw calls** in `far` (shadow + main pass). Merging static geometry per material inside each building would drop draw calls roughly 8–10× without visual change, but was deferred within this spike's 2-pass cap.
- **No integrated-GPU test:** Measured only on Apple M1 Max Metal; integrated GPUs will see more headroom only after per-building geometry merging and tighter foliage alpha overdraw.
- **Rear-wall default camera occlusion:** Under the fixture SE→NW camera, R05's primary north front door, porch addition, and dormer mostly face away from the viewer (visible cleanly when orbiting with right-drag or `Q`/`E`). A modest matching `#2d608e` rear garden door on the south wall keeps Moreau's blue-door identity readable in the default shot alongside the brass sundial.
- **Giant Village Green oak overlap:** Fixture oak `T_G01_1` sits close to R05's east parcel edge and partially overlaps the east `side_extension` from the default SE lifecycle angle (real fixture geometry; left untouched).
- **Seasons & weather:** Spring blossom, autumn ochre, winter frost, rain, and contact-ambient occlusion (`SSAO`/`GTAO`) are not yet tested.
- **Asset-art vs procedural ceiling:** Close zoom (`lifecycle` 30 m) reveals that hand-authored beveled tile strips, sculpted corner wear, and higher-res hero props would lift close-up realism further than pure Canvas2D procedural noise.
- **Minor fixture note spotted:** No blocking errors found in `fixture/`; worth noting that `M01` sits directly on the sloping riverbank and extends down below `y = 0`, requiring a deep foundation skirt in 3D renderers (`downExt = 4.3`), and `P08` / bridge lamps sit at `deckElevation` (`2.5`) rather than `heightAt(x, z)`.
