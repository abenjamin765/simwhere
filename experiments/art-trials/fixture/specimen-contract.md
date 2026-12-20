# Specimen Contract (`window.__TRIAL__`)

Every Art Direction Trial specimen (`reference`, `studio-a`, `studio-b`, `studio-c`) MUST expose `window.__TRIAL__` so the shared capture and performance harness (`tools/capture.mjs`) can inspect every studio under identical conditions.

## Global Interface

```ts
export type TrialView = 'far' | 'near' | 'lifecycle';
export type TrialLifecycleState = 'new' | 'established' | 'expanded' | 'vacant';

export interface TrialStats {
  /** Last frame render duration in ms (CPU/submit time; exclude rAF idle). */
  renderMs: number;
  drawCalls?: number;
  triangles?: number;
  textureMB?: number;
  notes?: string;
}

export interface TrialApi {
  /** Set to true once initial assets/geometry are ready and the first frame has rendered. */
  ready: boolean;
  setView(v: TrialView): void;
  setTime(t: number): void; // 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.72 = golden, 0.92 = night
  setPaused(p: boolean): void;
  select(id: string | null): void; // building id e.g. 'R05'
  setLifecycleState(s: TrialLifecycleState): void; // applies to R05 (Moreau Cottage)
  setHudVisible(v: boolean): void;
  stats(): TrialStats;
}

declare global {
  interface Window {
    __TRIAL__?: TrialApi;
  }
}
```

## URL Query Parameters

Each specimen must read these on startup (defaults in parentheses):

| Param | Values | Meaning |
|---|---|---|
| `view` | `far` \| `near` \| `lifecycle` (`near`) | Initial camera framing from `fixture/neighborhood.json` |
| `time` | `0..1` (`0.5`) | Initial normalized time of day |
| `paused` | `1` \| `0` (`0`) | Pause animations/trips when `1` |
| `hud` | `0` \| `1` (`1`) | Hide minimal UI chrome when `0` |
| `state` | `new` \| `established` \| `expanded` \| `vacant` (`established`) | Initial lifecycle state for `R05` |
| `select` | building ID e.g. `R05` (`null`) | Pre-select a building on startup |
| `tile` | integer `N` (`1`) | When `N > 1`, replicate the developed neighborhood `N×N` on extended flat ground with continuous roads (for scale & performance benchmarking only; may look plain) |

## Camera & Framing Rules

- Use `cameraPoseForView(view)` from `fixture/geometry.ts`.
- Default camera is orthographic looking from the **SE toward NW** (`azimuthDeg: 45`, `elevationDeg: 30`), with approximate visible horizontal widths of **200 m** (`far`), **56 m** (`near`), and **30 m** (`lifecycle`).
- Studio C may use 2:1 dimetric (`26.565°` elevation) and integer pixel zoom steps as long as framing is approximately comparable.

## Required Interactive Controls

- Pan and zoom (appropriate to medium; optional rotation).
- Click-select buildings (displays a minimal label/card with building id, household/name, family, state, signature).
- Day/night transition (tiny slider or `N` key, plus URL `time` param).
- No extra persistent chrome beyond a tiny time control and small selection label (see `AGENTS.md` §7).
