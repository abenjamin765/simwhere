# Instructions for documentation contributors

Project docs live in this Astro site. Edit MDX in `handbook/`. The repository-root `AGENTS.md` is still binding for game work.

- Keep Vision, Game design, Simulation model, Art direction, Architecture, and Roadmap as the canonical specifications. Avoid duplicate long write-ups.
- Later-horizon pages may hold proposed material. Mark Proposed, Hypothesis, and Open honestly. Do not silently redefine accepted invariants.
- Evidence pages record demonstrations. They do not change a Decided item by themselves.
- If a consequential requirement changes, update the owning page and `handbook/decisions/index.mdx`.
- If you add a page, add it to the sidebar in `src/nav.ts`.
- Handbook components are auto-imported. Do not add per-page imports for `DesignStatus`, `ObjectRelationships`, `Lifecycle`, `SimulationSpecimen`, `DesignPrinciple`, or `RelatedDecisions`.
- Run `npm run build` after edits and check navigation and internal links.
- Do not alter game code from this site alone.
