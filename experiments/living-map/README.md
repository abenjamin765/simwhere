# The Living Map — Art Laboratory

Spike for the proposed Living Map art direction. **Not adopted.** Does not change the production renderer, The Valley, or the canonical simulation.

## Question

Can a quieter, more semantic architectural language make function, infrastructure, density, condition, occupancy, and persistent identity readable from the world itself, without overlays?

## Method

An isolated Three.js laboratory in this directory renders authored specimens, not simulated cities.

- Shared geometry, five scenes, three comparable treatments
- Composition layers: grammar → seeded identity → amenities → condition → occupancy
- Evaluation modes: normal, grayscale, silhouette, squint, colour-vision approximations, day/dusk/night, seasons
- Camera scales: regional, city, neighborhood
- Scripted motion, labelled as experimental

Treatments:

| Treatment | Intent |
| --- | --- |
| Graphic architecture | Entire masses carry semantic colour; quietest terrain |
| Painted architectural model | Pale plaster walls; semantic roofs and accents |
| Living cartography | Same language with stronger scale-dependent simplification |

Inspiration images supplied during the spike were used as information-design references: pale ground, continuous roads, and buildings that hold a local colour. A later restyle moved the laboratory closer to five supplied isometric illustrations: light surround, light-gray plinth, pale walls, saturated roofs, dashed roads, and simple round trees. Those images were not copied as assets, buildings, or layouts.

## How to run

```bash
cd experiments/living-map
../../web/node_modules/.bin/vite --port 5194 --strictPort
```

Open `http://127.0.0.1:5194/`.

Useful URLs:

- Catalog: `?scene=catalog&scale=regional&treatment=painted`
- Mixed neighborhood: `?scene=mixed&scale=city&treatment=painted`
- Graphic mixed: `?scene=mixed&scale=city&treatment=graphic`
- Street epochs: `?scene=street&epoch=0` … `epoch=4`
- Unequal city: `?scene=unequal`
- Dense neighborhood: `?scene=dense`
- Hide HUD: `hud=0`

Capture comparable stills:

```bash
node tools/capture.mjs
```

## Result

See [FINDINGS.md](FINDINGS.md) and `shots/`.

Recommended laboratory treatment for further inspection: **Painted architectural model**, roofs + accents, city scale, terrain lightness ~0.79, road contrast ~0.90. Graphic architecture is the clearer functional read; painted keeps more architectural warmth.

This is a recommendation for continued experiment, not a production adoption.

## Director handoff

- **Launch:** commands above. Laboratory only; production renderer unchanged.
- **Files:** `src/` laboratory, `shots/` comparable captures, `tools/capture.mjs`, this README, `FINDINGS.md`.
- **Recommended settings:** painted, roofs + accents, city scale. Compare the same cameras against graphic and cartographic.
- **Screenshots:** `shots/mixed-city-painted.png`, `shots/mixed-city-graphic.png`, `shots/mixed-city-cartographic.png`, `shots/catalog-regional-painted.png`, `shots/mixed-grayscale.png`, `shots/mixed-silhouette.png`, `shots/unequal-city.png`, `shots/dense-city.png`, `shots/street-epoch-0.png`, `shots/street-epoch-4.png`.
- **Weaknesses:** city-view vacancy and condition remain quiet; houses are too alike; shops and houses are still close in grayscale; catalog is a comparison board with unused plinth space.
- **Performance:** M1 Max laboratory numbers in `FINDINGS.md`. They do not prove the 50 fps integrated-GPU bar.
- **Unverified:** unfamiliar-viewer recognition, Safari/Firefox/Windows/Linux/Tauri, production renderer behaviour, autonomous simulation.
- **Needs approval:** whether Living Map continues, whether colour lives on roofs or masses, whether agriculture needs its own palette role, and whether any treatment should influence production art direction.

## What this does not prove

- Unfamiliar-viewer recognition scores
- Integrated-GPU, Safari, Firefox, Windows, Linux, or Tauri performance
- Production renderer behaviour
- That The Living Map should replace Museum Architectural Miniature
- Autonomous simulation: all motion and specimen states are authored

## Files

- `src/` laboratory, grammars, scenes, evaluation
- `shots/` comparable captures and `metrics.json`
- `tools/capture.mjs` Playwright capture using the existing Chrome + `web/node_modules`
