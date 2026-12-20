# Shared Neighborhood Fixture — Mill Road & Orchard Lane

This fixture defines the single controlled neighborhood used by **all three studios** (Studio A, Studio B, Studio C) and the reference viewer so visual directions can be compared fairly.

## Coordinate System & Scale Rules

- Units: **meters** (`1.0 = 1 m`)
- Axes: `+x` = east, `+z` = south, `+y` = up
- Valley floor elevation: **`y = 2.5 m`** (exact inside flat zones)
- River water surface: **`y = 0.0 m`**

| Element | Dimension (m) |
|---|---|
| Person height | 1.75 m |
| Doorway | 2.1 m × 1.0 m |
| Storey height | 3.0 m |
| Main carriageway (Mill Road) | 6.5 m |
| Lane carriageway (Orchard Lane) | 5.0 m |
| Main footway (both sides, x ∈ [0, 100]) | 1.8 m |
| Lane footway (east side) | 1.5 m |
| Garden fence | 1.1 m |
| Hedge | 1.2 – 1.6 m |
| Fruit tree (garden) | 4 – 6 m |
| Street tree (lime) | 10 – 14 m |
| Oak (Village Green) | 14 – 18 m |
| Willow (Riverside Meadow) | 9 – 12 m |

## Files

- `neighborhood.json` — Declarative source of truth: terrain, flat zones, river control points, roads, architectural families, 15 buildings (12 residential + C01 shopfront + W01 workshop + M01 watermill), 4 lifecycle states, frozen seeded landscape (trees, benches, lamps, notice board, hedgerows), 8 named people, 1 handcart, camera presets, time presets.
- `fixture.ts` — Pure TypeScript loader and terrain helpers (no Three.js): `FIXTURE`, `heightAt(x, z)`, `isFlatBuildable(x, z)`, `riverCenterline()`, `distToRiver(x, z)`, `riverCenterXAtZ(z)`, `mulberry32(seed)`.
- `geometry.ts` — Pure TypeScript geometry helpers:
  - `carriagewayPolygon()` — single continuous filleted cross polygon for Mill Road + Orchard Lane (6 m corner radius at X1, 15° arc steps)
  - `footwayPolygons()` — 4 concentric quadrant footway polygons (NW, SW, NE, SE)
  - `bridgeDeckRect()` — stone bridge B1 deck (x 108..138, 7.5 m wide)
  - `computeBuildingGeometry(b)` — parcel-aligned footprint, facing angle, door position, front path to footway/road edge, and addition rectangles (`side_extension`, `porch`, `dormer`, `garden_shed`) for each lifecycle state
  - `publicGreenPaths()`, `riversideFootpath()`, `cameraPoseForView(view)`
- `siteplan.svg` / `siteplan.png` — Top-down generated plan showing terrain contours, water, continuous roads, parcels, footprints, landscape items, and inhabitants.
- `specimen-contract.md` — Contract for `window.__TRIAL__` and URL query parameters.

## Non-Flat Exception

Only **M01 ("The Old Mill")** east of `x = 110` stands on the sloping riverbank with stone foundations extending down to the river. Its Ø5.5 m waterwheel sits on the east facade at `[115.2, 2.0, 32.0]`. Every other building and ordinary road occupies flat valley floor (`y = 2.5`).

## Lifecycle Subject: R05 (Moreau Cottage)

R05 is the showcase subject for the four lifecycle states while preserving persistent identity (seed 105, blue door `#2d608e`, sundial on the south wall, main cottage massing):
1. `new` — 0 yrs, fresh materials, bare soil, sapling, temporary fence, pallet/soil heap
2. `established` — 15 yrs (default), settled patina, planted beds, hedge, lit at night
3. `expanded` — 28 yrs, adds east side extension (3.5×6 m), front porch (2.4×1.6 m), front dormer, rear garden shed
4. `vacant` — 45 yrs, same expanded massing, notice on door, closed/boarded windows, overgrowth, never lit at night

## Validation & Regeneration

From `experiments/art-trials/`:
- `node tools/generate-landscape.mjs` — Regenerates the deterministic `landscape` section in `neighborhood.json`
- `node tools/validate-fixture.mjs` — Asserts all geometric, containment, river, bridge, door, and path invariants
- `node tools/siteplan.mjs` — Renders `fixture/siteplan.svg` and captures `fixture/siteplan.png`
