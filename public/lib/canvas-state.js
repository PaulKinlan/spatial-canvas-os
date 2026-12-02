/**
 * Pure spatial graph presets, coordinate transforms, viewport frustum culling,
 * and deterministic URL hash codec for spatial-canvas-os.
 *
 * Uses only Web-standard APIs (TextEncoder, TextDecoder, btoa, atob, URLSearchParams)
 * so this module executes identically in browsers, Web Workers, Cloudflare Workers, and Node.
 */

export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 4.0;

/** @type {Record<string, import('./canvas-state.d.ts').SeedGraph>} */
export const SEED_GRAPHS = Object.freeze({
  "hypermedia-threads": Object.freeze({
    id: "hypermedia-threads",
    label: "Hypermedia Threads",
    description:
      "URL-addressed spatial notebook graph showing hypermedia documents, offscreen Worker rendering, and cross-origin iframe embedding.",
    camera: Object.freeze({ x: 0, y: 10, zoom: 0.86 }),
    nodes: Object.freeze([
      Object.freeze({
        id: "ht-root",
        title: "URL-Addressed Canvas",
        kind: "hypermedia",
        x: -130,
        y: -215,
        w: 260,
        h: 126,
        summary:
          "Encodes camera coordinates and graph deltas into #cam=x,y,z&g=... with zero server-side state.",
      }),
      Object.freeze({
        id: "ht-affordance",
        title: "Hypermedia Controls",
        kind: "specification",
        x: -440,
        y: -25,
        w: 250,
        h: 126,
        summary:
          "Documents carry inline links, controls, and state transitions instead of out-of-band SDK contracts.",
      }),
      Object.freeze({
        id: "ht-spatial",
        title: "2D Spatial Indexing",
        kind: "surface",
        x: -130,
        y: -25,
        w: 260,
        h: 126,
        summary:
          "World-space coordinates preserve parallel reading branches instead of flattening threads into scroll history.",
      }),
      Object.freeze({
        id: "ht-offscreen",
        title: "OffscreenCanvas Worker",
        kind: "runtime",
        x: 185,
        y: -25,
        w: 260,
        h: 126,
        summary:
          "Transfers canvas presentation off the main thread via transferControlToOffscreen() and postMessage.",
      }),
      Object.freeze({
        id: "ht-snapshot",
        title: "Deterministic Snapshots",
        kind: "protocol",
        x: -440,
        y: 165,
        w: 250,
        h: 126,
        summary:
          "Canonical JSON and Base64URL serialization ensure identical hashes reconstruct identical layouts.",
      }),
      Object.freeze({
        id: "ht-embed",
        title: "Cross-Origin Frame Embed",
        kind: "surface",
        x: -130,
        y: 165,
        w: 260,
        h: 126,
        summary:
          "frame-ancestors CSP allows aifoc.us embedding while omitting COEP require-corp headers.",
      }),
      Object.freeze({
        id: "ht-frustum",
        title: "Viewport Frustum Culling",
        kind: "runtime",
        x: 185,
        y: 165,
        w: 260,
        h: 126,
        summary:
          "Tests node bounding boxes against world-space viewport extents before submitting 2D draw calls.",
      }),
    ]),
    edges: Object.freeze([
      Object.freeze({ from: "ht-root", to: "ht-affordance", relation: "links-via" }),
      Object.freeze({ from: "ht-root", to: "ht-spatial", relation: "addresses" }),
      Object.freeze({ from: "ht-root", to: "ht-offscreen", relation: "renders-with" }),
      Object.freeze({ from: "ht-affordance", to: "ht-snapshot", relation: "serializes-to" }),
      Object.freeze({ from: "ht-spatial", to: "ht-embed", relation: "embeds-in" }),
      Object.freeze({ from: "ht-offscreen", to: "ht-frustum", relation: "culls-using" }),
    ]),
  }),

  "protocol-stack": Object.freeze({
    id: "protocol-stack",
    label: "Protocol Stack Graph",
    description:
      "Execution pipeline from Cloudflare Edge Worker headers through Pointer Events capture into OffscreenCanvas rasterization.",
    camera: Object.freeze({ x: 0, y: 0, zoom: 0.86 }),
    nodes: Object.freeze([
      Object.freeze({
        id: "ps-edge",
        title: "Cloudflare Edge Worker",
        kind: "runtime",
        x: -135,
        y: -230,
        w: 270,
        h: 122,
        summary:
          "Intercepts / and /api/* via run_worker_first and attaches explicit frame-ancestors CSP directives.",
      }),
      Object.freeze({
        id: "ps-csp",
        title: "Iframe Security Boundary",
        kind: "protocol",
        x: -445,
        y: -55,
        w: 255,
        h: 122,
        summary:
          "Permits https://aifoc.us frame ancestors without COEP require-corp so embedded documents load cleanly.",
      }),
      Object.freeze({
        id: "ps-pointer",
        title: "Pointer Events Capture",
        kind: "specification",
        x: -135,
        y: -55,
        w: 270,
        h: 122,
        summary:
          "Normalizes mouse, pen, and touch input via setPointerCapture() and CSS touch-action: none.",
      }),
      Object.freeze({
        id: "ps-codec",
        title: "Base64URL Hash Codec",
        kind: "hypermedia",
        x: 190,
        y: -55,
        w: 255,
        h: 122,
        summary:
          "Synchronizes camera and node coordinates into location.hash using history.replaceState().",
      }),
      Object.freeze({
        id: "ps-worker",
        title: "Module Render Worker",
        kind: "runtime",
        x: -135,
        y: 125,
        w: 270,
        h: 122,
        summary:
          "Coalesces scene states across requestAnimationFrame ticks inside public/canvas-renderer.js.",
      }),
      Object.freeze({
        id: "ps-raster",
        title: "Offscreen / 2D Fallback",
        kind: "surface",
        x: 190,
        y: 125,
        w: 255,
        h: 122,
        summary:
          "Executes shared 2D vector drawing commands on OffscreenCanvas or main-thread 2D Canvas.",
      }),
    ]),
    edges: Object.freeze([
      Object.freeze({ from: "ps-edge", to: "ps-csp", relation: "enforces" }),
      Object.freeze({ from: "ps-edge", to: "ps-pointer", relation: "serves" }),
      Object.freeze({ from: "ps-pointer", to: "ps-codec", relation: "writes" }),
      Object.freeze({ from: "ps-pointer", to: "ps-worker", relation: "dispatches" }),
      Object.freeze({ from: "ps-worker", to: "ps-raster", relation: "composites" }),
      Object.freeze({ from: "ps-codec", to: "ps-raster", relation: "hydrates" }),
    ]),
  }),

  "research-branching": Object.freeze({
    id: "research-branching",
    label: "Research Branching Tree",
    description:
      "Comparison between monolithic super-app containers and URL-forkable, origin-isolated hypermedia surfaces.",
    camera: Object.freeze({ x: 0, y: 25, zoom: 0.82 }),
    nodes: Object.freeze([
      Object.freeze({
        id: "rb-origin",
        title: "Monolithic Super App",
        kind: "surface",
        x: -130,
        y: -255,
        w: 260,
        h: 122,
        summary:
          "Bundles vertical utilities inside a single closed container with proprietary deep links.",
      }),
      Object.freeze({
        id: "rb-split",
        title: "Composable Web Surfaces",
        kind: "hypermedia",
        x: -130,
        y: -80,
        w: 260,
        h: 122,
        summary:
          "Separates capabilities into independent web origins composed via standard URLs and iframes.",
      }),
      Object.freeze({
        id: "rb-branch-a",
        title: "Branch A: URL State",
        kind: "branch",
        x: -435,
        y: 105,
        w: 250,
        h: 122,
        summary:
          "Encodes viewport and node edits inside #cam= hashes so every snapshot URL is immediately forkable.",
      }),
      Object.freeze({
        id: "rb-branch-b",
        title: "Branch B: Scoped Origins",
        kind: "branch",
        x: -130,
        y: 105,
        w: 260,
        h: 122,
        summary:
          "Browsers enforce origin isolation, permissions, and storage boundaries without host container trust.",
      }),
      Object.freeze({
        id: "rb-branch-c",
        title: "Branch C: Edge Manifests",
        kind: "branch",
        x: 185,
        y: 105,
        w: 255,
        h: 122,
        summary:
          "Stateless Workers publish hypermedia presets (/api/seed-graphs) with zero persistent session coupling.",
      }),
      Object.freeze({
        id: "rb-leaf",
        title: "Forkable Research Graph",
        kind: "protocol",
        x: -285,
        y: 285,
        w: 265,
        h: 122,
        summary:
          "Any reader can drag nodes, add a branch card, and copy the hash URL to pass state directly.",
      }),
    ]),
    edges: Object.freeze([
      Object.freeze({ from: "rb-origin", to: "rb-split", relation: "decomposes-into" }),
      Object.freeze({ from: "rb-split", to: "rb-branch-a", relation: "branches-to" }),
      Object.freeze({ from: "rb-split", to: "rb-branch-b", relation: "branches-to" }),
      Object.freeze({ from: "rb-split", to: "rb-branch-c", relation: "branches-to" }),
      Object.freeze({ from: "rb-branch-a", to: "rb-leaf", relation: "enables" }),
      Object.freeze({ from: "rb-branch-b", to: "rb-leaf", relation: "isolates" }),
    ]),
  }),
});

export const GRAPH_PRESET_ORDER = Object.freeze([
  "hypermedia-threads",
  "protocol-stack",
  "research-branching",
]);

export const SEED_GRAPH_LIST = Object.freeze(
  GRAPH_PRESET_ORDER.map((id) => SEED_GRAPHS[id]),
);

/**
 * Round a finite numeric coordinate to fixed decimal places and normalize -0 to 0.
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {number}
 */
export function roundCoord(value, decimals = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Clamp zoom factor into a safe operating interval.
 * @param {number} zoom
 * @returns {number}
 */
export function clampZoom(zoom) {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Return a mutable deep clone of a seed graph preset.
 * @param {string} presetId
 * @returns {import('./canvas-state.d.ts').SeedGraph}
 */
export function getSeedGraph(presetId) {
  const preset = SEED_GRAPHS[presetId] ?? SEED_GRAPHS["hypermedia-threads"];
  return {
    id: preset.id,
    label: preset.label,
    description: preset.description,
    camera: { ...preset.camera },
    nodes: preset.nodes.map((node) => ({ ...node })),
    edges: preset.edges.map((edge) => ({ ...edge })),
  };
}

/**
 * Convert world coordinates (wx, wy) to viewport screen coordinates (sx, sy).
 * Camera (x, y) represents the world coordinate anchored at viewport center.
 * @param {number} wx
 * @param {number} wy
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} [viewport]
 * @returns {{ x: number, y: number }}
 */
export function worldToScreen(wx, wy, camera, viewport = { width: 0, height: 0 }) {
  const zoom = clampZoom(camera.zoom);
  const cx = (viewport?.width ?? 0) / 2;
  const cy = (viewport?.height ?? 0) / 2;
  return {
    x: (wx - camera.x) * zoom + cx,
    y: (wy - camera.y) * zoom + cy,
  };
}

/**
 * Convert viewport screen coordinates (sx, sy) to world coordinates (wx, wy).
 * Exact inverse of worldToScreen().
 * @param {number} sx
 * @param {number} sy
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} [viewport]
 * @returns {{ x: number, y: number }}
 */
export function screenToWorld(sx, sy, camera, viewport = { width: 0, height: 0 }) {
  const zoom = clampZoom(camera.zoom);
  const cx = (viewport?.width ?? 0) / 2;
  const cy = (viewport?.height ?? 0) / 2;
  return {
    x: (sx - cx) / zoom + camera.x,
    y: (sy - cy) / zoom + camera.y,
  };
}

/**
 * Compute a new camera state after zooming so the world point under (screenX, screenY) remains stationary.
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {number} screenX
 * @param {number} screenY
 * @param {number} nextZoom
 * @param {import('./canvas-state.d.ts').ViewportSize} viewport
 * @returns {import('./canvas-state.d.ts').CameraState}
 */
export function zoomCameraAtScreenPoint(camera, screenX, screenY, nextZoom, viewport) {
  const clampedZoom = clampZoom(nextZoom);
  const worldAnchor = screenToWorld(screenX, screenY, camera, viewport);
  const cx = (viewport?.width ?? 0) / 2;
  const cy = (viewport?.height ?? 0) / 2;
  return {
    x: roundCoord(worldAnchor.x - (screenX - cx) / clampedZoom, 2),
    y: roundCoord(worldAnchor.y - (screenY - cy) / clampedZoom, 2),
    zoom: roundCoord(clampedZoom, 3),
  };
}

/**
 * Hit-test world coordinates against nodes in reverse paint order (top-most node first).
 * @param {ReadonlyArray<import('./canvas-state.d.ts').CanvasNode>} nodes
 * @param {number} wx
 * @param {number} wy
 * @returns {import('./canvas-state.d.ts').CanvasNode | null}
 */
export function hitTestNode(nodes, wx, wy) {
  if (!Array.isArray(nodes) || !Number.isFinite(wx) || !Number.isFinite(wy)) {
    return null;
  }
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (
      wx >= node.x &&
      wx <= node.x + node.w &&
      wy >= node.y &&
      wy <= node.y + node.h
    ) {
      return node;
    }
  }
  return null;
}

/**
 * Compute world-space bounding rectangle of the visible viewport frustum.
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} viewport
 * @returns {import('./canvas-state.d.ts').WorldBounds}
 */
export function getViewportWorldBounds(camera, viewport) {
  const width = Math.max(0, viewport?.width ?? 0);
  const height = Math.max(0, viewport?.height ?? 0);
  const topLeft = screenToWorld(0, 0, camera, { width, height });
  const bottomRight = screenToWorld(width, height, camera, { width, height });
  return {
    minX: topLeft.x,
    minY: topLeft.y,
    maxX: bottomRight.x,
    maxY: bottomRight.y,
    width: bottomRight.x - topLeft.x,
    height: bottomRight.y - topLeft.y,
  };
}

/**
 * Determine whether a node AABB intersects the world-space viewport frustum.
 * @param {import('./canvas-state.d.ts').CanvasNode} node
 * @param {import('./canvas-state.d.ts').WorldBounds} bounds
 * @returns {boolean}
 */
export function isNodeVisibleInViewport(node, bounds) {
  return (
    node.x + node.w >= bounds.minX &&
    node.x <= bounds.maxX &&
    node.y + node.h >= bounds.minY &&
    node.y <= bounds.maxY
  );
}

/**
 * Compute full viewport frustum culling metrics for a node list.
 * @param {ReadonlyArray<import('./canvas-state.d.ts').CanvasNode>} nodes
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} viewport
 * @returns {import('./canvas-state.d.ts').ViewportMetrics}
 */
export function computeViewportMetrics(nodes, camera, viewport) {
  const bounds = getViewportWorldBounds(camera, viewport);
  const list = Array.isArray(nodes) ? nodes : [];
  /** @type {string[]} */
  const visibleIds = [];
  for (const node of list) {
    if (isNodeVisibleInViewport(node, bounds)) {
      visibleIds.push(node.id);
    }
  }
  return {
    visibleCount: visibleIds.length,
    culledCount: list.length - visibleIds.length,
    totalCount: list.length,
    visibleIds,
    bounds,
  };
}

/**
 * Count how many nodes intersect the current viewport frustum.
 * @param {ReadonlyArray<import('./canvas-state.d.ts').CanvasNode>} nodes
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} viewport
 * @returns {number}
 */
export function computeVisibleViewportCount(nodes, camera, viewport) {
  return computeViewportMetrics(nodes, camera, viewport).visibleCount;
}

/**
 * Encode UTF-8 string into unpadded Base64URL.
 * @param {string} text
 * @returns {string}
 */
export function base64UrlEncodeUtf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Decode unpadded Base64URL string back into UTF-8 text. Returns null on invalid input.
 * @param {string} encoded
 * @returns {string | null}
 */
export function base64UrlDecodeUtf8(encoded) {
  if (typeof encoded !== "string" || encoded.length === 0) {
    return null;
  }
  if (!/^[A-Za-z0-9\-_]+$/.test(encoded)) {
    return null;
  }
  const padded = encoded
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(encoded.length / 4) * 4, "=");
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Normalize a single node into deterministic property order and finite coordinates.
 * @param {unknown} raw
 * @returns {import('./canvas-state.d.ts').CanvasNode | null}
 */
function normalizeNode(raw) {
  if (!raw || typeof raw !== "object") return null;
  const item = /** @type {Record<string, unknown>} */ (raw);
  if (
    typeof item.id !== "string" ||
    item.id.length === 0 ||
    typeof item.title !== "string" ||
    typeof item.kind !== "string" ||
    typeof item.summary !== "string"
  ) {
    return null;
  }
  const x = Number(item.x);
  const y = Number(item.y);
  const w = Number(item.w);
  const h = Number(item.h);
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w <= 0 ||
    h <= 0
  ) {
    return null;
  }
  return {
    id: item.id,
    title: item.title,
    kind: item.kind,
    x: roundCoord(x, 1),
    y: roundCoord(y, 1),
    w: roundCoord(w, 1),
    h: roundCoord(h, 1),
    summary: item.summary,
  };
}

/**
 * Normalize a single edge into deterministic property order.
 * @param {unknown} raw
 * @returns {import('./canvas-state.d.ts').CanvasEdge | null}
 */
function normalizeEdge(raw) {
  if (!raw || typeof raw !== "object") return null;
  const item = /** @type {Record<string, unknown>} */ (raw);
  if (
    typeof item.from !== "string" ||
    item.from.length === 0 ||
    typeof item.to !== "string" ||
    item.to.length === 0 ||
    typeof item.relation !== "string"
  ) {
    return null;
  }
  return {
    from: item.from,
    to: item.to,
    relation: item.relation,
  };
}

/**
 * Normalize camera coordinates with deterministic rounding.
 * @param {Partial<import('./canvas-state.d.ts').CameraState> | null | undefined} camera
 * @returns {import('./canvas-state.d.ts').CameraState}
 */
export function normalizeCamera(camera) {
  return {
    x: roundCoord(Number(camera?.x ?? 0), 1),
    y: roundCoord(Number(camera?.y ?? 0), 1),
    zoom: roundCoord(clampZoom(Number(camera?.zoom ?? 1)), 3),
  };
}

/**
 * Serialize camera coordinates and graph nodes/edges deterministically into `#cam=x,y,z&g=...`.
 * @param {import('./canvas-state.d.ts').CanvasSnapshot} state
 * @returns {string}
 */
export function encodeStateToHash({ camera, nodes, edges }) {
  const normCamera = normalizeCamera(camera);
  const normNodes = (Array.isArray(nodes) ? nodes : [])
    .map(normalizeNode)
    .filter(/** @returns {n is import('./canvas-state.d.ts').CanvasNode} */ (n) => n !== null);
  const normEdges = (Array.isArray(edges) ? edges : [])
    .map(normalizeEdge)
    .filter(/** @returns {e is import('./canvas-state.d.ts').CanvasEdge} */ (e) => e !== null);

  const payload = JSON.stringify({
    nodes: normNodes,
    edges: normEdges,
  });
  const encodedGraph = base64UrlEncodeUtf8(payload);
  return `#cam=${normCamera.x},${normCamera.y},${normCamera.zoom}&g=${encodedGraph}`;
}

/**
 * Parse only the `cam=x,y,zoom` portion from a URL hash string.
 * @param {string} hash
 * @returns {import('./canvas-state.d.ts').CameraState | null}
 */
export function decodeCameraFromHash(hash) {
  if (typeof hash !== "string" || hash.length === 0) return null;
  const fragment = hash.includes("#") ? hash.slice(hash.indexOf("#") + 1) : hash;
  const params = new URLSearchParams(fragment);
  const camParam = params.get("cam");
  if (!camParam) return null;
  const parts = camParam.split(",");
  if (parts.length !== 3) return null;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  const zoom = Number(parts[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zoom) || zoom <= 0) {
    return null;
  }
  return normalizeCamera({ x, y, zoom });
}

/**
 * Decode a `#cam=x,y,z&g=...` URL hash back into `{ camera, nodes, edges }`.
 * Returns `null` when the hash is empty, malformed, or fails structural validation.
 * @param {string} hash
 * @returns {import('./canvas-state.d.ts').CanvasSnapshot | null}
 */
export function decodeStateFromHash(hash) {
  if (typeof hash !== "string" || hash.length === 0) return null;
  const fragment = hash.includes("#") ? hash.slice(hash.indexOf("#") + 1) : hash;
  if (fragment.length === 0) return null;

  const params = new URLSearchParams(fragment);
  const camera = decodeCameraFromHash(fragment);
  const gParam = params.get("g");
  if (!camera || !gParam) return null;

  const jsonText = base64UrlDecodeUtf8(gParam);
  if (!jsonText) return null;

  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") return null;
  const record = /** @type {Record<string, unknown>} */ (parsed);
  if (!Array.isArray(record.nodes) || !Array.isArray(record.edges)) return null;

  const nodes = [];
  for (const item of record.nodes) {
    const node = normalizeNode(item);
    if (!node) return null;
    nodes.push(node);
  }

  const edges = [];
  for (const item of record.edges) {
    const edge = normalizeEdge(item);
    if (!edge) return null;
    edges.push(edge);
  }

  return { camera, nodes, edges };
}

/**
 * Create a new research branch node positioned near a parent node (or camera center)
 * and append a directed edge if a parent node exists.
 * @param {{
 *   nodes: ReadonlyArray<import('./canvas-state.d.ts').CanvasNode>,
 *   edges: ReadonlyArray<import('./canvas-state.d.ts').CanvasEdge>,
 *   camera: import('./canvas-state.d.ts').CameraState,
 *   parentNodeId?: string | null,
 *   title?: string,
 *   kind?: string,
 *   summary?: string,
 *   relation?: string
 * }} input
 * @returns {{
 *   node: import('./canvas-state.d.ts').CanvasNode,
 *   edge: import('./canvas-state.d.ts').CanvasEdge | null,
 *   nodes: import('./canvas-state.d.ts').CanvasNode[],
 *   edges: import('./canvas-state.d.ts').CanvasEdge[]
 * }}
 */
export function createBranchNode(input) {
  const existingNodes = Array.isArray(input.nodes) ? input.nodes : [];
  const existingEdges = Array.isArray(input.edges) ? input.edges : [];
  const parent =
    input.parentNodeId != null
      ? existingNodes.find((n) => n.id === input.parentNodeId) ?? null
      : null;

  const existingIds = new Set(existingNodes.map((n) => n.id));
  let maxBranchNum = 0;
  for (const existing of existingNodes) {
    const match = /^branch-(\d+)$/.exec(existing.id);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxBranchNum) {
        maxBranchNum = parsed;
      }
    }
  }

  let index = Math.max(existingNodes.length, maxBranchNum) + 1;
  while (existingIds.has(`branch-${index}`)) {
    index += 1;
  }

  const offsetStep = existingNodes.filter((n) => n.id.startsWith("branch-")).length;
  const x = parent
    ? roundCoord(parent.x + (offsetStep % 2 === 0 ? 290 : -40), 1)
    : roundCoord((input.camera?.x ?? 0) - 125 + (offsetStep % 3) * 32, 1);
  const y = parent
    ? roundCoord(parent.y + parent.h + 56 + Math.floor(offsetStep / 2) * 28, 1)
    : roundCoord((input.camera?.y ?? 0) - 60 + (offsetStep % 3) * 28, 1);

  const id = `branch-${index}`;
  /** @type {import('./canvas-state.d.ts').CanvasNode} */
  const node = {
    id,
    title: input.title?.trim() || `Branch Note ${index}`,
    kind: input.kind?.trim() || "branch",
    x,
    y,
    w: 250,
    h: 124,
    summary:
      input.summary?.trim() ||
      "Client-authored research branch persisted directly in #cam= URL hash state.",
  };

  /** @type {import('./canvas-state.d.ts').CanvasEdge | null} */
  const edge = parent
    ? {
        from: parent.id,
        to: node.id,
        relation: input.relation?.trim() || "branches-to",
      }
    : null;

  return {
    node,
    edge,
    nodes: [...existingNodes, node],
    edges: edge ? [...existingEdges, edge] : [...existingEdges],
  };
}

/**
 * Deterministically generate a clustered spatial stress graph across a wide world
 * so frustum culling and Worker OffscreenCanvas frame isolation can be measured.
 * @param {number} [nodeCount=300]
 * @returns {import('./canvas-state.d.ts').SeedGraph}
 */
export function createStressGraph(nodeCount = 300) {
  const count = Math.max(12, Math.min(1000, Math.floor(Number(nodeCount) || 300)));
  const kinds = ["hypermedia", "specification", "runtime", "protocol", "surface", "branch"];
  const relations = ["cites", "derives", "routes-to", "bounds", "culls", "branches-to"];
  const clusterCount = 12;
  const clusterCols = 4;
  const clusterSpacingX = 1650;
  const clusterSpacingY = 1450;
  const nodesPerCluster = Math.ceil(count / clusterCount);

  /** @type {import('./canvas-state.d.ts').CanvasNode[]} */
  const nodes = [];
  /** @type {import('./canvas-state.d.ts').CanvasEdge[]} */
  const edges = [];

  for (let i = 0; i < count; i += 1) {
    const clusterIdx = Math.floor(i / nodesPerCluster);
    const localIdx = i % nodesPerCluster;
    const clusterCol = clusterIdx % clusterCols;
    const clusterRow = Math.floor(clusterIdx / clusterCols);
    const baseX = (clusterCol - 1.5) * clusterSpacingX;
    const baseY = (clusterRow - 1) * clusterSpacingY;

    const innerCols = 5;
    const col = localIdx % innerCols;
    const row = Math.floor(localIdx / innerCols);
    const jitterX = ((i * 37) % 41) - 20;
    const jitterY = ((i * 53) % 35) - 17;

    const x = roundCoord(baseX + col * 290 + jitterX, 1);
    const y = roundCoord(baseY + row * 175 + jitterY, 1);
    const kind = kinds[i % kinds.length];

    nodes.push({
      id: `stress-${i + 1}`,
      title: `Cluster ${clusterIdx + 1} · Card ${localIdx + 1}`,
      kind,
      x,
      y,
      w: 245,
      h: 118,
      summary: `Stress benchmark card #${i + 1} in cluster ${clusterIdx + 1} for AABB frustum culling.`,
    });

    if (localIdx > 0) {
      const parentLocal = Math.floor((localIdx - 1) / 2);
      const parentIdx = clusterIdx * nodesPerCluster + parentLocal;
      if (parentIdx < i) {
        edges.push({
          from: `stress-${parentIdx + 1}`,
          to: `stress-${i + 1}`,
          relation: relations[i % relations.length],
        });
      }
    } else if (clusterIdx > 0) {
      const prevHubIdx = (clusterIdx - 1) * nodesPerCluster;
      edges.push({
        from: `stress-${prevHubIdx + 1}`,
        to: `stress-${i + 1}`,
        relation: "cross-cluster",
      });
    }
  }

  const anchor = nodes[0];
  return {
    id: `stress-${count}`,
    label: `${count}-Node Stress Graph`,
    description:
      "Clustered multi-thousand-pixel benchmark graph exercising AABB viewport culling and Worker OffscreenCanvas frame isolation.",
    camera: {
      x: roundCoord(anchor.x + 360, 1),
      y: roundCoord(anchor.y + 220, 1),
      zoom: 0.85,
    },
    nodes,
    edges,
  };
}

/**
 * Encode raw Uint8Array bytes into unpadded Base64URL.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function base64UrlEncodeBytes(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Measure raw vs CompressionStream("deflate-raw") URL hash byte budgets for a snapshot.
 * Falls back cleanly when CompressionStream is unavailable.
 * @param {import('./canvas-state.d.ts').CanvasSnapshot} state
 * @returns {Promise<import('./canvas-state.d.ts').HashBudgetMetrics>}
 */
export async function measureHashBudget(state) {
  const normCamera = normalizeCamera(state.camera);
  const rawHash = encodeStateToHash(state);
  const encoder = new TextEncoder();
  const payload = JSON.stringify({
    nodes: (Array.isArray(state.nodes) ? state.nodes : [])
      .map(normalizeNode)
      .filter(/** @returns {n is import('./canvas-state.d.ts').CanvasNode} */ (n) => n !== null),
    edges: (Array.isArray(state.edges) ? state.edges : [])
      .map(normalizeEdge)
      .filter(/** @returns {e is import('./canvas-state.d.ts').CanvasEdge} */ (e) => e !== null),
  });
  const payloadBytes = encoder.encode(payload);
  const rawJsonBytes = payloadBytes.length;
  const rawHashBytes = encoder.encode(rawHash).length;
  const urlSafeLimitBytes = 32000;

  if (typeof CompressionStream !== "function") {
    return {
      rawJsonBytes,
      rawHashBytes,
      compressedHashBytes: null,
      compressionSupported: false,
      savingsPct: 0,
      urlSafeLimitBytes,
      exceedsRawBudget: rawHashBytes > urlSafeLimitBytes,
      exceedsCompressedBudget: rawHashBytes > urlSafeLimitBytes,
    };
  }

  try {
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    await writer.write(payloadBytes);
    await writer.close();
    const compressedBuffer = await new Response(cs.readable).arrayBuffer();
    const compressedB64 = base64UrlEncodeBytes(new Uint8Array(compressedBuffer));
    const compressedHash = `#cam=${normCamera.x},${normCamera.y},${normCamera.zoom}&gz=${compressedB64}`;
    const compressedHashBytes = encoder.encode(compressedHash).length;
    const savingsPct =
      rawHashBytes > 0
        ? Math.max(0, Math.round(((rawHashBytes - compressedHashBytes) / rawHashBytes) * 100))
        : 0;
    return {
      rawJsonBytes,
      rawHashBytes,
      compressedHashBytes,
      compressionSupported: true,
      savingsPct,
      urlSafeLimitBytes,
      exceedsRawBudget: rawHashBytes > urlSafeLimitBytes,
      exceedsCompressedBudget: compressedHashBytes > urlSafeLimitBytes,
    };
  } catch {
    return {
      rawJsonBytes,
      rawHashBytes,
      compressedHashBytes: null,
      compressionSupported: false,
      savingsPct: 0,
      urlSafeLimitBytes,
      exceedsRawBudget: rawHashBytes > urlSafeLimitBytes,
      exceedsCompressedBudget: rawHashBytes > urlSafeLimitBytes,
    };
  }
}

/**
 * Decode a `#trail=<base64url>` hash (compatible with hypermedia-islands-lab)
 * into a spatial canvas snapshot with linked cards.
 * @param {string} hashOrUrl
 * @returns {(import('./canvas-state.d.ts').CanvasSnapshot & { stepCount: number }) | null}
 */
export function decodeHypermediaTrail(hashOrUrl) {
  if (typeof hashOrUrl !== "string" || hashOrUrl.length === 0) return null;
  const idx = hashOrUrl.indexOf("trail=");
  if (idx === -1) return null;
  const payload = hashOrUrl.slice(idx + "trail=".length).split("&")[0].trim();
  if (!payload) return null;

  const decodedText = base64UrlDecodeUtf8(payload);
  if (!decodedText) return null;

  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(decodedText);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;

  const rawSteps = parsed
    .filter((item) => Boolean(item) && typeof item === "object")
    .slice(0, 20);
  if (rawSteps.length === 0) return null;

  /** @type {import('./canvas-state.d.ts').CanvasNode[]} */
  const nodes = [];
  /** @type {import('./canvas-state.d.ts').CanvasEdge[]} */
  const edges = [];

  for (let i = 0; i < rawSteps.length; i += 1) {
    const item = /** @type {Record<string, unknown>} */ (rawSteps[i]);
    const title = String(item.title ?? "").trim() || `Trail Step ${i + 1}`;
    const url = String(item.url ?? "").trim();
    const note = String(item.note ?? "").trim();
    const summaryParts = [];
    if (note) summaryParts.push(note);
    if (url) summaryParts.push(url);

    const col = i % 3;
    const row = Math.floor(i / 3);
    nodes.push({
      id: `trail-${i + 1}`,
      title: title.slice(0, 64),
      kind: i === 0 ? "hypermedia" : "branch",
      x: roundCoord(-380 + col * 305, 1),
      y: roundCoord(-160 + row * 190, 1),
      w: 265,
      h: 128,
      summary: (summaryParts.join(" · ") || "Imported hypermedia trail step.").slice(0, 220),
    });

    if (i > 0) {
      edges.push({
        from: `trail-${i}`,
        to: `trail-${i + 1}`,
        relation: "trail-next",
      });
    }
  }

  return {
    camera: normalizeCamera({
      x: nodes[0].x + 260,
      y: nodes[0].y + 90,
      zoom: 0.86,
    }),
    nodes,
    edges,
    stepCount: nodes.length,
  };
}
