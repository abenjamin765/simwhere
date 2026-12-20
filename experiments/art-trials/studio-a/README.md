# Studio A — The Lost Future of SimCity

## Question

Can a **hybrid orthographic 3D + load-time pre-baked PBR/sprig texture atlas** visual direction evoke the crisp, hyper-detailed illustrated city-building pleasure of *SimCity 4* evolved twenty years forward — with rich architectural facades, unmistakable property boundaries, legible gardens/paths/driveways, faithful 4-state lifecycle storytelling on the same house, clean day/golden/night transitions, and fast scaling — without photorealism, copied assets, or heavy runtime asset payloads?

## Method

Built an isolated specimen under `experiments/art-trials/studio-a/` (`2,445` LOC TypeScript across `8` modules, zero new npm dependencies, zero external runtime image downloads):

- **`src/textures.ts` (560 LOC):** Deterministically bakes high-resolution Canvas2D PBR textures (`map` + `bumpMap` + `roughnessMap`) at load time via `mulberry32`: fresh/established/weathered limewash plaster (with rising damp, cracks, brick-show-through peeling patches, lichen), coursed ashlar limestone, clapboard timber siding, brick chimneys, clay pantiles & Welsh slate (clean and mossy/slipped), seamless tileable meadow/lawn/macadam/gravel/flagstone/cobble/soil/overgrown turf, sash windows (lit, dark, night-emissive with curtains, diagonal boarded planks, louvered shutters), provisions shopfront glazing + awning + hand-lettered sign, village notice board, vacant door placard, carved octagonal sundial, 6 alpha-cutout botanical foliage sprig cards (oak, lime, fruit-with-apples, weeping willow, hedge, ivy, flowering border), lamp halo, contact AO disc, smoke puff, and animated water bump.
- **`src/terrain.ts` (287 LOC):** Continuous sculpted terrain matching `heightAt(x, z)`, extended emerald-teal River Millbrook with animated scrolling bump ripples and white wake foam at M01's waterwheel and Millbrook Bridge's central cutwater pier, continuous filleted carriageway (`carriagewayPolygon()`), raised flagstone footways (`footwayPolygons()`), driveways, worn footpaths, and a sculpted two-arch dressed stone bridge (B1) with voussoirs, triangular cutwater piers, stringcourses, and lamp piers.
- **`src/parcels.ts` (322 LOC):** Distinct parcel surfaces and instanced property boundaries (`picket`, `stone_wall`, `hedge`, `fence`, `open`) with chamfered gate posts and a blue gate for R05, raised leafy vegetable beds, botanical flower sprig beds, construction pallets/soil heaps (`new`), and fixture-specific signatures (R04 beehives, R08 firewood bay, R10 white dovecote, C01 crates/barrels, W01 sawn timber stacks/sawhorse, M01 leaning millstone & flour sacks).
- **`src/buildings.ts` (398 LOC):** Six distinct architectural families (`cottage`, `townhouse`, `longhouse`, `shopfront`, `workshop`, `mill`) with inset dressed stone plinths, corner quoins, pitched overhanging gable roofs, bargeboards, gutters/downspouts, ridge caps, brick chimneys with pots and subtle drift smoke (never on `new`/`vacant`), recessed lintel/sill windows, paneled doors in exact `doorColor`, coach lanterns, M01's rotating Ø5.5m spoked wooden waterwheel, C01's striped awning and hanging sign, W01's glowing ridge roof lantern, and dynamic `R05` 4-state lifecycle rebuilding.
- **`src/landscape.ts` (260 LOC):** Multi-forked bark trunks with instanced **paired upward-normal botanical leaf sprig quads** (preventing flipped dark backface shadows at night), forest backdrop zones, cast-iron streetlamps (`LP_1..LP_15`) with additive halos/ground pools plus 4 budgeted night `PointLight`s, park benches, notice board, the exact 8 named inhabitants (`FIXTURE.people`), and the Miller's handcart (`V01`) with rotating spoked wheels.
- **`src/lighting.ts` (128 LOC):** Smooth day (`0.5`), golden (`0.72`), dawn (`0.25`), and night (`0.92`/`0.0`) interpolation with crisp cool cerulean sky bounce (`HemisphereLight` + shadow-side fill) and a dynamically refit `4096×4096` `PCFSoftShadowMap`.
- **`src/tiles.ts` (130 LOC) & `src/main.ts` (360 LOC):** Full `window.__TRIAL__` contract, URL params (`view`, `time`, `paused`, `hud`, `state`, `select`, `tile`), drag-pan, wheel-zoom, `Q`/`E` 90° snap rotation (plus right-drag orbit), raycast click selection with ground lot highlight ribbon, and instanced `tile=N` neighborhood replication.

## Visual Philosophy

Studio A treats the city as an **extraordinarily detailed, crisply drafted isometric illustration brought to life in real-time light**:
- Sharp architectural planes, explicit mortar/tile/clapboard courses, stone sills, quoins, gutters, downspouts, and kerbstones read clearly from both `far` and `lifecycle` distances.
- Strong value separation between sunlit ivory-warm facades and luminous cool slate-blue shadows keeps every roof, parcel edge, and street readable without harsh black crush or muddy browns.
- Color stays jewel-like yet grounded — terracotta pantiles, Welsh slate blue-greys, striped mown lawns, cream limewash, rolled ochre gravel, slate-grey macadam, and deep translucent emerald-teal river water.
- Strict I11 compliance: only the 8 fixture people, 1 handcart, and lit windows strictly gated by `occupied && litAtNight` (vacant houses never light up).

## How Buildings Tell Stories Across the 4 States (R05 — Moreau Cottage)

R05 preserves its exact seed (`105`), core cottage footprint (`9 m × 7 m`), cream limewash, terracotta pantile roof, **blue `#2d608e` front door + matching blue rear terrace door + blue shutters**, and **carved octagonal limestone & brass sundial on the south wall** across all four states:

1. **`new` (0 yrs):** Spotless bright limewash, crisp unweathered terracotta tiles, bare graded dirt parcel, wooden duckboard connecting rear doorstep to work yard, pallet of spare clay tiles + timber planks + topsoil mound, staked sapling (`T_R05_SAP`), temporary timber hurdle front fence, no window flower boxes or chimney smoke, warm evening light inside.
2. **`established` (15 yrs):** Subtle weathered limewash, crisp striped mown lawn, paved limestone south garden terrace with bench and birdbath, two raised leafy vegetable beds, flowering perennial sprig beds, painted blue window flower boxes, white picket front fence with blue gate, mature fruit trees (`T_R05_1`, `T_R05_2`), glowing windows and coach lantern at night.
3. **`expanded` (28 yrs):** Exact same core massing and identity plus all four fixture additions — east `side_extension` (`3.5×6 m` lean-to wing), north gabled `porch` (`2.4×1.6 m`), north roof `dormer`, and SW timber `garden_shed` with rainwater barrel — linked by stepping stones, wider terrace, framed glass cold frame, and a third mature fruit tree (`T_R05_3`).
4. **`vacant` (45 yrs):** Identical expanded massing with cracked, damp-stained flaking plaster, mossy slipped pantiles, diagonal rough pine boarding nailed over windows, white notice placard on both blue doors, creeping ivy framing (without hiding) the patinated sundial, sagging picket gate and slats, overgrown weed-choked terrace/lawn, zero chimney smoke, and **zero lit windows or lanterns at night**.

## Scale and Infrastructure Approach

- Exact metric fidelity (`1 unit = 1 m`): `1.75 m` people, `1.9–2.15 m` doors, `3.0 m` storeys, `6.5 m` Mill Road macadam carriageway with worn wheel tracks and kerbstones, `5.0 m` rolled-gravel Orchard Lane, `1.8 m` / `1.5 m` raised flagstone footways (`+0.12 m` kerb), `1.1–1.3 m` property boundaries, `4–6 m` fruit trees, `10–14 m` street limes in cast-iron grates, `14–18 m` oaks, `9–12 m` riverside willows.
- Roads are built from `carriagewayPolygon()` and `footwayPolygons()` so the `6 m` filleted crossroads resolves cleanly without overlapping quads or seams, and the stone bridge deck matches Mill Road flush at `y = 2.55 m`.
- Distinct property boundaries (picket, stone wall, clipped hedge, timber fence) clearly divide public realm (carriageway, footways, Village Green `G01`, Riverside Meadow `P02`) from private gardens and working yards.

## Hamlet → Metropolis Scaling Argument

In a full production version of this **lost-future SimCity 4** architecture:
- **Near / Street zoom:** Real-time parametric 3D building assemblies with shared metric PBR atlases (`textures.ts`) deliver crisp close-up inspection, real moving sun shadows, and smooth 90° or free rotation.
- **Mid / District zoom:** Identical buildings batch static repeated elements (`InstancedMesh` for fences, windows, hedges, foliage cards, identical roof/trim kits) — as demonstrated in our pass-2 optimization, which dropped `far` draw calls from `7,929` → `2,841` and raised FPS from `20.7` → `47.8`.
- **Far / Metropolis zoom:** Switch distant city blocks to **load-time or build-time rendered orthographic isometric impostor atlases** (4 rotated angles × day albedo + night emissive + normal/depth maps, exactly like *SimCity 4* upgraded with deferred/relightable normals!) backed by instanced simplified masses for shadows — keeping frame times flat at 60+ FPS even across tens of thousands of parcels (`tile=4` = 16 neighborhoods / 240 buildings already runs at **175.0 FPS** at `1920×1080`!).

## Asset Pipeline & Cost Estimate *(estimate)*

Our hybrid specimen eliminates offline 3D-to-sprite baking for prototype agility by generating all PBR/sprig textures procedurally at load time (`~142 KB` code, zero external runtime PNGs, `1.17 MB` mood concept JPEG kept in `concept/`).

| Task | Estimated effort *(estimate)* | Notes |
|---|---|---|
| **New building variant** (within an existing family, e.g. new cottage roof pitch/window rhythm/signature prop + 4 states) | **0.5–1.5 agent-hours** (or **2–4 person-hours**) | Procedural grammar parameterization + 1 bespoke Canvas2D signature/sign texture if needed. |
| **New architectural family** (e.g. bakery terrace, schoolhouse, townhouse block, civic hall + plinth/roof/window rules + 4 states) | **4–8 agent-hours** (or **1–2 person-days**) | Custom roof/facade massing rules in `buildings.ts`, dedicated door/window cadence, night emissive map, and ground yard rules. |
| **Optional offline SC4-style pre-baked sprite impostor pass** (4 angles + normal/emissive per variant via headless Playwright) | **~10 s machine time/variant** (+ **1–2 person-days** one-time pipeline script) | Only needed when scaling to full metropolis density with very ornate meshes. |

## Result

All 12 captured shots are in `studio-a/shots/` (`1440×900`), with `metrics.json` measured at `1920×1080` (vsync disabled, Apple M1 Max, headless Chrome/Metal, **0 console errors**):

| View | Avg FPS | Avg Frame (ms) | p95 (ms) | Draw Calls | Triangles | Heap (MB) |
|---|---:|---:|---:|---:|---:|---:|
| `far` (200 m width, full village + hills + river) | **47.8** | 20.94 | 24.0 | 2,841 | 113,054 | 62.62 |
| `near` (56 m width, crossroads + R05) | **70.6** | 14.16 | 17.8 | 1,161 | 84,550 | 46.04 |
| `tile=4` (16 neighborhoods / 240 buildings) | **175.0** | 5.71 | 9.4 | 762 | 103,444 | 85.84 |

- **Source LOC:** `2,445` lines in `studio-a/src/` (limit `3,500`).
- **Asset payload (excluding `shots/`):** `~1.33 MB` (limit `20 MB`), `142 KB` runtime code.
- **Image-generator calls:** `1 / 20` (`concept/studio-a-concept.jpg`, logged in `ASSET_LOG.md`).
- **Pass 1 → Pass 2 improvement:** `far` FPS jumped `20.7 → 47.8` (`2.3×`), `near` jumped `33.8 → 70.6` (`2.1×`), `tile=4` jumped `77.3 → 175.0` (`2.3×`).

## What Didn't Work

1. **Initial river triangle winding** faced downward (`-y`), so backface culling hid the entire River Millbrook surface in the first capture; fixed by reversing triangle index order and extending river ends past the valley hills.
2. **Dark double-multiplied textures (`map * color`)** made macadam roads, slate roofs, stone masonry, and timber workshop walls muddy/charcoal on the first pass; resolved by lifting procedural albedo maps to high neutral values and tuning material tints.
3. **Smooth dodecahedron garden tufts & `DoubleSide` bent-normal tree cards:** Spherical flower clumps read like balls on the lawn (replaced with alpha-cutout botanical sprig cards), and single-plane bent normals flipped downward on backfaces at night creating pure-black card patches (resolved with paired front/back quads whose normals always point upward `+y`).
4. **R05 sundial placement at `eavesHeight - 0.66m`** was clipped by the overhanging gutter shadow at 30° SE elevation; lowered to `pTop + 2.54 m` with a raised octagonal limestone backing and compact `1.88 m` rear door for crisp unobstructed visibility in all 4 states.
5. **Unbatched picket fence slats and hedge cards** caused `7,929` draw calls at `far` zoom (`20.7 FPS`); converting slats, posts, hedge cards, vegetable rosettes, flower sprigs, and tree crown cards to `InstancedMesh` slashed draw calls by `>64%`.

## What It Does Not Prove / Uncertainties

- **Sub-45° SE fixture camera hides R05's primary north front door & dormer** behind the ridge line (visible via `Q`/`E` rotation; we added a matching blue rear garden terrace door beside the south-wall sundial so R05's blue-door identity reads from both angles).
- **`tile=4` uses simplified instanced masses** for the 15 replicated tiles (only the primary tile carries full architectural trim/hedges/foliage), so true metropolis-scale perf with heterogeneous detailed city blocks requires building out the sprite impostor LOD layer.
- **`far` FPS (`47.8`)** on Apple M1 Max Metal is slightly below the `50 fps` integrated-GPU target in `ART_DIRECTION.md` §10 primarily because building window units, quoins, and ridge/gutter parts are still individual meshes (`2,841` draw calls) rather than merged per building or baked into impostors.
- **`textureMB` (`40.23 MB` uncompressed RGBA estimate)** counts all procedural 512×512 PBR canvas sets; production should pack/share channels (ORM maps) or drop redundant bump textures at 256×256.
- **No integrated-GPU, seasonal palette, or multi-storey urban canyon test** has been run yet.
