import { drawSpatialScene } from "./lib/canvas-draw.js";

/** @type {OffscreenCanvas | null} */
let offscreenCanvas = null;
/** @type {OffscreenCanvasRenderingContext2D | null} */
let ctx = null;
let viewport = { width: 800, height: 500, dpr: 1 };
let pendingScene = null;
let rafScheduled = false;
let frameSeq = 0;

function scheduleFrame(callback) {
  if (typeof self.requestAnimationFrame === "function") {
    return self.requestAnimationFrame(callback);
  }
  return self.setTimeout(callback, 16);
}

function flushRender() {
  rafScheduled = false;
  if (!ctx || !pendingScene) {
    return;
  }

  const metrics = drawSpatialScene(ctx, {
    ...pendingScene,
    viewport,
  });

  frameSeq += 1;
  self.postMessage({
    type: "metrics",
    metrics: {
      visibleCount: metrics.visibleCount,
      culledCount: metrics.culledCount,
      totalCount: metrics.totalCount,
      edgesDrawn: metrics.edgesDrawn,
      renderMs: metrics.renderMs,
      frameSeq,
      thread: "worker",
    },
  });
}

function requestRender() {
  if (rafScheduled) return;
  rafScheduled = true;
  scheduleFrame(flushRender);
}

function applySize(width, height, dpr) {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const safeDpr = Math.max(1, Number(dpr) || 1);
  viewport = { width: safeWidth, height: safeHeight, dpr: safeDpr };

  if (offscreenCanvas) {
    offscreenCanvas.width = Math.max(1, Math.round(safeWidth * safeDpr));
    offscreenCanvas.height = Math.max(1, Math.round(safeHeight * safeDpr));
  }
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data.type !== "string") return;

  if (data.type === "init") {
    offscreenCanvas = data.canvas;
    applySize(data.width, data.height, data.dpr);
    ctx = offscreenCanvas.getContext("2d", { alpha: false });
    self.postMessage({
      type: "ready",
      ok: Boolean(ctx),
      thread: "worker",
    });
    if (pendingScene) {
      requestRender();
    }
    return;
  }

  if (data.type === "resize") {
    applySize(data.width, data.height, data.dpr);
    if (pendingScene) {
      requestRender();
    }
    return;
  }

  if (data.type === "render") {
    pendingScene = data.scene;
    requestRender();
  }
});
