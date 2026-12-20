# Studio C — Pixel Art Without Nostalgia as a Crutch

## Spike Summary

- **Question:** Can contemporary, palette-disciplined, integer-scaled 2:1 dimetric pixel art — without any 3D-to-pixel post-process filter or retro nostalgia tropes — represent Simwhere's living architectural miniature with high legibility, emotional warmth, convincing lifecycle storytelling, and strong performance at 1080p?
- **Method:** Built a pure software-rasterized 2:1 dimetric pixel-art renderer (`studio-c/src/`) in TypeScript with zero new dependencies:
  - Aligned logical pixel buffers (`rgba`, packed `material | normal`, `depth`, and `pickId` for pixel-perfect selection).
  - Pre-baked architectural, tree, bridge, and prop sprites with hue-shifted 5-step ramps, selective exterior edge darkening (`sel-out`), and deterministic seeding from `fixture/neighborhood.json`.
  - WebGL2 2D lighting compositor (`gl.NEAREST` only, with Canvas2D fallback) providing quantized normal-mapped sun/moon arcs, cool-indigo ambient shadows, golden-hour warmth, river reflections, Bayer 4×4 ordered dithering, and stepped amber pools from street/bridge/green lanterns and **occupied, lit** windows only (strict I11).
  - Pre-indexed animated River Millbrook water list + static scene bake (`rgba`/`meta` fast copy per frame) for high frame rates even on `far` and `tile=4`.
  - Deliberate integer pixel density tiers (`far`: native `s = 5 px/m` at `1×`; `mid`/`near`/`lifecycle`/`close`: hero `s = 8 px/m` grid blitted at exact integer `1×`/`2×`/`3×`/`4×`).
- **Result:** All 12 required shots captured cleanly at 1440×900 with zero console errors, passing the strict TypeScript build (`web/node_modules/.bin/tsc -p experiments/art-trials/studio-c/tsconfig.json`). Source totals **2,405 lines** (budget ≤ 3,500) with zero external runtime assets. On Apple M1 Max headless Chrome/Metal (1920×1080, vsync disabled), `metrics.json` reports:
  - `far` (`s=5`, `1×`, ~204 m): **189.1 FPS** (`5.29 ms` avg frame, `4.3 ms` renderMs, `51,946` animated water px)
  - `near` (`s=8`, `2×`, ~64 m): **333.1 FPS** (`3.00 ms` avg frame, `2.4 ms` renderMs)
  - `tile4` (`4×4` replication, `s=5`, `1×`): **283.2 FPS** (`3.53 ms` avg frame, `2.8 ms` renderMs)
- **What it does not prove:**
  - Software pixel rasterization of 100+ *unique* buildings rotating dynamically or zooming continuously has not been benchmarked on integrated-GPU / low-power laptop CPUs (only M1 Max headless Chrome).
  - Visual coherence of dense multi-storey urban blocks, elevated rail/tram networks, curved arterial roads, and diagonal buildings on an integer 2:1 grid remains untested.
  - True hand-pixeled sprite artistry by a veteran pixel artist would exceed procedural pixel rasterization in bespoke charm and asymmetrical micro-detail.

---

## Visual Philosophy

Contemporary pixel art works because **every pixel carries deliberate contrast, hue shift, and silhouette intent**, not because hardware forced low resolution. Studio C uses:

- **Hue-shifted material ramps** rather than flat RGB shading: sunlit highlights lean warm cream/ochre, shadows lean cool slate-indigo/violet, avoiding muddy gray shadows and neon retro primaries.
- **No harsh pure-black outlines:** selective exterior darkening (`sel-out`) darkens silhouette bottom/right borders lightly while keeping grass, mortar, and roof tile interiors clean and painterly.
- **Deliberate pixel density tiers:** `far` view re-rasterizes natively at `s = 5 px/m` (`1×`) rather than downsampling `s = 8 px/m`, preventing shimmering noise and preserving razor-sharp 1-pixel kerbs, roof ridges, windows, and people. Zooming in steps cleanly across integer pixel sizes (`1×`, `2×`, `3×`, `4×`).
- **Modern lighting that respects the grid:** WebGL2 operates strictly at logical pixel resolution (`floor(v_uv * u_logicalSize)`) using Bayer 4×4 ordered dithering for smooth dusk/dawn ramps, normal-mapped roof/wall/foliage planes, lantern pools attenuated softly on elevated foliage (`0.38×`) and boosted on roads (`1.2×`) and water (`1.6×`), and zero blurry post-process filters.

---

## How Buildings Tell Stories Across the 4 States (R05 — Moreau Cottage)

All four lifecycle states share the exact same `seed: 105` cottage massing, limewash plaster + terracotta pantile hue family, stone chimney, `#2d608e` Moreau blue front door (north wall) + matching blue rear garden door and north gate posts, and brass south-wall sundial with gnomon shadow:

1. **`new` (0 yrs):** Bright fresh plaster and crisp uniform clay tiles; bare tilled soil with furrowed grain; staked young sapling (`T_R05_SAP`); temporary split-rail construction fence with ochre twine stakes; excavated soil mound and stacked lumber pallet in the open yard; warmly lit windows at night.
2. **`established` (15 yrs, default):** Settled limewash patina; white picket fence with blue Moreau gate posts and lush rounded side hedges; planted flower beds along front and rear walls; two mature fruit trees (`T_R05_1`, `T_R05_2`) casting soft shadows; animated chimney smoke wisps; warm lace curtains and golden evening window glow.
3. **`expanded` (28 yrs):** Preserves the exact cottage core plus **accreted** 1-storey east side extension (`3.5×6 m`), north timber front porch (`2.4×1.6 m`), north gabled roof dormer, rear timber garden shed (`2.8×2.2 m`) grounded on a gravel pad with cast shadow, third fruit tree (`T_R05_3`), subtle mown lawn striping, and overflowing flower/veg beds.
4. **`vacant` (45 yrs):** Preserves the exact **expanded** massing so the player recognizes the same house decades later, transformed by neglect: desaturated stained plaster, grey-green roof moss and slipped tiles, diagonal nailed timber planks across every window, faded official notice paper with wax seal on both doors, creeping dark ivy climbing near the weathered sundial, sagging dull pickets, overgrown weed lawn and mossy gravel, cold chimney (**no smoke**), and **zero lit windows at night** while neighboring homes and streetlamps glow warmly around it.

---

## Scale and Infrastructure Approach

- **Unified world-meter metric:** `1 m = 16×8 px` diamond (`10 px` vertical height) at the hero `s = 8` tier and `10×5 px` (`6 px` height) at `far` (`s = 5`). People (`1.75 m` ≈ `17–18 px` hero / `10–11 px` far), doorways (`2.1 m`), storeys (`3.0 m`), Mill Road (`6.5 m` carriageway + `1.8 m` raised flagstone footways), Orchard Lane (`5.0 m` sandy-earth carriageway + `1.5 m` east footway), trees (`2.3 m` sapling up to `17.4 m` oak), and the stone two-arch Millbrook Bridge (`B1`) share consistent physical proportions.
- **Continuous filleted infrastructure:** Roads and footways are scanline-rasterized directly from `carriagewayPolygon()` and `footwayPolygons()` with 6 m filleted corners, concentric kerbs, subtle wheel-rut wear, and crosswalk stone setts — zero rectangular tile seams.
- **Strict public/private legibility:** Raised pale limestone footways and stone kerbs separate Mill Road from private front gardens, framed by distinct parcel boundaries (pickets, stone walls, lush continuous hedges, split rail fences) with openings precisely aligned to each building's front path.
- **Sunken River Millbrook & Mill foundation:** River surface renders at `y = 0.0 m`, visibly `2.5 m` below the valley floor (`y = 2.5 m`), crossed cleanly by Bridge B1's open semicircular arches and central cutwater pier, while M01 ("The Old Mill") extends battered stone masonry straight into the river beneath its turning Ø5.5 m wooden waterwheel.
- **Strict I11 compliance:** Only the 8 named residents (`P01..P08`) and 1 flour-sack handcart (`V01`) render; lit windows and chimney smoke respond strictly to fixture `occupied` / `litAtNight` state.

---

## Hamlet → Metropolis Scaling Argument

In a 2:1 dimetric pixel-art engine, scaling from a 15-building hamlet to a dense metropolis is **an atlas + density-tier problem**, not a polygon-budget problem:

- **Sprite caching & instancing:** Unique building states are rasterized once into compact indexed/RGBA+normal sprite sheets (typical cottage `~180×150 px`). A metropolis of 5,000 buildings drawn from ~250 cached building variants + palette swaps costs almost zero extra geometry memory — rendering becomes a simple sorted quad/sprite blit pass (which naturally batches into WebGL2 instanced sprites for tens of thousands of buildings at 60 FPS).
- **Explicit multi-tier pixel densities:** Rather than shrinking sprites with blurry mipmaps, adding one more authored overview tier (`s = 2 px/m` district view and `s = 1 px/m` regional pixel map) keeps silhouettes crisp, color-coded by use, and shimmering-free at metropolitan zoom-out while preserving the tactile `s = 8` hero view up close.
- **Dynamic sampling & baked ground chunks:** Static ground chunks (`256×256` px tiles) bake roads/terrain/shadows once per edit; only animated water indices, vehicles, pedestrians, and smoke update per frame. At city scale, lighting can switch to a half-res lightmap texture (`gl.NEAREST`) for dozens of street/district light pools without per-pixel loop cost.

---

## Asset Pipeline & Cost Estimate

All runtime graphics in Studio C are currently **100% deterministic procedural pixel rasterizers** in TypeScript (no external PNG atlases downloaded at runtime; total `studio-c/` asset payload excluding `shots/` is ~**0 MB**; `transferKB` in dev mode is JS bundle only, ~`755 KB`).

**Estimate** (for a production hybrid pipeline pairing procedural massing/normal baking with hand-finished pixel polish — *estimates only, not measured production rates*):

| Work item | Agent / automation hours *(est.)* | Human pixel-artist polish *(est.)* | Notes |
|---|---|---|---|
| New **building variant** (same family, new proportions/props/palette) | 0.5 – 1.5 hrs | 1 – 3 hrs | Grammar tweaks + sprite bake + sel-out/window/detail pass at `s=8` & `s=5` |
| New **architectural family** (e.g., civic hall, bakery row, railway station) | 3 – 6 hrs | 8 – 16 hrs | Full grammar, roof profile, 4 lifecycle states, 4 yaw rotations (or mirrored pair), night emissive & normal verification |
| Optional concept sheet (`image-generator`) | 0.1 – 0.2 hrs | — | Used here for mood reference only (2 calls logged in [ASSET_LOG.md](ASSET_LOG.md)) |

---

## Controls & URL Contract

- **URL params:** `view=far|near|lifecycle`, `time=0..1`, `paused=0|1`, `hud=0|1`, `state=new|established|expanded|vacant`, `select=R05`, `tile=N`.
- **`window.__TRIAL__`:** full implementation (`ready`, `setView`, `setTime`, `setPaused`, `select`, `setLifecycleState`, `setHudVisible`, `stats`).
- **Interactive:** drag to pan, mouse wheel or `+`/`-` for integer pixel zoom steps, `Q`/`E` for 90° camera rotation (inspect R05's north front door & porch directly!), click building to select, `N` or bottom-right slider for time of day, `1`–`4` to switch R05 lifecycle state, `Esc` to deselect.

---

## What Didn't Work (Iterative Fixes)

1. **First-pass tree canopy gap:** Initial `trunkTop` rose slightly above the canopy's lower skirt lobe (`oak` height ratio mismatch), leaving flat exposed trunk tops. Fixed by calculating tapered trunks from the canopy centroid down, adding angled V-branches, and anchoring overlapping lower skirt lobes directly over the fork.
2. **Vertical-striped parcel hedges:** Drawing hedges as 1-pixel columns with rounded world-step sampling created comb-like black gaps. Fixed by stamping thick overlapping leafy pixel ellipses continuously along each edge.
3. **Boxy terraced hills with notches:** Early sparse `cell = 2.0` contour quads produced jagged dark triangular gaps on SE slopes and voxel-stair edges. Replaced with continuous per-pixel analytic contour bands and finite-difference slope normals in `terrain.ts`.
4. **Slow `far` frame time (`43.9 ms` / `22.8 FPS`):** Scanning all 2.07 million pixels every frame for water shimmer plus copying all 4 full-screen buffers (`18.6 MB`) throttled `far` @ 1080p. Pre-indexing only visible water pixels (`51,946 px`) and copying only `rgba` + `meta` per frame sped `far` up to **189.1 FPS** (`5.29 ms`).
5. **Over-bright meadow highlights & flat gable triangles:** Lowered peak daytime sun/ambient balance so meadow grass remains rich sage-emerald, and added plaster grain, bargeboard shadows, tie beams, and small louvered attic vents to gable triangles.
6. **Favicon 404 console error:** Added `<link rel="icon" href="data:," />` in `index.html`.
7. **Concept art copy restriction:** The two `image-generator` subagents wrote JPG outputs into their own sandboxed artifact directories which cannot be copied directly from this sandbox into `studio-c/concept/` (logged accurately in [ASSET_LOG.md](ASSET_LOG.md)).

---

## Uncertainties & Fixture Observations

- **Fixture observation (`R05` door orientation vs. camera):** `R05` sits south of Mill Road with `frontEdge: "north"`, placing its primary door (`#2d608e`) on the north wall facing *away* from the default SE→NW camera, while its signature says *"blue door, sundial on the south wall"*. Studio C renders the primary blue door + porch on the north wall (inspectable via `Q`/`E` rotation), adds matching Moreau blue gate posts on the north picket fence, and includes a matching blue rear garden door beneath the south-wall brass sundial so R05's identity reads unmistakably from both SE and NW.
- **Fixture observation (`lifecycle` framing width):** `R05`'s parcel spans `18×28 m`, putting its rear `garden_shed` ~18 m from cottage center along screen X. At `30 m` width the shed clips off-screen; Studio C frames `lifecycle` at `s=8, 3×` (`~42 m` @ 1440px, nudged `+4.5 m` south) so the road, porch, cottage, east wing, all 3 trees, and rear shed compose cleanly together.
- **Continuous lighting vs. palette purity:** The WebGL2 shader multiplies and adds continuous floating-point warm light onto strictly quantized albedo ramps; while visually contemporary and crisp at integer pixel edges, final pixel colors at dusk/night are not clamped to a fixed 64-color master LUT. A future iteration could add an optional Bayer-dithered palette snap pass for purist palette-locked output.
- **Hand-painted silhouette ceiling:** Algorithmic pixel rasterization excels at clean architectural geometry, courses, kerbs, and consistent 4-way rotation, but organic irregularities (sagging ridge lines, crooked chimneys, asymmetrical cottage roof moss, lively 4-direction character animations) would benefit from artist-authored pixel overrides on hero landmarks.
