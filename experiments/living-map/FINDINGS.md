# Living Map laboratory findings

These notes are the author's assessment of the laboratory specimens. They are **not** independent human recognition scores. No unfamiliar viewers were tested. The Living Map remains a proposal.

## What was investigated

Whether a quieter terrain, continuous dark infrastructure, distinct architectural grammars, and independently composable building states can make a neighborhood readable without overlays.

Mid-experiment inspiration images arrived: clean isometric cities with pale ground, continuous roads, and buildings that hold a local colour. Those images were treated as information-design references, not as assets or a style to copy. The useful lesson was hierarchy: quiet ground, unmistakable networks, and destinations that read by colour and silhouette together. Generic isometric city-builder styling, sci-fi props, and copied illustration language were not adopted.

A later pass asked the laboratory to sit closer to five supplied isometric illustrations. The shared language taken from those images was a light surround, a light-gray plinth, white or pale walls, saturated roofs and facade bands, dashed roads, simple round trees, and high-key lighting. Specific buildings, props, and layouts from the references were not copied.

Three treatments were compared on the same authored scenes:

1. Graphic architecture
2. Painted architectural model
3. Living cartography

## What was built

- Architectural catalog covering detached houses, duplexes, terraces, apartments, shops, workshops, factories, civic buildings, barns, mixed-use, courtyard housing, mid-rise, and a tower
- Four controlled specimens: Mixed Neighborhood, Street Through Time, Unequal City, Dense Neighborhood
- Laboratory controls for palette, contrast, detail, lighting, scale, and evaluation modes
- Shareable URL settings and a reset

All scenes are authored fixtures. Scripted walkers, vans, and carts are experimental motion, not simulation.

## Treatments compared

Painted architectural model kept more warmth: pale plaster walls, semantic roofs, door and awning accents.

Graphic architecture made function easier to name at a glance because whole masses carried colour. It also made buildings look more like tokens than crafted places.

Living cartography reduced close detail and kept the same functional colours. At city view it was close to the painted treatment; the stronger scale change is more useful at regional distance.

## Observations

Author inspection of the captured stills, not a timed recognition study:

- **Recognition.** At city view, residential terracotta roofs, commercial teal shopfronts, industrial blue sawtooth masses, and civic gold halls were usually separable. Mixed-use sat between commercial and residential. Agricultural barns were the weakest colour case: the starting gold-ochre sat too close to civic gold, so the laboratory shifted barns toward a darker brown. Silhouette still does more work for barns than colour alone.
- **Infrastructure.** Dark continuous roads remained followable through the mixed and dense specimens. Pale road edges helped separate carriageway from lots. Parking and industrial aprons stayed lighter and did not read as through-routes.
- **Grayscale.** Roads remained traceable. After the lighting and value retune, mixed-city roofs separated more clearly: industrial about 78, barns about 121, residential about 140, shops about 154, civic about 185. Shops and houses are still closer than the other families. Silhouette still does important work.
- **Silhouette.** Industrial roofs, chimneys, civic towers, terraces, and taller housing remained recognizable. Detached houses, shops, and some apartments collapsed toward similar blocks. Shop awnings helped only when the camera saw the front.
- **Condition and occupancy.** These dimensions can be authored independently, and the unequal-city fixture includes the requested counterexamples. At city view, neglect, vacancy, and investment were still too quiet. Neighborhood view revealed porches, gardens, belongings, boards, weeds, and scaffolding more clearly. Vacancy is not yet reliably distinct from a tidy occupied house at city distance.
- **Persistent identity.** Street epochs keep building IDs, door hues, and core masses. A workshop conversion keeps the sawtooth mass and adds a shopfront. Later epochs currently jump rather than accumulate every earlier change; that is a laboratory limitation.
- **Density.** In the dense specimen, roads remained visible between blocks. Terracotta roofscapes became repetitive. Height and roof type separated apartments and towers from houses better than colour did.
- **Night.** Functional roof colours survived. Lit windows marked occupancy. Dark vacant or abandoned buildings were easier to notice at night than by day.
- **Emotional character.** Painted treatment felt more like a crafted model. Graphic treatment felt clearer and less particular. Individual houses are still more alike than a twenty-year street should be.
- **Catalog.** After packing by actual footprint, all 21 catalog buildings sit on the plinth. The catalog remains a comparison board, not a neighborhood.
- **Inspiration pass.** Pale ground, darker roads, stronger local colour, and flatter lighting moved the laboratory closer to the inspiration hierarchy. The first retry still left walls and ground gray because Three.js 0.172 Lambert lighting divides by π. After scaling lights by π and trimming exposure, painted walls and ground read as cream, and roofs kept local colour. The laboratory still does not copy the inspiration illustrations.
- **Illustration restyle.** A later pass moved the surround and plinth to light gray, raised the camera toward a true isometric elevation, added dashed centre lines and zebra crossings, brightened round trees, and gave taller buildings facade bands, larger windows, and modest setbacks. Painted treatment now reads as white walls with coloured roofs; graphic treatment reads as coloured masses. The city is brighter and closer to the supplied illustrations, while remaining an original laboratory specimen. Trees are still simpler than the references, and house masses remain repetitive.

## What improved readability

- Quiet, light terrain as negative space
- Dark continuous roads
- Semantic roof colour plus distinct silhouettes
- Shop awnings and industrial sawtooth roofs
- Reducing high-frequency surface texture
- Keeping walls lighter than the ground
- Correcting HSL authoring to sRGB so palette values mean what they say
- Raising ambient fill so authored colours survive lighting
- Scaling Three.js 0.172 Lambert lights by π so pale plaster and ground display at their authored values

## What compromised readability

- Civic gold and agricultural ochre when too close
- Similar gray walls and similar house masses
- Weak city-view condition cues
- Catalog layouts that crowded the plinth edge
- Heavy shadows that muddied the quiet ground
- Relying on colour when grayscale values were too similar
- Treating Three.js `setHSL` as sRGB when the default working space is linear, which first crushed then, after correction, required a lighting retune
- Leaving Lambert lights unscaled in Three.js 0.172, which made cream plaster and pale ground display as gray
- Over-bright π-scaled lighting, which clipped walls and ground to pure white and flattened form

## Variables with the greatest apparent influence

1. Terrain quietness and lightness
2. Road value contrast
3. Roof or mass semantic colour
4. Silhouette grammar
5. Shadow weight and ambient fill
6. Viewing scale / detail drop-off

Material complexity and surface texture mattered less than those.

## Performance

Measured on Apple M1 Max, headless Chrome/Metal, 1440×900, vsync disabled, `tools/capture.mjs`. These are laboratory scenes of 15–21 buildings, not a town-scale city. Later runs on the same machine varied.

| View | Avg FPS | Min FPS | Draw calls | Triangles |
| --- | ---: | ---: | ---: | ---: |
| Mixed neighborhood, city | 281.6 | 44.5 | 142 | 7,390 |
| Dense neighborhood, city | 323.0 | 173.7 | 164 | 9,940 |
| Catalog, regional | 313.6 | 221.8 | 136 | 3,590 |

The illustration restyle added windows, facade bands, road dashes, and fuller trees, so triangle counts rose. One mixed-city sample dropped to 44 fps during the capture window; later samples recovered above 140 fps. Earlier runs on the same machine included mixed-city averages above 400 fps. These numbers are not comparable to the art-trials 1920×1080 far-view baseline, and they do not prove the 50 fps integrated-GPU bar.

## Unresolved hypotheses

- How much colour is still needed if silhouette and value separation improve
- Whether mixed-use should keep a residential roof and a commercial ground floor, or a blended roof
- How strongly vacancy should read at city view without looking abandoned
- Whether property edges should be visible in ordinary play
- Whether Living Map should refine or replace the Museum Architectural Miniature
- Whether cream walls and pale ground can stay readable without flattening architectural form

## Next investigation

1. Strengthen grayscale value steps between functional families.
2. Make vacancy, repair, and neglect readable at city view without stereotyping.
3. Increase house-to-house identity without losing category recognition.
4. Run unfamiliar-viewer recognition tasks on the same cameras.
5. Re-measure performance on the integrated-GPU baseline at 1080p.
6. Keep cream walls and pale ground without clipping or flattening form.

## Decisions requiring director approval

- Whether to continue Living Map as a refinement of the miniature, or keep it experimental
- Whether semantic colour should live on roofs, masses, or both
- Whether agricultural buildings need a dedicated palette role
- Whether any of these treatments should influence production art direction

No production direction is recommended for adoption from this spike alone.
