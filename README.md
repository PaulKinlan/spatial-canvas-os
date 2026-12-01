# spatial-canvas-os

Stateless 2D spatial research canvas built on `OffscreenCanvas`, Pointer Events, viewport frustum culling, deterministic `#cam=x,y,z&g=...` Base64URL hash snapshots, and Cloudflare Workers.

Motivating essays:
- https://aifoc.us/hypermedia/
- https://aifoc.us/super-apps/

Primary specifications:
- https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events

## Architecture

- `public/lib/canvas-state.js` (+ `.d.ts`): Pure spatial graph presets (`SEED_GRAPHS`), `worldToScreen` / `screenToWorld` coordinate transforms, `hitTestNode`, `computeVisibleViewportCount`, and deterministic `encodeStateToHash` / `decodeStateFromHash` Base64URL serialization.
- `public/lib/canvas-draw.js` (+ `.d.ts`): Shared 2D Canvas scene renderer with world-grid rendering, Bezier relation edges, and frustum culling.
- `public/canvas-renderer.js`: Dedicated module Web Worker driving `OffscreenCanvas` rendering via `transferControlToOffscreen()`.
- `public/app.js`: Pointer Events controller (`setPointerCapture`, pan, card drag, cursor-centered wheel zoom, keyboard navigation), automatic main-thread 2D Canvas fallback, live capability detection (`OffscreenCanvas`, `WebGPU`, `SharedArrayBuffer`, `crossOriginIsolated`), and Inspector updates without `innerHTML`.
- `src/worker.ts`: Cloudflare Worker serving `GET /api/seed-graphs`, `GET /api/health`, and `/` with `frame-ancestors` CSP (`https://aifoc.us` / `https://*.aifoc.us` / `localhost`) and no `Cross-Origin-Embedder-Policy: require-corp` header so cross-origin embeds work.

## Local Development & Verification

```sh
npm install
npm run types
npm run check
npm run dev
```
