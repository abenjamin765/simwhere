# Studio A — Asset Log

## Image-Generator Calls (1 / 20 used)

| # | Output file | Prompt summary | Post-processing | Used in runtime specimen? |
|---|---|---|---|---|
| 1 | `concept/studio-a-concept.jpg` | True orthographic isometric SE-looking-NW architectural illustration concept art of Mill Road & Orchard Lane (pre-automotive, macadam lane with cobbled kerbs, gravel orchard lane, corner shopfront, joinery workshop, stone watermill with waterwheel, two-arch stone bridge, cottages/townhouses/longhouse with fenced gardens). | Saved as JPEG output directly from `image-generator` subagent (no crop/filter). Copied to `studio-a/concept/studio-a-concept.jpg`. | No — mood & palette reference only. |

## Procedural Load-Time Baked Textures (`src/textures.ts`)

All runtime surface textures, bump maps, roughness maps, window interiors, night-emissive maps, shopfront glazing, signage, sundial, botanical foliage sprig atlases, lamp halos, AO discs, and water bump ripples are deterministically synthesized at load time via HTML5 Canvas2D seeded by `mulberry32`. Zero external image downloads in the runtime specimen.
