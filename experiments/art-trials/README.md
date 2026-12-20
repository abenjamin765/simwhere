# The Art Direction Trials

## Question

Which visual philosophy best gives *Simwhere* a distinctive, legible, warm, scalable, and sustainable visual identity from rural hamlet to metropolis — without falling into the "3D board game" look of the M1 Diorama prototype?

## Method

We established a single controlled neighborhood fixture (**Mill Road & Orchard Lane**, [fixture/README.md](fixture/README.md), [fixture/siteplan.png](fixture/siteplan.png)) with 15 buildings (12 residential across 3 families, shopfront `C01`, workshop `W01`, riverbank watermill `M01`), continuous filleted roads and footways, stone bridge `B1`, Village Green `G01`, 55 seeded trees, 15 lamps, 8 named people, and 1 handcart.

Three independent Gemini-powered agents built isolated browser specimens under identical constraints ([BRIEF.md](BRIEF.md), ≤3,500 LOC, ≤20 MB assets, ≤20 image-gen calls, zero new dependencies, shared `window.__TRIAL__` contract):

- **Studio A** ([studio-a/README.md](studio-a/README.md)) — *The lost future of SimCity* (illustrated isometric 3D hybrid + planned impostor tier)
- **Studio B** ([studio-b/README.md](studio-b/README.md)) — *The living architectural model* (handcrafted 3D walnut-plinth miniature)
- **Studio C** ([studio-c/README.md](studio-c/README.md)) — *Pixel art without nostalgia as a crutch* (2:1 dimetric software pixel buffer + WebGL2 Bayer lighting)

A separate **Independent Art Reviewer** built the production bundle, freshly captured all 46 screenshots and `metrics.json` benchmarks (Apple M1 Max, headless Chrome/Metal, 1920×1080, vsync off), ran 25% blurred squint tests and interactivity probes, and inspected every image blind before reading studio READMEs.

## Result

- **Interactive comparison page:** [index.html](index.html)
- **Independent review:** [review/REVIEW.md](review/REVIEW.md)
- **Consolidated metrics:** [review/metrics-summary.json](review/metrics-summary.json)
- **Squint test grid:** [review/squint/squint-grid.png](review/squint/squint-grid.png)

| Rank | Specimen | Weighted Summary | `far` FPS (M1 Max) | `far` Draw Calls | LOC | Assets (excl. shots) |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Studio B — Living Architectural Model | 7.74 / 10 | 40.8 | 3,628 | 2,611 | 1.87 MB |
| 2 | Studio C — Pixel Art Without Nostalgia | 7.66 / 10 | 230.0 | 1 | 2,405 | 0.16 MB |
| 3 | Studio A — Lost Future of SimCity | 7.14 / 10 | 45.0 | 2,841 | 2,445 | 1.28 MB |
| 4 | Baseline — M1 Diorama | 6.14 / 10 | 294.0 | 507 | — | — |

All existing project files under `web/`, `docs/`, `experiments/visual-studies/`, `AGENTS.md`, and `README.md` were preserved untouched.

## What this does *not* prove

- Does not measure integrated Intel UHD 620, Safari, Firefox, Windows, Linux, or Tauri WebView performance (only Apple M1 Max headless Chrome/Metal).
- Does not measure static-mesh-merged Studio A/B draw-call optimizations or Studio C live pan/zoom CPU re-bake latency.
- `tile=4` benchmarks are not apples-to-apples across studios (see caveats in [review/REVIEW.md](review/REVIEW.md)).
- Does not test curved arterial roads, multi-storey urban canyons, seasonal shifts, or slope-aware construction outside the riverbank watermill.
- Does not merge or modify the main `web/` renderer — **stopped at the decision point awaiting director approval**.

## How to Run

```bash
# Comparison page + all three studio specimens (dev, port 5180)
cd experiments/art-trials
TRIAL_ID=main ../../web/node_modules/.bin/vite --port 5180 --strictPort

# Baseline Diorama preview (from web/, port 5179)
cd web
../web/node_modules/.bin/vite preview --outDir ../experiments/art-trials/.baseline-dist --host 127.0.0.1 --port 5179 --strictPort
```
