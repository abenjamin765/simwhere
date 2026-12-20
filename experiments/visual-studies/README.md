# Visual Identity Explorations — Three Treatments of The Valley

## Question
Which visual philosophy best achieves the goals of *The Diorama* — distinctive handmade beauty, museum-miniature intimacy, effortless simulation legibility at both far and near zoom, and atmospheric day/night presence — without falling into generic low-poly or sterile architectural rendering?

## Method
We built the same 48×48 valley geography (winding river, stone bridge, riverbank Old Mill, country road, gentle hills, woodland groves, and a small emerging village of 6 cottages, 2 workshops, a passing cart, and a resident walker) and rendered it under **three genuinely distinct visual philosophies** from identical camera targets and lighting times (`capture_studies.mjs`):

1. **Treatment A — Museum Architectural Miniature (`?study=miniature`)**
   - **Boundary:** Finite beveled dark-walnut wooden plinth with brass trim and visible geological strata cut-edge (topsoil → ochre clay → limestone), resting on a softly lit dark-neutral gallery table.
   - **Camera:** Orthographic isometric (33° elevation).
   - **Materials & Architecture:** Hand-textured warm limewash plaster, clay roof tiles, stone foundations, timber trim, slight organic roof/wall imperfection, flocked-felt meadow, glossy resin-like river water.
   - **Vegetation:** Sculpted multi-lobe rounded model-tree crowns in harmonious olive/sage/chartreuse.

2. **Treatment B — Illustrated Storybook Diorama (`?study=storybook`)**
   - **Boundary:** Warm painted parchment backdrop and pale paper mount (no dark plinth).
   - **Camera:** Steeper orthographic (39° elevation) for illustrated-almanac readability.
   - **Materials & Architecture:** Taller whimsical proportions (1.24× wall height, 1.34× steeper gables), gouache watercolor paper grain, subtle dark-sepia ink edge accents, lavender shadow tint.
   - **Vegetation:** Billowy painterly gouache puffs with warm blossom accents.

3. **Treatment C — Continental Model Railway (`?study=railway`)**
   - **Boundary:** Continuous rolling foothills extending out beyond the 48×48 footprint into aerial-perspective distance fog.
   - **Camera:** Narrow-FOV telephoto perspective (23° FOV, 26° elevation) for subtle foreshortening and tilt-shift miniature lens feel.
   - **Materials & Architecture:** Lower, more realistic model-railway proportions (0.92× height), weathered slate & timber vernacular, crisp higher-contrast outdoor sun.
   - **Vegetation:** Tiered alpine/spruce conifer groves in deeper forest greens.

## Captured Comparison

| Treatment | Overview (Noon) | Close-up (Noon) | Night |
|---|---|---|---|
| **A · Museum Miniature** | ![A Overview](screenshots/study-miniature-overview.png) | ![A Close-up](screenshots/study-miniature-closeup.png) | ![A Night](screenshots/study-miniature-night.png) |
| **B · Storybook Diorama** | ![B Overview](screenshots/study-storybook-overview.png) | ![B Close-up](screenshots/study-storybook-closeup.png) | ![B Night](screenshots/study-storybook-night.png) |
| **C · Model Railway** | ![C Overview](screenshots/study-railway-overview.png) | ![C Close-up](screenshots/study-railway-closeup.png) | ![C Night](screenshots/study-railway-night.png) |

## Result & Selection
**Selected direction: Treatment A — Museum Architectural Miniature.**

### Why Treatment A wins
- **Unmistakable identity:** The walnut plinth, brass hairline, and layered soil/rock cut-edge immediately communicate "precious handcrafted miniature" before any interaction occurs.
- **Superior night & twilight drama:** Against the dark-neutral gallery table, illuminated amber windows and doorway lantern pools glow warmly without competing with a bright parchment background (Treatment B) or washing out in distance fog (Treatment C).
- **Best construction legibility:** Orthographic 33° projection preserves crisp parallel alignment for laying roads and judging lot frontage, while sculpted rounded tree clusters avoid the faceted low-poly silhouette risk observed in Treatment C's conifer cones.

### Tradeoffs accepted
- **Finite edges vs. infinite horizon:** A plinth makes the 48×48 boundary explicit rather than pretending the world continues forever. This aligns well with *The Valley* first playable, though when the game scales to town/region size in M5+, the plinth edge should smoothly transition or sit further out.
- **Ink outlines (from Treatment B):** Tested and found slightly noisy on small close-up details in WebGL without custom depth-normal edge shaders; omitted for M1 in favor of strong value/material contrast (warm plaster + terracotta roofs + soft PCF shadows).

## What this does *not* prove
- Does not yet test seasonal palette shifts (autumn ochre, winter frost) or metropolis-scale (2k+ buildings) visual density.
- All three studies remain live in the prototype (press `V` or append `?studies=1` to compare interactively).
