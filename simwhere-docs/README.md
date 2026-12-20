# Simwhere docs

Authoritative project documentation for Simwhere, published as an Astro MDX handbook.

MDX sources live in `handbook/`. Shared authoring components live in `components/`. Interactive teaching models live in `specimens/`. Binding agent workflow stays in the repository-root `AGENTS.md`.

Handbook pages can use these components without importing them:

- `<DesignStatus value="accepted" />`
- `<ObjectRelationships object="power-company" />`
- `<Lifecycle object="power-company" />`
- `<SimulationSpecimen id="utility-expansion" />`
- `<DesignPrinciple ref="delegate-operations" />`
- `<RelatedDecisions ids={["D-002", "P-001"]} />`

## Local preview

```sh
npm install
npm run dev
```

Open the URL Astro prints (usually http://localhost:4321).

## Build

```sh
npm run build
npm run preview
```

Static output is written to `dist/`.

## Maintenance

- Edit the owning MDX page. Do not keep a second copy of the same specification.
- Canonical pages are Vision, Game design, Simulation model, Art direction, Architecture, and Roadmap.
- Later-horizon pages are proposed unless a canonical doc already decided the point.
- If a Decided item changes, record the proposal, get director approval, and update the decision register in the same change.
