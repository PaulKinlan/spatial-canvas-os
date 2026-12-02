import { drawSpatialScene } from "./lib/canvas-draw.js";
import {
  GRAPH_PRESET_ORDER,
  base64UrlEncodeUtf8,
  clampZoom,
  computeViewportMetrics,
  createBranchNode,
  createStressGraph,
  decodeCameraFromHash,
  decodeHypermediaTrail,
  decodeStateFromHash,
  encodeStateToHash,
  getSeedGraph,
  hitTestNode,
  measureHashBudget,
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

/**
 * @typedef {import('./lib/canvas-state.d.ts').CameraState} CameraState
 * @typedef {import('./lib/canvas-state.d.ts').CanvasNode} CanvasNode
 * @typedef {import('./lib/canvas-state.d.ts').CanvasEdge} CanvasEdge
 * @typedef {import('./lib/canvas-state.d.ts').HashBudgetMetrics} HashBudgetMetrics
 * @typedef {{
 *   visibleCount: number,
 *   culledCount: number,
 *   totalCount: number,
 *   edgesDrawn: number,
 *   renderMs: number,
 *   frameSeq: number,
 *   thread: string
 * }} FrameMetrics
 */

/**
 * @param {string} id
 * @returns {HTMLElement}
 */
function requireEl(id) {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el;
}

/**
 * @template T
 * @param {string} id
 * @param {{ new(): T }} ctor
 * @returns {T}
 */
function requireTypedEl(id, ctor) {
  const el = /** @type {unknown} */ (requireEl(id));
  if (!(el instanceof ctor)) {
    throw new Error(`Element #${id} is not an instance of ${ctor.name}`);
  }
  return el;
}

const stageEl = requireEl("canvas-stage");
let canvasEl = requireTypedEl("spatial-canvas", HTMLCanvasElement);

const presetSelectEl = requireTypedEl("preset-select", HTMLSelectElement);
const resetSeedBtn = requireTypedEl("btn-reset-seed", HTMLButtonElement);
const addNodeBtn = requireTypedEl("btn-add-node", HTMLButtonElement);
const stress300Btn = requireTypedEl("btn-stress-300", HTMLButtonElement);
const jankToggleBtn = requireTypedEl("btn-jank-toggle", HTMLButtonElement);
const zoomOutBtn = requireTypedEl("btn-zoom-out", HTMLButtonElement);
const zoomResetBtn = requireTypedEl("btn-zoom-reset", HTMLButtonElement);
const zoomInBtn = requireTypedEl("btn-zoom-in", HTMLButtonElement);
const fitGraphBtn = requireTypedEl("btn-fit-graph", HTMLButtonElement);
const toggleRendererBtn = requireTypedEl("btn-toggle-renderer", HTMLButtonElement);
const verifyRoundTripBtn = requireTypedEl("btn-verify-roundtrip", HTMLButtonElement);
const copyHashBtn = requireTypedEl("btn-copy-hash", HTMLButtonElement);

const trySwitchBtn = requireTypedEl("try-switch-preset", HTMLButtonElement);
const tryPanBtn = requireTypedEl("try-pan-demo", HTMLButtonElement);
const tryBranchCopyBtn = requireTypedEl("try-branch-copy", HTMLButtonElement);

const capabilityBarEl = requireEl("capability-bar");
const statusBannerEl = requireEl("status-banner");
const hudCameraEl = requireEl("hud-camera");
const hudFrustumEl = requireEl("hud-frustum");
const hudTimingEl = requireEl("hud-timing");
const hudFpsEl = requireEl("hud-fps");
const hudThreadEl = requireEl("hud-thread");

const titleInputEl = requireTypedEl("node-title-input", HTMLInputElement);
const kindSelectEl = requireTypedEl("node-kind-select", HTMLSelectElement);
const coordsReadonlyEl = requireTypedEl("node-coords-readonly", HTMLInputElement);
const summaryInputEl = requireTypedEl("node-summary-input", HTMLTextAreaElement);
const branchSelectedBtn = requireTypedEl("btn-branch-selected", HTMLButtonElement);
const deleteSelectedBtn = requireTypedEl("btn-delete-selected", HTMLButtonElement);
const nodeCountPillEl = requireEl("node-count-pill");
const nodeDirectoryListEl = requireTypedEl("node-directory-list", HTMLUListElement);

const trailImportFormEl = requireTypedEl("trail-import-form", HTMLFormElement);
const trailImportInputEl = requireTypedEl("trail-import-input", HTMLInputElement);
const sampleTrailBtn = requireTypedEl("btn-sample-trail", HTMLButtonElement);

const summaryHashMetaEl = requireEl("summary-hash-meta");
const codecRatioBadgeEl = requireEl("codec-ratio-badge");
const inspectorHashPreEl = requireTypedEl("inspector-hash-pre", HTMLPreElement);

const summaryTelemetryMetaEl = requireEl("summary-telemetry-meta");
const telemetryThreadBadgeEl = requireEl("telemetry-thread-badge");
const inspectorTelemetryPreEl = requireTypedEl("inspector-telemetry-pre", HTMLPreElement);

const summaryGraphMetaEl = requireEl("summary-graph-meta");
const httpStatusBadgeEl = requireEl("http-status-badge");
const inspectorGraphPreEl = requireTypedEl("inspector-graph-pre", HTMLPreElement);

const capabilities = {
  offscreenCanvas:
    typeof OffscreenCanvas === "function" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function",
  worker: typeof Worker === "function",
  canvas2d: typeof CanvasRenderingContext2D === "function",
  pointerEvents: typeof PointerEvent === "function",
  urlHash: typeof window.history?.replaceState === "function",
};

const darkModeQuery =
  typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

/** @type {{
 *   presetId: string,
 *   camera: CameraState,
 *   nodes: CanvasNode[],
 *   edges: CanvasEdge[],
 *   selectedId: string | null,
 *   hoveredId: string | null,
 *   darkMode: boolean,
 *   viewport: { width: number, height: number, dpr: number },
 *   rendererMode: "worker" | "main",
 *   lastMetrics: FrameMetrics,
 *   jankSimulation: boolean,
 *   frameStats: {
 *     fps: number,
 *     avgFrameMs: number,
 *     maxFrameMs: number,
 *     jankFrames: number
 *   },
 *   hashBudget: HashBudgetMetrics | null,
 *   wireEvents: string[],
 *   httpProbe: {
 *     documentStatus: number | null,
 *     documentHeaders: Record<string, string>,
 *     apiStatus: number | null,
 *     apiHeaders: Record<string, string>,
 *     apiPresetCount: number | null
 *   }
 * }} */
const appState = {
  presetId: "hypermedia-threads",
  camera: { x: 0, y: 10, zoom: 0.86 },
  nodes: [],
  edges: [],
  selectedId: null,
  hoveredId: null,
  darkMode: Boolean(darkModeQuery?.matches),
  viewport: { width: 800, height: 510, dpr: window.devicePixelRatio || 1 },
  rendererMode: capabilities.offscreenCanvas && capabilities.worker ? "worker" : "main",
  lastMetrics: {
    visibleCount: 0,
    culledCount: 0,
    totalCount: 0,
    edgesDrawn: 0,
    renderMs: 0,
    frameSeq: 0,
    thread: capabilities.offscreenCanvas && capabilities.worker ? "worker" : "main",
  },
  jankSimulation: false,
  frameStats: {
    fps: 0,
    avgFrameMs: 0,
    maxFrameMs: 0,
    jankFrames: 0,
  },
  hashBudget: null,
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
let renderRafId = 0;
let hashDebounceTimer = 0;
let jankIntervalId = 0;
let budgetMeasureSeq = 0;

/** @type {{
 *   mode: "none" | "pan" | "node",
 *   pointerId: number | null,
 *   startScreenX: number,
 *   startScreenY: number,
 *   startCameraX: number,
 *   startCameraY: number,
 *   startNodeX: number,
 *   startNodeY: number
 * }} */
const dragState = {
  mode: "none",
  pointerId: null,
  startScreenX: 0,
  startScreenY: 0,
  startCameraX: 0,
  startCameraY: 0,
  startNodeX: 0,
  startNodeY: 0,
};

/**
 * Configure iframe embed compact mode and ResizeObserver height bridge.
 */
function setupEmbedBridge() {
  let isFramed = false;
  try {
    isFramed = window.self !== window.top;
  } catch {
    isFramed = true;
  }
  const embedParam = new URLSearchParams(window.location.search).get("embed") === "1";
  if (embedParam || isFramed) {
    document.documentElement.dataset.embed = "1";
  }

  let heightRaf = 0;
  let lastPostedHeight = 0;
  const emitHeight = () => {
    heightRaf = 0;
    const height = Math.ceil(document.documentElement.scrollHeight);
    if (height <= 0 || height === lastPostedHeight) return;
    lastPostedHeight = height;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "aifocus:lab-height", height }, "*");
    }
  };

  const scheduleHeightPost = () => {
    if (heightRaf) return;
    heightRaf = window.requestAnimationFrame(emitHeight);
  };

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(scheduleHeightPost);
    ro.observe(document.documentElement);
    if (document.body) {
      ro.observe(document.body);
    }
  } else {
    window.addEventListener("resize", scheduleHeightPost);
  }
  scheduleHeightPost();
}

/**
 * @param {string} eventName
 * @param {string} detail
 */
function appendWireEvent(eventName, detail) {
  const timestamp = new Date().toISOString().slice(11, 23);
  appState.wireEvents.unshift(`${timestamp}  ${eventName}  ${detail}`);
  if (appState.wireEvents.length > 10) {
    appState.wireEvents.length = 10;
  }
}

/**
 * @param {string} message
 */
function setStatus(message) {
  statusBannerEl.textContent = message;
}

function renderCapabilityBadges() {
  const items = [
    { label: "OffscreenCanvas", supported: capabilities.offscreenCanvas },
    { label: "Worker", supported: capabilities.worker },
    { label: "Canvas 2D", supported: capabilities.canvas2d },
    { label: "Pointer Events", supported: capabilities.pointerEvents },
    { label: "URL Hash", supported: capabilities.urlHash },
  ];

  const nodes = items.map((item) => {
    const badge = document.createElement("span");
    badge.className = "cap-badge";
    badge.dataset.supported = String(item.supported);
    badge.title = `${item.label}: ${item.supported ? "supported" : "unavailable"}`;
    badge.textContent = `${item.label}: ${item.supported ? "on" : "off"}`;
    return badge;
  });

  capabilityBarEl.replaceChildren(...nodes);
}

/**
 * @param {string} hash
 */
function updateHashInspector(hash) {
  const rawJson = JSON.stringify({ nodes: appState.nodes, edges: appState.edges });
  const hashBytes = new TextEncoder().encode(hash).length;
  const jsonBytes = new TextEncoder().encode(rawJson).length;
  const budget = appState.hashBudget;

  summaryHashMetaEl.textContent = `${hashBytes} B raw${
    budget && budget.compressedHashBytes !== null
      ? ` · ${budget.compressedHashBytes} B deflate-raw`
      : ""
  }`;
  codecRatioBadgeEl.textContent =
    budget && budget.compressedHashBytes !== null
      ? `Raw ${hashBytes} B -> deflate-raw ${budget.compressedHashBytes} B (-${budget.savingsPct}%)`
      : `JSON ${jsonBytes} B -> Hash ${hashBytes} B`;

  const previewHash =
    hash.length > 600
      ? `${hash.slice(0, 420)}... (${hash.length} chars total)`
      : hash;

  const previewDecoded = JSON.stringify(
    {
      camera: appState.camera,
      nodesCount: appState.nodes.length,
      edgesCount: appState.edges.length,
      selectedId: appState.selectedId,
      hashBudget: budget ?? {
        rawJsonBytes: jsonBytes,
        rawHashBytes: hashBytes,
        compressedHashBytes: null,
        compressionSupported: typeof CompressionStream === "function",
        urlSafeLimitBytes: 32000,
      },
    },
    null,
    2,
  );

  const frag = document.createDocumentFragment();
  frag.appendChild(
    createHighlightedFragment(
      document,
      `// Deterministic URL fragment synced via history.replaceState()\n${previewHash}\n\n// Decoded header & CompressionStream("deflate-raw") budget\n`,
      "wire",
    ),
  );
  frag.appendChild(createHighlightedFragment(document, previewDecoded, "json"));
  inspectorHashPreEl.replaceChildren(frag);
}

/**
 * Compute async CompressionStream("deflate-raw") budget metrics for the current snapshot.
 * @param {string} currentHash
 */
function refreshHashBudgetAsync(currentHash) {
  const seq = (budgetMeasureSeq += 1);
  const snapshot = {
    camera: { ...appState.camera },
    nodes: appState.nodes,
    edges: appState.edges,
  };
  void measureHashBudget(snapshot).then((budget) => {
    if (seq !== budgetMeasureSeq) return;
    appState.hashBudget = budget;
    updateHashInspector(currentHash);
  });
}

function updateTelemetryInspector() {
  const m = appState.lastMetrics;
  const metrics = computeViewportMetrics(appState.nodes, appState.camera, appState.viewport);
  const threadLabel =
    appState.rendererMode === "worker" ? "Worker (OffscreenCanvas)" : "Main Thread (2D Fallback)";

  summaryTelemetryMetaEl.textContent = `visible ${metrics.visibleCount}/${metrics.totalCount} · ${m.renderMs.toFixed(2)}ms · ${appState.frameStats.fps} fps`;
  telemetryThreadBadgeEl.textContent = threadLabel;

  const telemetryBody = {
    renderer: threadLabel,
    jankSimulation40ms: appState.jankSimulation,
    mainThreadFrameTelemetry: appState.frameStats,
    viewportPx: {
      width: appState.viewport.width,
      height: appState.viewport.height,
      dpr: appState.viewport.dpr,
    },
    frustumCulling: {
      visibleNodes: metrics.visibleCount,
      culledNodes: metrics.culledCount,
      totalNodes: metrics.totalCount,
      visibleIds: metrics.visibleIds.slice(0, 40),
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

  const previewNodes = appState.nodes.slice(0, 30);
  const previewEdges = appState.edges.slice(0, 30);
  const graphJson = JSON.stringify(
    {
      presetId: appState.presetId,
      camera: appState.camera,
      totalNodes: appState.nodes.length,
      totalEdges: appState.edges.length,
      nodesPreview: previewNodes,
      edgesPreview: previewEdges,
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
  hudFpsEl.textContent = `${appState.frameStats.fps} fps · max ${appState.frameStats.maxFrameMs.toFixed(1)}ms · jank ${appState.frameStats.jankFrames}`;
  hudThreadEl.textContent =
    appState.rendererMode === "worker" ? "worker:offscreen" : "main:2d-fallback";
}

function updateNodeDirectoryAndForm() {
  nodeCountPillEl.textContent = `${appState.nodes.length} nodes`;
  const metrics = computeViewportMetrics(appState.nodes, appState.camera, appState.viewport);
  const visibleSet = new Set(metrics.visibleIds);

  // For large stress graphs, show visible cards first plus selected card up to 80 items to keep DOM responsive
  let displayNodes = appState.nodes;
  if (appState.nodes.length > 80) {
    /** @type {CanvasNode[]} */
    const prioritized = [];
    const seen = new Set();
    const selectedNode = appState.nodes.find((n) => n.id === appState.selectedId);
    if (selectedNode) {
      prioritized.push(selectedNode);
      seen.add(selectedNode.id);
    }
    for (const node of appState.nodes) {
      if (prioritized.length >= 80) break;
      if (visibleSet.has(node.id) && !seen.has(node.id)) {
        prioritized.push(node);
        seen.add(node.id);
      }
    }
    for (const node of appState.nodes) {
      if (prioritized.length >= 80) break;
      if (!seen.has(node.id)) {
        prioritized.push(node);
        seen.add(node.id);
      }
    }
    displayNodes = prioritized;
  }

  const items = displayNodes.map((node) => {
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
    topRow.appendChild(titleSpan);
    topRow.appendChild(visSpan);

    const metaRow = document.createElement("span");
    metaRow.className = "node-dir-meta";
    metaRow.textContent = `${node.kind} · (${Math.round(node.x)}, ${Math.round(node.y)})`;

    btn.appendChild(topRow);
    btn.appendChild(metaRow);
    li.appendChild(btn);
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
  if (hashDebounceTimer) {
    window.clearTimeout(hashDebounceTimer);
    hashDebounceTimer = 0;
  }
  const hash = encodeStateToHash({
    camera: appState.camera,
    nodes: appState.nodes,
    edges: appState.edges,
  });
  // Only replace address bar hash when within practical browser URL budget (<= 32KB)
  if (hash.length <= 32000 && window.location.hash !== hash) {
    history.replaceState(null, "", hash);
  }
  updateHashInspector(hash);
  refreshHashBudgetAsync(hash);
  updateGraphAndHttpInspector();
}

/**
 * Debounce URL hash encoding, syntax highlighting, and DOM node directory updates
 * so high-frequency pointermove and wheel events never block the main thread.
 */
function scheduleDebouncedSync() {
  if (hashDebounceTimer) {
    window.clearTimeout(hashDebounceTimer);
  }
  hashDebounceTimer = window.setTimeout(() => {
    hashDebounceTimer = 0;
    syncUrlHashNow();
    updateNodeDirectoryAndForm();
    updateTelemetryInspector();
  }, 120);
}

function buildScenePayload() {
  return {
    camera: { ...appState.camera },
    nodes: appState.nodes.map((n) => ({ ...n })),
    edges: appState.edges.map((e) => ({ ...e })),
    selectedId: appState.selectedId,
    hoveredId: appState.hoveredId,
    darkMode: appState.darkMode,
  };
}

/**
 * Coalesce all scene render requests to at most one dispatch per animation frame.
 */
function scheduleSceneRender() {
  if (renderRafId) return;
  renderRafId = window.requestAnimationFrame(() => {
    renderRafId = 0;
    const scene = buildScenePayload();

    if (dragState.mode === "node") {
      const selected = appState.nodes.find((n) => n.id === appState.selectedId);
      if (selected) {
        coordsReadonlyEl.value = `x:${Math.round(selected.x)}, y:${Math.round(selected.y)}`;
      }
    }

    if (appState.rendererMode === "worker" && renderWorker) {
      renderWorker.postMessage({ type: "render", scene });
      return;
    }

    if (!fallbackCtx) return;
    const metrics = drawSpatialScene(fallbackCtx, {
      ...scene,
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
  if (!capabilities.offscreenCanvas || !capabilities.worker) {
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

/**
 * @param {"worker" | "main"} preferredMode
 * @param {boolean} [reuseExistingCanvas=false]
 */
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

  if (preferredMode === "worker" && capabilities.offscreenCanvas && capabilities.worker) {
    try {
      const offscreen = canvasEl.transferControlToOffscreen();
      const worker = new Worker("/canvas-renderer.js", { type: "module" });
      renderWorker = worker;
      appState.rendererMode = "worker";

      worker.addEventListener("message", (event) => {
        const msg = /** @type {Record<string, unknown> | null} */ (event.data);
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

        if (msg.type === "metrics" && msg.metrics && typeof msg.metrics === "object") {
          appState.lastMetrics = /** @type {FrameMetrics} */ (msg.metrics);
          updateHud();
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
  scheduleDebouncedSync();
}

/**
 * @param {string} presetId
 */
function loadSeedPreset(presetId) {
  const preset = getSeedGraph(presetId);
  appState.presetId = preset.id;
  appState.camera = { ...preset.camera };
  appState.nodes = preset.nodes.map((n) => ({ ...n }));
  appState.edges = preset.edges.map((e) => ({ ...e }));
  appState.selectedId = preset.nodes[0]?.id ?? null;
  presetSelectEl.value = preset.id;
  appendWireEvent("LOAD_PRESET", `${preset.id} (${preset.nodes.length} nodes)`);
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
  setStatus(`Loaded seed preset "${preset.label}" (${preset.nodes.length} nodes).`);
}

function loadStress300Graph() {
  const graph = createStressGraph(300);
  appState.presetId = graph.id;
  appState.camera = { ...graph.camera };
  appState.nodes = graph.nodes.map((n) => ({ ...n }));
  appState.edges = graph.edges.map((e) => ({ ...e }));
  appState.selectedId = graph.nodes[0]?.id ?? null;
  appendWireEvent("LOAD_STRESS", `300 nodes / ${graph.edges.length} edges across 12 clusters`);
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
  setStatus(
    `Spawned 300-node stress graph across 12 clusters. Pan/zoom and toggle 40ms jank or Worker vs Main 2D to inspect culling & frame-time isolation.`,
  );
}

/**
 * Toggle a synthetic 40ms main-thread busy loop to demonstrate Worker OffscreenCanvas vs Main-Thread 2D behavior.
 */
function toggleMainThreadJank() {
  appState.jankSimulation = !appState.jankSimulation;
  jankToggleBtn.setAttribute("aria-pressed", String(appState.jankSimulation));
  jankToggleBtn.textContent = appState.jankSimulation
    ? "Simulate 40ms Main-Thread Jank: ON"
    : "Simulate 40ms Main-Thread Jank: Off";

  if (jankIntervalId) {
    window.clearInterval(jankIntervalId);
    jankIntervalId = 0;
  }

  if (appState.jankSimulation) {
    appState.frameStats.jankFrames = 0;
    appState.frameStats.maxFrameMs = 0;
    jankIntervalId = window.setInterval(() => {
      const stopAt = performance.now() + 40;
      while (performance.now() < stopAt) {
        // Intentional synchronous main-thread stall for frame-time contrast
      }
    }, 120);
    appendWireEvent("JANK_SIM", "Enabled 40ms main-thread CPU stall every 120ms");
    setStatus(
      "Main-thread 40ms jank simulation active. Pan/zoom in Worker OffscreenCanvas vs Main 2D Fallback to observe frame times.",
    );
  } else {
    appendWireEvent("JANK_SIM", "Disabled 40ms main-thread CPU stall");
    setStatus("Main-thread 40ms jank simulation stopped.");
  }
  updateTelemetryInspector();
}

/**
 * Continuous lightweight rAF telemetry monitor tracking main-thread frame deltas, FPS, and jank (>32ms).
 */
function startFrameTelemetryLoop() {
  let lastTs = performance.now();
  /** @type {number[]} */
  const deltas = [];
  let lastHudTick = lastTs;

  /**
   * @param {number} now
   */
  const tick = (now) => {
    const dt = now - lastTs;
    lastTs = now;
    if (dt > 0 && dt < 2000) {
      deltas.push(dt);
      if (deltas.length > 30) deltas.shift();
      if (dt > 32) {
        appState.frameStats.jankFrames += 1;
      }
      if (dt > appState.frameStats.maxFrameMs) {
        appState.frameStats.maxFrameMs = roundCoord(dt, 1);
      }
    }

    if (now - lastHudTick >= 350 && deltas.length > 0) {
      lastHudTick = now;
      const sum = deltas.reduce((acc, v) => acc + v, 0);
      const avg = sum / deltas.length;
      appState.frameStats.avgFrameMs = roundCoord(avg, 1);
      appState.frameStats.fps = Math.min(120, Math.max(1, Math.round(1000 / avg)));
      updateHud();
    }

    window.requestAnimationFrame(tick);
  };

  window.requestAnimationFrame(tick);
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
    maxY = Math.max(maxY, n.h + n.y);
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

/**
 * @param {string} [titleOverride]
 */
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
  setStatus(`Added branch card "${result.node.title}" (${result.node.id}) and updated #cam= URL snapshot.`);
  return result.node;
}

/**
 * Import a hypermedia-islands-lab `#trail=` hash onto the spatial canvas.
 * @param {string} rawInput
 * @returns {boolean}
 */
function importHypermediaTrailHash(rawInput) {
  const decoded = decodeHypermediaTrail(rawInput);
  if (!decoded) {
    setStatus("Invalid #trail= payload. Provide a #trail=<base64url> fragment from hypermedia-islands-lab.");
    return false;
  }
  appState.presetId = "imported-trail";
  appState.camera = decoded.camera;
  appState.nodes = decoded.nodes;
  appState.edges = decoded.edges;
  appState.selectedId = decoded.nodes[0]?.id ?? null;
  appendWireEvent("IMPORT_TRAIL", `Loaded ${decoded.stepCount} trail steps from #trail=`);
  syncUrlHashNow();
  scheduleSceneRender();
  updateNodeDirectoryAndForm();
  updateTelemetryInspector();
  setStatus(`Imported ${decoded.stepCount} linked cards from #trail= hash onto the spatial canvas.`);
  return true;
}

function buildSampleTrailHash() {
  const sampleSteps = [
    {
      title: "Four-Direction Hypermedia",
      url: "https://aifoc.us/hypermedia/",
      note: "Bidirectional links and StretchText preserve parallel exploration context.",
    },
    {
      title: "Web Islands & Capability Composition",
      url: "https://aifoc.us/embedding/",
      note: "Isolated iframes with typed MessageChannel contracts avoid ambient credential leaks.",
    },
    {
      title: "Links, Transclusion & Crawler Incentives",
      url: "https://aifoc.us/a-link-is-all-you-need/",
      note: "Fragment citations (#:~:text=) retain publisher provenance.",
    },
  ];
  return `#trail=${base64UrlEncodeUtf8(JSON.stringify(sampleSteps))}`;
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

/**
 * @param {PointerEvent | WheelEvent} event
 */
function getCanvasPointerCoords(event) {
  const rect = canvasEl.getBoundingClientRect();
  return {
    sx: event.clientX - rect.left,
    sy: event.clientY - rect.top,
  };
}

/**
 * @param {HTMLCanvasElement} targetCanvas
 */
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
      scheduleDebouncedSync();
      return;
    }

    if (dragState.mode === "node" && dragState.pointerId === event.pointerId) {
      const dx = (sx - dragState.startScreenX) / appState.camera.zoom;
      const dy = (sy - dragState.startScreenY) / appState.camera.zoom;
      const target = appState.nodes.find((n) => n.id === appState.selectedId);
      if (target) {
        target.x = roundCoord(dragState.startNodeX + dx, 1);
        target.y = roundCoord(dragState.startNodeY + dy, 1);
        scheduleSceneRender();
        scheduleDebouncedSync();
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

  /**
   * @param {PointerEvent} event
   */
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
      scheduleDebouncedSync();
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
      scheduleSceneRender();
      scheduleDebouncedSync();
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

  const trailDecoded = decodeHypermediaTrail(window.location.hash);
  if (trailDecoded) {
    appState.presetId = "imported-trail";
    appState.camera = trailDecoded.camera;
    appState.nodes = trailDecoded.nodes;
    appState.edges = trailDecoded.edges;
    appState.selectedId = trailDecoded.nodes[0]?.id ?? null;
    appendWireEvent("IMPORT_TRAIL", `Hydrated ${trailDecoded.stepCount} trail cards from location.hash`);
    syncUrlHashNow();
    updateNodeDirectoryAndForm();
    setStatus(`Hydrated ${trailDecoded.stepCount} linked cards from #trail= URL fragment.`);
    return;
  }

  const camOnly = decodeCameraFromHash(window.location.hash);
  const seed = getSeedGraph("hypermedia-threads");
  appState.presetId = seed.id;
  appState.camera = camOnly ?? { ...seed.camera };
  appState.nodes = seed.nodes.map((n) => ({ ...n }));
  appState.edges = seed.edges.map((e) => ({ ...e }));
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

    /** @type {Record<string, string>} */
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

    /** @type {Record<string, string>} */
    const apiHeaders = {};
    for (const key of ["content-type", "cache-control", "access-control-allow-origin"]) {
      const val = apiRes.headers.get(key);
      apiHeaders[key] = val ?? "(not set)";
    }

    let apiPresetCount = null;
    if (apiRes.ok) {
      const data = /** @type {{ presets?: unknown[] }} */ (await apiRes.json());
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

  stress300Btn.addEventListener("click", () => {
    loadStress300Graph();
  });

  jankToggleBtn.addEventListener("click", () => {
    toggleMainThreadJank();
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
      exactMatch && decoded
        ? `exact-match (${encoded.length} chars, ${decoded.nodes.length} nodes)`
        : "mismatch",
    );
    updateHashInspector(encoded);
    refreshHashBudgetAsync(encoded);
    updateTelemetryInspector();
    setStatus(
      exactMatch && decoded
        ? `Deterministic #cam= round-trip verified (${encoded.length} chars -> ${decoded.nodes.length} nodes, ${decoded.edges.length} edges, exact byte match).`
        : "Hash round-trip verification failed.",
    );
  });

  copyHashBtn.addEventListener("click", () => {
    void copyShareableSnapshotUrl();
  });

  // 3 Quick Experiments actions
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
    scheduleDebouncedSync();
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

  trailImportFormEl.addEventListener("submit", (event) => {
    event.preventDefault();
    importHypermediaTrailHash(trailImportInputEl.value);
  });

  sampleTrailBtn.addEventListener("click", () => {
    const sampleHash = buildSampleTrailHash();
    trailImportInputEl.value = sampleHash;
    importHypermediaTrailHash(sampleHash);
  });

  window.addEventListener("hashchange", () => {
    const decoded = decodeStateFromHash(window.location.hash);
    if (decoded) {
      appState.camera = decoded.camera;
      appState.nodes = decoded.nodes;
      appState.edges = decoded.edges;
      if (!appState.nodes.some((n) => n.id === appState.selectedId)) {
        appState.selectedId = appState.nodes[0]?.id ?? null;
      }
      updateHashInspector(window.location.hash);
      refreshHashBudgetAsync(window.location.hash);
      scheduleSceneRender();
      updateNodeDirectoryAndForm();
      updateTelemetryInspector();
      updateGraphAndHttpInspector();
      return;
    }

    if (window.location.hash.includes("trail=")) {
      importHypermediaTrailHash(window.location.hash);
    }
  });

  if (darkModeQuery) {
    darkModeQuery.addEventListener("change", (event) => {
      appState.darkMode = event.matches;
      scheduleSceneRender();
    });
  }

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
  setupEmbedBridge();
  for (const el of document.querySelectorAll(".blueprint-code code")) {
    const codeEl = /** @type {HTMLElement} */ (el);
    const lang = /** @type {import('./lib/syntax-highlight.d.ts').HighlightLanguage} */ (
      codeEl.dataset.lang || "js"
    );
    highlightElement(codeEl, codeEl.textContent || "", lang);
  }
  renderCapabilityBadges();
  attachCanvasInputListeners(canvasEl);
  wireControls();
  hydrateFromHashOrSeed();
  initRenderer(capabilities.offscreenCanvas && capabilities.worker ? "worker" : "main", true);
  startFrameTelemetryLoop();
  void probeWorkerEndpoints();
}

bootstrap();
