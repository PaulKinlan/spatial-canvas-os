import { drawSpatialScene } from "./lib/canvas-draw.js";
import {
  GRAPH_PRESET_ORDER,
  clampZoom,
  computeViewportMetrics,
  createBranchNode,
  decodeCameraFromHash,
  decodeStateFromHash,
  encodeStateToHash,
  getSeedGraph,
  hitTestNode,
  normalizeCamera,
  roundCoord,
  screenToWorld,
  zoomCameraAtScreenPoint,
} from "./lib/canvas-state.js";
import {
  createHighlightedFragment,
  highlightElement,
} from "./lib/syntax-highlight.js";

/**
 * Spatial Canvas OS browser controller.
 * All DOM nodes are constructed via document.createElement, createTextNode, and textContent.
 */

const stageEl = /** @type {HTMLElement} */ (document.getElementById("canvas-stage"));
let canvasEl = /** @type {HTMLCanvasElement} */ (document.getElementById("spatial-canvas"));

const presetSelectEl = /** @type {HTMLSelectElement} */ (document.getElementById("preset-select"));
const resetSeedBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-reset-seed"));
const addNodeBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-add-node"));
const zoomOutBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-zoom-out"));
const zoomResetBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-zoom-reset"));
const zoomInBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-zoom-in"));
const fitGraphBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-fit-graph"));
const toggleRendererBtn = /** @type {HTMLButtonElement} */ (
  document.getElementById("btn-toggle-renderer")
);
const verifyRoundTripBtn = /** @type {HTMLButtonElement} */ (
  document.getElementById("btn-verify-roundtrip")
);
const copyHashBtn = /** @type {HTMLButtonElement} */ (document.getElementById("btn-copy-hash"));

const trySwitchBtn = /** @type {HTMLButtonElement} */ (document.getElementById("try-switch-preset"));
const tryPanBtn = /** @type {HTMLButtonElement} */ (document.getElementById("try-pan-demo"));
const tryBranchCopyBtn = /** @type {HTMLButtonElement} */ (
  document.getElementById("try-branch-copy")
);

const capabilityBarEl = /** @type {HTMLElement} */ (document.getElementById("capability-bar"));
const statusBannerEl = /** @type {HTMLElement} */ (document.getElementById("status-banner"));
const hudCameraEl = /** @type {HTMLElement} */ (document.getElementById("hud-camera"));
const hudFrustumEl = /** @type {HTMLElement} */ (document.getElementById("hud-frustum"));
const hudTimingEl = /** @type {HTMLElement} */ (document.getElementById("hud-timing"));
const hudThreadEl = /** @type {HTMLElement} */ (document.getElementById("hud-thread"));

const titleInputEl = /** @type {HTMLInputElement} */ (document.getElementById("node-title-input"));
const kindSelectEl = /** @type {HTMLSelectElement} */ (document.getElementById("node-kind-select"));
const coordsReadonlyEl = /** @type {HTMLInputElement} */ (
  document.getElementById("node-coords-readonly")
);
const summaryInputEl = /** @type {HTMLTextAreaElement} */ (
  document.getElementById("node-summary-input")
);
const branchSelectedBtn = /** @type {HTMLButtonElement} */ (
  document.getElementById("btn-branch-selected")
);
const deleteSelectedBtn = /** @type {HTMLButtonElement} */ (
  document.getElementById("btn-delete-selected")
);
const nodeCountPillEl = /** @type {HTMLElement} */ (document.getElementById("node-count-pill"));
const nodeDirectoryListEl = /** @type {HTMLUListElement} */ (
  document.getElementById("node-directory-list")
);

const summaryHashMetaEl = /** @type {HTMLElement} */ (document.getElementById("summary-hash-meta"));
const codecRatioBadgeEl = /** @type {HTMLElement} */ (document.getElementById("codec-ratio-badge"));
const inspectorHashPreEl = /** @type {HTMLPreElement} */ (
  document.getElementById("inspector-hash-pre")
);

const summaryTelemetryMetaEl = /** @type {HTMLElement} */ (
  document.getElementById("summary-telemetry-meta")
);
const telemetryThreadBadgeEl = /** @type {HTMLElement} */ (
  document.getElementById("telemetry-thread-badge")
);
const inspectorTelemetryPreEl = /** @type {HTMLPreElement} */ (
  document.getElementById("inspector-telemetry-pre")
);

const summaryGraphMetaEl = /** @type {HTMLElement} */ (
  document.getElementById("summary-graph-meta")
);
const httpStatusBadgeEl = /** @type {HTMLElement} */ (
  document.getElementById("http-status-badge")
);
const inspectorGraphPreEl = /** @type {HTMLPreElement} */ (
  document.getElementById("inspector-graph-pre")
);

const capabilities = {
  offscreenCanvas:
    typeof OffscreenCanvas === "function" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function",
  webgpu: typeof navigator !== "undefined" && "gpu" in navigator,
  sharedArrayBuffer: typeof SharedArrayBuffer === "function",
  crossOriginIsolated: globalThis.crossOriginIsolated === true,
};

const appState = {
  presetId: "hypermedia-threads",
  camera: { x: 0, y: 10, zoom: 0.86 },
  nodes: [],
  edges: [],
  selectedId: null,
  hoveredId: null,
  viewport: { width: 800, height: 510, dpr: window.devicePixelRatio || 1 },
  rendererMode: capabilities.offscreenCanvas ? "worker" : "main",
  lastMetrics: {
    visibleCount: 0,
    culledCount: 0,
    totalCount: 0,
    edgesDrawn: 0,
    renderMs: 0,
    frameSeq: 0,
    thread: capabilities.offscreenCanvas ? "worker" : "main",
  },
  wireEvents: [],
  httpProbe: {
    documentStatus: null,
    documentHeaders: {},
    apiStatus: null,
    apiHeaders: {},
    apiPresetCount: null,
  },
};

/** @type {Worker | null} */
let renderWorker = null;
/** @type {CanvasRenderingContext2D | null} */
let fallbackCtx = null;
let mainRafScheduled = false;
let hashSyncTimer = 0;

const dragState = {
  mode: /** @type {"none" | "pan" | "node"} */ ("none"),
  pointerId: /** @type {number | null} */ (null),
  startScreenX: 0,
  startScreenY: 0,
  startCameraX: 0,
  startCameraY: 0,
  startNodeX: 0,
  startNodeY: 0,
};

function appendWireEvent(eventName, detail) {
  const timestamp = new Date().toISOString().slice(11, 23);
  appState.wireEvents.unshift(`${timestamp}  ${eventName}  ${detail}`);
  if (appState.wireEvents.length > 10) {
    appState.wireEvents.length = 10;
  }
}

function setStatus(message) {
  statusBannerEl.textContent = message;
}

function renderCapabilityBadges() {
  const items = [
    { label: "OffscreenCanvas", supported: capabilities.offscreenCanvas },
    { label: "WebGPU", supported: capabilities.webgpu },
    { label: "SharedArrayBuffer", supported: capabilities.sharedArrayBuffer },
    { label: "crossOriginIsolated", supported: capabilities.crossOriginIsolated },
  ];

  const nodes = items.map((item) => {
    const badge = document.createElement("span");
    badge.className = "cap-badge";
    badge.dataset.supported = String(item.supported);
    badge.title =
      item.label === "crossOriginIsolated" || item.label === "SharedArrayBuffer"
        ? "COOP/COEP require-corp headers are intentionally omitted so cross-origin aifoc.us iframe embeds remain permitted."
        : `${item.label}: ${item.supported ? "supported" : "unavailable"}`;
    badge.textContent = `${item.label}: ${item.supported ? "on" : "off"}`;
    return badge;
  });

  capabilityBarEl.replaceChildren(...nodes);
}

function updateHashInspector(hash) {
  const rawJson = JSON.stringify({ nodes: appState.nodes, edges: appState.edges });
  const hashBytes = new TextEncoder().encode(hash).length;
  const jsonBytes = new TextEncoder().encode(rawJson).length;
  const ratio = jsonBytes > 0 ? Math.round((hashBytes / jsonBytes) * 100) : 100;

  summaryHashMetaEl.textContent = `${hashBytes} bytes`;
  codecRatioBadgeEl.textContent = `JSON ${jsonBytes} B -> Hash ${hashBytes} B (${ratio}%)`;

  const previewDecoded = JSON.stringify(
    {
      camera: appState.camera,
      nodesCount: appState.nodes.length,
      edgesCount: appState.edges.length,
      selectedId: appState.selectedId,
    },
    null,
    2,
  );

  const frag = document.createDocumentFragment();
  frag.appendChild(
    createHighlightedFragment(
      document,
      `// Deterministic URL fragment synced via history.replaceState()\n${hash}\n\n// Decoded header summary\n`,
      "wire",
    ),
  );
  frag.appendChild(createHighlightedFragment(document, previewDecoded, "json"));
  inspectorHashPreEl.replaceChildren(frag);
}

function updateTelemetryInspector() {
  const m = appState.lastMetrics;
  const metrics = computeViewportMetrics(appState.nodes, appState.camera, appState.viewport);
  const threadLabel =
    appState.rendererMode === "worker" ? "Worker (OffscreenCanvas)" : "Main Thread (2D Fallback)";

  summaryTelemetryMetaEl.textContent = `visible ${metrics.visibleCount}/${metrics.totalCount} · ${m.renderMs.toFixed(2)}ms`;
  telemetryThreadBadgeEl.textContent = threadLabel;

  const telemetryBody = {
    renderer: threadLabel,
    viewportPx: {
      width: appState.viewport.width,
      height: appState.viewport.height,
      dpr: appState.viewport.dpr,
    },
    frustumCulling: {
      visibleNodes: metrics.visibleCount,
      culledNodes: metrics.culledCount,
      totalNodes: metrics.totalCount,
      visibleIds: metrics.visibleIds,
      worldBounds: {
        minX: roundCoord(metrics.bounds.minX, 1),
        minY: roundCoord(metrics.bounds.minY, 1),
        maxX: roundCoord(metrics.bounds.maxX, 1),
        maxY: roundCoord(metrics.bounds.maxY, 1),
      },
    },
    frameMetrics: m,
    capabilities,
  };

  const eventsText =
    appState.wireEvents.length > 0 ? appState.wireEvents.join("\n") : "(waiting for first frame)";

  const frag = document.createDocumentFragment();
  frag.appendChild(
    createHighlightedFragment(document, "// Live Worker boundary & frustum telemetry\n", "wire"),
  );
  frag.appendChild(
    createHighlightedFragment(document, JSON.stringify(telemetryBody, null, 2), "json"),
  );
  frag.appendChild(
    createHighlightedFragment(document, `\n\n// Recent runtime wire frames\n${eventsText}`, "wire"),
  );
  inspectorTelemetryPreEl.replaceChildren(frag);
}

function updateGraphAndHttpInspector() {
  summaryGraphMetaEl.textContent = `${appState.nodes.length} nodes · ${appState.edges.length} edges`;
  httpStatusBadgeEl.textContent =
    appState.httpProbe.apiStatus != null
      ? `API HTTP ${appState.httpProbe.apiStatus}`
      : "Local Seed Snapshot";

  const httpReport = {
    documentProbe: {
      url: "GET /",
      status: appState.httpProbe.documentStatus ?? "pending",
      headers: appState.httpProbe.documentHeaders,
    },
    seedApiProbe: {
      url: "GET /api/seed-graphs",
      status: appState.httpProbe.apiStatus ?? "pending",
      presetCount: appState.httpProbe.apiPresetCount,
      headers: appState.httpProbe.apiHeaders,
    },
  };

  const graphJson = JSON.stringify(
    {
      presetId: appState.presetId,
      camera: appState.camera,
      nodes: appState.nodes,
      edges: appState.edges,
    },
    null,
    2,
  );

  const frag = document.createDocumentFragment();
  frag.appendChild(
    createHighlightedFragment(
      document,
      "// Observed Edge Worker HTTP responses (no COEP require-corp)\n",
      "wire",
    ),
  );
  frag.appendChild(
    createHighlightedFragment(document, JSON.stringify(httpReport, null, 2), "json"),
  );
  frag.appendChild(
    createHighlightedFragment(document, "\n\n// Active spatial graph JSON\n", "wire"),
  );
  frag.appendChild(createHighlightedFragment(document, graphJson, "json"));
  inspectorGraphPreEl.replaceChildren(frag);
}

function updateHud() {
  const m = appState.lastMetrics;
  hudCameraEl.textContent = `cam(${roundCoord(appState.camera.x, 1)}, ${roundCoord(appState.camera.y, 1)}, ${roundCoord(appState.camera.zoom, 3)})`;
  hudFrustumEl.textContent = `visible ${m.visibleCount}/${m.totalCount} (culled ${m.culledCount})`;
  hudTimingEl.textContent = `${m.renderMs.toFixed(2)}ms`;
  hudThreadEl.textContent =
    appState.rendererMode === "worker" ? "worker:offscreen" : "main:2d-fallback";
}

function updateNodeDirectoryAndForm() {
  nodeCountPillEl.textContent = `${appState.nodes.length} nodes`;
  const metrics = computeViewportMetrics(appState.nodes, appState.camera, appState.viewport);
  const visibleSet = new Set(metrics.visibleIds);

  const items = appState.nodes.map((node) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "node-dir-btn";
    btn.setAttribute("aria-current", node.id === appState.selectedId ? "true" : "false");
    btn.addEventListener("click", () => {
      appState.selectedId = node.id;
      appState.camera = normalizeCamera({
        x: node.x + node.w / 2,
        y: node.y + node.h / 2,
        zoom: appState.camera.zoom,
      });
      syncUrlHashNow();
      scheduleSceneRender();
      updateNodeDirectoryAndForm();
      setStatus(`Focused node "${node.title}" at (${node.x}, ${node.y}).`);
    });

    const topRow = document.createElement("span");
    topRow.className = "node-dir-top";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = node.title;
    const visSpan = document.createElement("span");
    visSpan.className = "node-dir-meta";
    visSpan.textContent = visibleSet.has(node.id) ? "in-view" : "culled";
    topRow.append(titleSpan, visSpan);

    const metaRow = document.createElement("span");
    metaRow.className = "node-dir-meta";
    metaRow.textContent = `${node.kind} · (${Math.round(node.x)}, ${Math.round(node.y)})`;

    btn.append(topRow, metaRow);
    li.append(btn);
    return li;
  });

  nodeDirectoryListEl.replaceChildren(...items);

  const selected = appState.nodes.find((n) => n.id === appState.selectedId) ?? null;
  const hasSelection = selected !== null;
  titleInputEl.disabled = !hasSelection;
  kindSelectEl.disabled = !hasSelection;
  summaryInputEl.disabled = !hasSelection;
  deleteSelectedBtn.disabled = !hasSelection || appState.nodes.length <= 1;

  if (selected) {
    if (document.activeElement !== titleInputEl) {
      titleInputEl.value = selected.title;
    }
    kindSelectEl.value = selected.kind;
    coordsReadonlyEl.value = `x:${Math.round(selected.x)}, y:${Math.round(selected.y)}`;
    if (document.activeElement !== summaryInputEl) {
      summaryInputEl.value = selected.summary;
    }
  } else {
    titleInputEl.value = "";
    coordsReadonlyEl.value = "none";
    summaryInputEl.value = "";
  }
}

function syncUrlHashNow() {
  if (hashSyncTimer) {
    window.clearTimeout(hashSyncTimer);
    hashSyncTimer = 0;
  }
  const hash = encodeStateToHash({
    camera: appState.camera,
    nodes: appState.nodes,
    edges: appState.edges,
  });
  if (window.location.hash !== hash) {
    history.replaceState(null, "", hash);
  }
  updateHashInspector(hash);
  updateGraphAndHttpInspector();
}

function scheduleHashSync() {
  const hash = encodeStateToHash({
    camera: appState.camera,
    nodes: appState.nodes,
    edges: appState.edges,
  });
  updateHashInspector(hash);
  if (hashSyncTimer) return;
  hashSyncTimer = window.setTimeout(() => {
    hashSyncTimer = 0;
    syncUrlHashNow();
  }, 60);
}

function buildScenePayload() {
  return {
    camera: { ...appState.camera },
    nodes: appState.nodes.map((n) => ({ ...n })),
    edges: appState.edges.map((e) => ({ ...e })),
    selectedId: appState.selectedId,
    hoveredId: appState.hoveredId,
  };
}

function scheduleSceneRender() {
  const scene = buildScenePayload();
  if (appState.rendererMode === "worker" && renderWorker) {
    renderWorker.postMessage({ type: "render", scene });
    return;
  }

  if (!fallbackCtx || mainRafScheduled) return;
  mainRafScheduled = true;
  window.requestAnimationFrame(() => {
    mainRafScheduled = false;
    if (!fallbackCtx) return;
    const metrics = drawSpatialScene(fallbackCtx, {
      ...buildScenePayload(),
      viewport: appState.viewport,
    });
    appState.lastMetrics = {
      visibleCount: metrics.visibleCount,
      culledCount: metrics.culledCount,
      totalCount: metrics.totalCount,
      edgesDrawn: metrics.edgesDrawn,
      renderMs: metrics.renderMs,
      frameSeq: appState.lastMetrics.frameSeq + 1,
      thread: "main",
    };
    updateHud();
    updateTelemetryInspector();
  });
}

function replaceCanvasElement() {
  const fresh = document.createElement("canvas");
  fresh.id = "spatial-canvas";
  fresh.tabIndex = 0;
  fresh.setAttribute(
    "aria-label",
    "Spatial hypermedia research canvas. Use pointer drag to pan or reposition cards, scroll wheel to zoom, or arrow keys when focused.",
  );
  canvasEl.replaceWith(fresh);
  canvasEl = fresh;
  attachCanvasInputListeners(canvasEl);
  return fresh;
}

function teardownRenderer() {
  if (renderWorker) {
    renderWorker.terminate();
    renderWorker = null;
  }
  fallbackCtx = null;
}

function updateToggleButtonLabel() {
  if (!capabilities.offscreenCanvas) {
    toggleRendererBtn.textContent = "Renderer: Main 2D (Fallback)";
    toggleRendererBtn.disabled = true;
    return;
  }
  toggleRendererBtn.disabled = false;
  toggleRendererBtn.textContent =
    appState.rendererMode === "worker"
      ? "Renderer: Worker OffscreenCanvas"
      : "Renderer: Main 2D Fallback";
}

function initRenderer(preferredMode, reuseExistingCanvas = false) {
  teardownRenderer();
  if (!reuseExistingCanvas) {
    replaceCanvasElement();
  }

  const rect = stageEl.getBoundingClientRect();
  const width = Math.max(300, Math.round(rect.width || 800));
  const height = Math.max(260, Math.round(rect.height || 510));
  const dpr = window.devicePixelRatio || 1;
  appState.viewport = { width, height, dpr };

  if (preferredMode === "worker" && capabilities.offscreenCanvas) {
    try {
      const offscreen = canvasEl.transferControlToOffscreen();
      const worker = new Worker("/canvas-renderer.js", { type: "module" });
      renderWorker = worker;
      appState.rendererMode = "worker";

      worker.addEventListener("message", (event) => {
        const msg = event.data;
        if (!msg || typeof msg.type !== "string") return;

        if (msg.type === "ready") {
          appendWireEvent(
            "WORKER_READY",
            `OffscreenCanvas context=${msg.ok ? "2d" : "failed"} ${width}x${height}@${dpr}x`,
          );
          if (!msg.ok) {
            initRenderer("main", false);
            return;
          }
          scheduleSceneRender();
          return;
        }

        if (msg.type === "metrics") {
          appState.lastMetrics = msg.metrics;
          updateHud();
          updateTelemetryInspector();
        }
      });

      worker.addEventListener("error", () => {
        appendWireEvent("WORKER_ERROR", "Falling back to main-thread 2D Canvas");
        initRenderer("main", false);
      });

      worker.postMessage(
        {
          type: "init",
          canvas: offscreen,
          width,
          height,
          dpr,
        },
        [offscreen],
      );
      appendWireEvent("POST_TRANSFER", `transferControlToOffscreen(${width}x${height})`);
      updateToggleButtonLabel();
      return;
    } catch {
      appendWireEvent("TRANSFER_FALLBACK", "transferControlToOffscreen threw; using main 2D");
    }
  }

  appState.rendererMode = "main";
  canvasEl.width = Math.round(width * dpr);
  canvasEl.height = Math.round(height * dpr);
  fallbackCtx = canvasEl.getContext("2d", { alpha: false });
  appendWireEvent("MAIN_2D_INIT", `Main-thread Canvas2D ${width}x${height}@${dpr}x`);
  updateToggleButtonLabel();
  scheduleSceneRender();
}

function resizeRenderer() {
  const rect = stageEl.getBoundingClientRect();
  const width = Math.max(300, Math.round(rect.width || 800));
  const height = Math.max(260, Math.round(rect.height || 510));
  const dpr = window.devicePixelRatio || 1;
  appState.viewport = { width, height, dpr };

  if (appState.rendererMode === "worker" && renderWorker) {
    renderWorker.postMessage({ type: "resize", width, height, dpr });
  } else if (fallbackCtx) {
    canvasEl.width = Math.round(width * dpr);
    canvasEl.height = Math.round(height * dpr);
  }
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
}

function loadSeedPreset(presetId) {
  const preset = getSeedGraph(presetId);
  appState.presetId = preset.id;
  appState.camera = preset.camera;
  appState.nodes = preset.nodes;
  appState.edges = preset.edges;
  appState.selectedId = preset.nodes[0]?.id ?? null;
  presetSelectEl.value = preset.id;
  appendWireEvent("LOAD_PRESET", `${preset.id} (${preset.nodes.length} nodes)`);
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
  setStatus(`Loaded seed preset "${preset.label}" (${preset.nodes.length} nodes).`);
}

function fitGraphToViewport() {
  if (appState.nodes.length === 0) return;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of appState.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
  }
  const graphW = Math.max(200, maxX - minX);
  const graphH = Math.max(150, maxY - minY);
  const pad = 70;
  const zoomX = (appState.viewport.width - pad) / graphW;
  const zoomY = (appState.viewport.height - pad) / graphH;
  const zoom = clampZoom(Math.min(1.2, zoomX, zoomY));
  appState.camera = normalizeCamera({
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    zoom,
  });
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  setStatus(`Fitted ${appState.nodes.length} nodes into viewport (zoom ${appState.camera.zoom}x).`);
}

function addResearchBranchNode(titleOverride) {
  const result = createBranchNode({
    nodes: appState.nodes,
    edges: appState.edges,
    camera: appState.camera,
    parentNodeId: appState.selectedId ?? appState.nodes[0]?.id ?? null,
    title: titleOverride,
  });
  appState.nodes = result.nodes;
  appState.edges = result.edges;
  appState.selectedId = result.node.id;
  appState.camera = normalizeCamera({
    x: result.node.x + result.node.w / 2,
    y: result.node.y + result.node.h / 2,
    zoom: appState.camera.zoom,
  });
  appendWireEvent("ADD_NODE", `${result.node.id} (${result.node.title})`);
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
  setStatus(`Added branch card "${result.node.title}" and updated #cam= URL snapshot.`);
  return result.node;
}

async function copyShareableSnapshotUrl() {
  syncUrlHashNow();
  const url = window.location.href;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(url);
      setStatus(`Copied snapshot URL (${url.length} chars) to clipboard.`);
      appendWireEvent("CLIPBOARD_COPY", `${url.length} chars`);
      return;
    }
  } catch {
    // Fallback below if clipboard permission is blocked in non-focused context
  }
  setStatus(`Snapshot hash updated in address bar (${window.location.hash.length} chars).`);
}

function getCanvasPointerCoords(event) {
  const rect = canvasEl.getBoundingClientRect();
  return {
    sx: event.clientX - rect.left,
    sy: event.clientY - rect.top,
  };
}

function attachCanvasInputListeners(targetCanvas) {
  targetCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    targetCanvas.focus({ preventScroll: true });
    const { sx, sy } = getCanvasPointerCoords(event);
    const worldPt = screenToWorld(sx, sy, appState.camera, appState.viewport);
    const hit = hitTestNode(appState.nodes, worldPt.x, worldPt.y);

    dragState.pointerId = event.pointerId;
    dragState.startScreenX = sx;
    dragState.startScreenY = sy;

    try {
      targetCanvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic PointerEvents without active pointer capture support
    }

    if (hit) {
      dragState.mode = "node";
      dragState.startNodeX = hit.x;
      dragState.startNodeY = hit.y;
      appState.selectedId = hit.id;
      targetCanvas.dataset.cursor = "move";
      updateNodeDirectoryAndForm();
      scheduleSceneRender();
      setStatus(`Dragging card "${hit.title}"...`);
    } else {
      dragState.mode = "pan";
      dragState.startCameraX = appState.camera.x;
      dragState.startCameraY = appState.camera.y;
      targetCanvas.dataset.cursor = "grabbing";
    }
  });

  targetCanvas.addEventListener("pointermove", (event) => {
    const { sx, sy } = getCanvasPointerCoords(event);

    if (dragState.mode === "pan" && dragState.pointerId === event.pointerId) {
      const dx = (sx - dragState.startScreenX) / appState.camera.zoom;
      const dy = (sy - dragState.startScreenY) / appState.camera.zoom;
      appState.camera = normalizeCamera({
        x: dragState.startCameraX - dx,
        y: dragState.startCameraY - dy,
        zoom: appState.camera.zoom,
      });
      scheduleSceneRender();
      scheduleHashSync();
      return;
    }

    if (dragState.mode === "node" && dragState.pointerId === event.pointerId) {
      const dx = (sx - dragState.startScreenX) / appState.camera.zoom;
      const dy = (sy - dragState.startScreenY) / appState.camera.zoom;
      const target = appState.nodes.find((n) => n.id === appState.selectedId);
      if (target) {
        target.x = roundCoord(dragState.startNodeX + dx, 1);
        target.y = roundCoord(dragState.startNodeY + dy, 1);
        coordsReadonlyEl.value = `x:${Math.round(target.x)}, y:${Math.round(target.y)}`;
        scheduleSceneRender();
        scheduleHashSync();
      }
      return;
    }

    const worldPt = screenToWorld(sx, sy, appState.camera, appState.viewport);
    const hit = hitTestNode(appState.nodes, worldPt.x, worldPt.y);
    const nextHoveredId = hit?.id ?? null;
    targetCanvas.dataset.cursor = hit ? "move" : "grab";
    if (nextHoveredId !== appState.hoveredId) {
      appState.hoveredId = nextHoveredId;
      scheduleSceneRender();
    }
  });

  const endDrag = (event) => {
    if (dragState.pointerId !== event.pointerId) return;
    try {
      if (targetCanvas.hasPointerCapture(event.pointerId)) {
        targetCanvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }

    if (dragState.mode === "pan") {
      appendWireEvent(
        "POINTER_PAN",
        `cam(${appState.camera.x}, ${appState.camera.y}, ${appState.camera.zoom})`,
      );
      setStatus(
        `Camera panned to (${appState.camera.x}, ${appState.camera.y}) at ${appState.camera.zoom}x.`,
      );
    } else if (dragState.mode === "node") {
      const target = appState.nodes.find((n) => n.id === appState.selectedId);
      if (target) {
        appendWireEvent("NODE_MOVE", `${target.id} -> (${target.x}, ${target.y})`);
        setStatus(`Repositioned "${target.title}" to (${target.x}, ${target.y}).`);
      }
    }

    dragState.mode = "none";
    dragState.pointerId = null;
    targetCanvas.dataset.cursor = "grab";
    syncUrlHashNow();
    updateNodeDirectoryAndForm();
    updateTelemetryInspector();
  };

  targetCanvas.addEventListener("pointerup", endDrag);
  targetCanvas.addEventListener("pointercancel", endDrag);

  targetCanvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const { sx, sy } = getCanvasPointerCoords(event);
      const factor = Math.exp(-event.deltaY * 0.0018);
      const nextZoom = clampZoom(appState.camera.zoom * factor);
      appState.camera = zoomCameraAtScreenPoint(
        appState.camera,
        sx,
        sy,
        nextZoom,
        appState.viewport,
      );
      scheduleSceneRender();
      scheduleHashSync();
      updateNodeDirectoryAndForm();
    },
    { passive: false },
  );

  targetCanvas.addEventListener("keydown", (event) => {
    const panStep = 45 / appState.camera.zoom;
    let handled = true;
    if (event.key === "ArrowLeft") {
      appState.camera = normalizeCamera({ ...appState.camera, x: appState.camera.x - panStep });
    } else if (event.key === "ArrowRight") {
      appState.camera = normalizeCamera({ ...appState.camera, x: appState.camera.x + panStep });
    } else if (event.key === "ArrowUp") {
      appState.camera = normalizeCamera({ ...appState.camera, y: appState.camera.y - panStep });
    } else if (event.key === "ArrowDown") {
      appState.camera = normalizeCamera({ ...appState.camera, y: appState.camera.y + panStep });
    } else if (event.key === "+" || event.key === "=") {
      appState.camera = normalizeCamera({
        ...appState.camera,
        zoom: clampZoom(appState.camera.zoom * 1.15),
      });
    } else if (event.key === "-") {
      appState.camera = normalizeCamera({
        ...appState.camera,
        zoom: clampZoom(appState.camera.zoom / 1.15),
      });
    } else if (event.key === "0") {
      fitGraphToViewport();
      return;
    } else {
      handled = false;
    }

    if (handled) {
      event.preventDefault();
      syncUrlHashNow();
      scheduleSceneRender();
      updateNodeDirectoryAndForm();
    }
  });
}

function hydrateFromHashOrSeed() {
  const decoded = decodeStateFromHash(window.location.hash);
  if (decoded) {
    appState.presetId = "hash-snapshot";
    appState.camera = decoded.camera;
    appState.nodes = decoded.nodes;
    appState.edges = decoded.edges;
    appState.selectedId = decoded.nodes[0]?.id ?? null;
    appendWireEvent("HYDRATE_HASH", `Restored ${decoded.nodes.length} nodes from location.hash`);
    syncUrlHashNow();
    updateNodeDirectoryAndForm();
    setStatus(`Hydrated ${decoded.nodes.length} cards from URL #cam= snapshot.`);
    return;
  }

  const camOnly = decodeCameraFromHash(window.location.hash);
  const seed = getSeedGraph("hypermedia-threads");
  appState.presetId = seed.id;
  appState.camera = camOnly ?? seed.camera;
  appState.nodes = seed.nodes;
  appState.edges = seed.edges;
  appState.selectedId = seed.nodes[0]?.id ?? null;
  syncUrlHashNow();
  updateNodeDirectoryAndForm();
  setStatus(
    camOnly
      ? `Applied #cam= coordinates onto "${seed.label}".`
      : `Loaded seed graph "${seed.label}" (${seed.nodes.length} nodes).`,
  );
}

async function probeWorkerEndpoints() {
  try {
    const [docRes, apiRes] = await Promise.all([
      fetch("/", { method: "HEAD" }),
      fetch("/api/seed-graphs"),
    ]);

    const docHeaders = {};
    for (const key of [
      "content-type",
      "cache-control",
      "content-security-policy",
      "cross-origin-embedder-policy",
      "x-frame-options",
      "x-content-type-options",
    ]) {
      const val = docRes.headers.get(key);
      docHeaders[key] = val ?? "(not set)";
    }

    const apiHeaders = {};
    for (const key of ["content-type", "cache-control", "access-control-allow-origin"]) {
      const val = apiRes.headers.get(key);
      apiHeaders[key] = val ?? "(not set)";
    }

    let apiPresetCount = null;
    if (apiRes.ok) {
      const data = await apiRes.json();
      apiPresetCount = Array.isArray(data?.presets) ? data.presets.length : null;
    }

    appState.httpProbe = {
      documentStatus: docRes.status,
      documentHeaders: docHeaders,
      apiStatus: apiRes.status,
      apiHeaders: apiHeaders,
      apiPresetCount,
    };
    appendWireEvent("HTTP_PROBE", `GET /api/seed-graphs -> ${apiRes.status}`);
    updateGraphAndHttpInspector();
    updateTelemetryInspector();
  } catch {
    appendWireEvent("HTTP_PROBE_ERR", "Endpoint probe unavailable");
  }
}

function wireControls() {
  presetSelectEl.addEventListener("change", () => {
    loadSeedPreset(presetSelectEl.value);
  });

  resetSeedBtn.addEventListener("click", () => {
    const targetPreset = GRAPH_PRESET_ORDER.includes(appState.presetId)
      ? appState.presetId
      : presetSelectEl.value;
    loadSeedPreset(targetPreset);
  });

  addNodeBtn.addEventListener("click", () => {
    addResearchBranchNode();
  });

  zoomOutBtn.addEventListener("click", () => {
    appState.camera = zoomCameraAtScreenPoint(
      appState.camera,
      appState.viewport.width / 2,
      appState.viewport.height / 2,
      appState.camera.zoom / 1.2,
      appState.viewport,
    );
    syncUrlHashNow();
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
  });

  zoomInBtn.addEventListener("click", () => {
    appState.camera = zoomCameraAtScreenPoint(
      appState.camera,
      appState.viewport.width / 2,
      appState.viewport.height / 2,
      appState.camera.zoom * 1.2,
      appState.viewport,
    );
    syncUrlHashNow();
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
  });

  zoomResetBtn.addEventListener("click", () => {
    appState.camera = normalizeCamera({ ...appState.camera, zoom: 1 });
    syncUrlHashNow();
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
  });

  fitGraphBtn.addEventListener("click", () => {
    fitGraphToViewport();
  });

  toggleRendererBtn.addEventListener("click", () => {
    const nextMode = appState.rendererMode === "worker" ? "main" : "worker";
    initRenderer(nextMode, false);
    setStatus(
      nextMode === "worker"
        ? "Switched active renderer to Worker OffscreenCanvas."
        : "Switched active renderer to Main-Thread 2D Canvas fallback.",
    );
  });

  verifyRoundTripBtn.addEventListener("click", () => {
    const encoded = encodeStateToHash({
      camera: appState.camera,
      nodes: appState.nodes,
      edges: appState.edges,
    });
    const decoded = decodeStateFromHash(encoded);
    const reEncoded = decoded ? encodeStateToHash(decoded) : "";
    const exactMatch = Boolean(decoded && reEncoded === encoded);
    appendWireEvent(
      "HASH_ROUNDTRIP",
      exactMatch
        ? `exact-match (${encoded.length} chars, ${decoded.nodes.length} nodes)`
        : "mismatch",
    );
    updateHashInspector(encoded);
    updateTelemetryInspector();
    setStatus(
      exactMatch
        ? `Deterministic #cam= round-trip verified (${encoded.length} chars -> ${decoded.nodes.length} nodes, ${decoded.edges.length} edges, exact byte match).`
        : "Hash round-trip verification failed.",
    );
  });

  copyHashBtn.addEventListener("click", () => {
    void copyShareableSnapshotUrl();
  });

  // 3 Things To Try quick actions
  trySwitchBtn.addEventListener("click", () => {
    const currentIndex = GRAPH_PRESET_ORDER.indexOf(presetSelectEl.value);
    const nextPreset = GRAPH_PRESET_ORDER[(currentIndex + 1) % GRAPH_PRESET_ORDER.length];
    loadSeedPreset(nextPreset);
  });

  tryPanBtn.addEventListener("click", () => {
    appState.camera = normalizeCamera({
      x: roundCoord(appState.camera.x + 145, 1),
      y: roundCoord(appState.camera.y - 55, 1),
      zoom: clampZoom(appState.camera.zoom * 1.18),
    });
    appendWireEvent(
      "DEMO_PAN",
      `cam(${appState.camera.x}, ${appState.camera.y}, ${appState.camera.zoom})`,
    );
    syncUrlHashNow();
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
    updateTelemetryInspector();
    setStatus(
      `Camera panned to (${appState.camera.x}, ${appState.camera.y}, ${appState.camera.zoom}); watch #cam= hash & frustum count.`,
    );
  });

  tryBranchCopyBtn.addEventListener("click", () => {
    addResearchBranchNode();
    void copyShareableSnapshotUrl();
  });

  // Selected card form listeners
  const syncSelectedEdit = () => {
    const selected = appState.nodes.find((n) => n.id === appState.selectedId);
    if (!selected) return;
    selected.title = titleInputEl.value.trim() || "Untitled Card";
    selected.kind = kindSelectEl.value;
    selected.summary = summaryInputEl.value.trim();
    scheduleSceneRender();
    scheduleHashSync();
    updateNodeDirectoryAndForm();
  };

  titleInputEl.addEventListener("input", syncSelectedEdit);
  kindSelectEl.addEventListener("change", syncSelectedEdit);
  summaryInputEl.addEventListener("input", syncSelectedEdit);

  branchSelectedBtn.addEventListener("click", () => {
    addResearchBranchNode();
  });

  deleteSelectedBtn.addEventListener("click", () => {
    if (appState.nodes.length <= 1 || !appState.selectedId) return;
    const removedId = appState.selectedId;
    appState.nodes = appState.nodes.filter((n) => n.id !== removedId);
    appState.edges = appState.edges.filter((e) => e.from !== removedId && e.to !== removedId);
    appState.selectedId = appState.nodes[0]?.id ?? null;
    appendWireEvent("DELETE_NODE", removedId);
    syncUrlHashNow();
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
    updateTelemetryInspector();
    setStatus(`Deleted card "${removedId}" and cleaned connected edges.`);
  });

  window.addEventListener("hashchange", () => {
    const decoded = decodeStateFromHash(window.location.hash);
    if (!decoded) return;
    appState.camera = decoded.camera;
    appState.nodes = decoded.nodes;
    appState.edges = decoded.edges;
    if (!appState.nodes.some((n) => n.id === appState.selectedId)) {
      appState.selectedId = appState.nodes[0]?.id ?? null;
    }
    updateHashInspector(window.location.hash);
    scheduleSceneRender();
    updateNodeDirectoryAndForm();
    updateTelemetryInspector();
    updateGraphAndHttpInspector();
  });

  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      resizeRenderer();
    });
    observer.observe(stageEl);
  } else {
    window.addEventListener("resize", resizeRenderer);
  }
}

function bootstrap() {
  for (const codeEl of document.querySelectorAll(".blueprint-code code")) {
    highlightElement(codeEl, codeEl.textContent || "", codeEl.dataset.lang || "js");
  }
  renderCapabilityBadges();
  attachCanvasInputListeners(canvasEl);
  wireControls();
  hydrateFromHashOrSeed();
  initRenderer(capabilities.offscreenCanvas ? "worker" : "main", true);
  void probeWorkerEndpoints();
}

bootstrap();
