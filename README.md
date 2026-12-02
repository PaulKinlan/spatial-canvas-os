# spatial-canvas-os

Stateless 2D spatial research canvas built on `OffscreenCanvas`, Pointer Events, viewport frustum culling, deterministic `#cam=x,y,z&g=...` Base64URL hash snapshots, and Cloudflare Workers.

Motivating essays:
- https://aifoc.us/hypermedia/
- https://aifoc.us/super-apps/

Primary specifications:
- https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events

## Architecture

- `public/lib/canvas-state.js` (+ `.d.ts`): Pure spatial graph presets (`SEED_GRAPHS`), 300-node stress graph generator (`createStressGraph`), `worldToScreen` / `screenToWorld` coordinate transforms, `hitTestNode`, `computeVisibleViewportCount`, deterministic `encodeStateToHash` / `decodeStateFromHash` Base64URL serialization, `CompressionStream("deflate-raw")` hash budget measurement (`measureHashBudget`), and `#trail=` import (`decodeHypermediaTrail`).
- `public/lib/canvas-draw.js` (+ `.d.ts`): Shared 2D Canvas scene renderer with world-grid rendering, Bezier relation edges, dark-mode palette support, and frustum culling.
- `public/canvas-renderer.js`: Dedicated module Web Worker driving `OffscreenCanvas` rendering via `transferControlToOffscreen()`.
- `public/app.js`: Pointer Events controller (`setPointerCapture`, pan, card drag, cursor-centered wheel zoom, keyboard navigation), rAF-coalesced input + debounced hash/DOM sync, automatic main-thread 2D Canvas fallback, 300-node stress benchmark + 40ms main-thread jank simulation with live FPS telemetry, `?embed=1` height bridge, live capability detection (`OffscreenCanvas`, `Worker`, `Canvas 2D`, `Pointer Events`, `URL Hash`), and Inspector updates without `innerHTML`.
- `src/worker.ts`: Cloudflare Worker serving `GET /api/seed-graphs`, `GET /api/health`, and `/` with `frame-ancestors` CSP (`https://aifoc.us` / `https://*.aifoc.us` / `localhost`) and no `Cross-Origin-Embedder-Policy: require-corp` header so cross-origin embeds work.

## Local Development & Verification

```sh
npm install
npm run types
npm run check
npm run dev
```
