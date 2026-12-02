import assert from "node:assert/strict";
import test from "node:test";

import {
  GRAPH_PRESET_ORDER,
  SEED_GRAPHS,
  base64UrlEncodeUtf8,
  computeViewportMetrics,
  computeVisibleViewportCount,
  createBranchNode,
  createStressGraph,
  decodeCameraFromHash,
  decodeHypermediaTrail,
  decodeStateFromHash,
  encodeStateToHash,
  getSeedGraph,
  hitTestNode,
  measureHashBudget,
  screenToWorld,
  worldToScreen,
  zoomCameraAtScreenPoint,
} from "../public/lib/canvas-state.js";
import { drawSpatialScene } from "../public/lib/canvas-draw.js";

test("SEED_GRAPHS defines all three hypermedia presets with valid nodes and edges", () => {
  assert.deepEqual(GRAPH_PRESET_ORDER, [
    "hypermedia-threads",
    "protocol-stack",
    "research-branching",
  ]);

  for (const presetId of GRAPH_PRESET_ORDER) {
    const graph = getSeedGraph(presetId);
    assert.equal(graph.id, presetId);
    assert.ok(graph.nodes.length >= 6, `${presetId} should contain >= 6 nodes`);
    assert.ok(graph.edges.length >= 5, `${presetId} should contain >= 5 edges`);
    const ids = new Set(graph.nodes.map((n) => n.id));
    for (const node of graph.nodes) {
      assert.equal(typeof node.id, "string");
      assert.equal(typeof node.title, "string");
      assert.equal(typeof node.kind, "string");
      assert.equal(typeof node.summary, "string");
      assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
      assert.ok(node.w > 0 && node.h > 0);
    }
    for (const edge of graph.edges) {
      assert.ok(ids.has(edge.from), `edge.from ${edge.from} exists`);
      assert.ok(ids.has(edge.to), `edge.to ${edge.to} exists`);
      assert.equal(typeof edge.relation, "string");
    }
  }
});

test("encodeStateToHash and decodeStateFromHash round-trip deterministically across all presets", () => {
  for (const presetId of Object.keys(SEED_GRAPHS)) {
    const graph = getSeedGraph(presetId);
    const snapshot = {
      camera: graph.camera,
      nodes: graph.nodes,
      edges: graph.edges,
    };

    const hashA = encodeStateToHash(snapshot);
    const hashB = encodeStateToHash(snapshot);
    assert.equal(hashA, hashB, "encoding must be deterministic");
    assert.match(hashA, /^#cam=-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,\d+(?:\.\d+)?&g=[A-Za-z0-9\-_]+$/);

    const decoded = decodeStateFromHash(hashA);
    assert.ok(decoded, "decoded snapshot must be non-null");
    assert.deepEqual(decoded, snapshot);
  }
});

test("encodeStateToHash and decodeStateFromHash preserve UTF-8 text and branch edits", () => {
  const base = getSeedGraph("hypermedia-threads");
  const branched = createBranchNode({
    nodes: base.nodes,
    edges: base.edges,
    camera: { x: 142.5, y: -38.4, zoom: 1.25 },
    parentNodeId: "ht-root",
    title: "Branch — UTF-8 & Hypermedia α/β",
    summary: "Verifies non-ASCII text (— α β λ) survives Base64URL serialization.",
  });

  branched.nodes[0].x += 75;
  branched.nodes[0].y -= 24.5;

  const state = {
    camera: { x: 142.5, y: -38.4, zoom: 1.25 },
    nodes: branched.nodes,
    edges: branched.edges,
  };

  const hash = encodeStateToHash(state);
  const decoded = decodeStateFromHash(hash);
  assert.ok(decoded);
  assert.deepEqual(decoded, state);
  assert.equal(decoded.nodes.length, base.nodes.length + 1);
  assert.equal(decoded.edges.length, base.edges.length + 1);
});

test("decodeStateFromHash rejects empty or malformed hashes cleanly", () => {
  assert.equal(decodeStateFromHash(""), null);
  assert.equal(decodeStateFromHash("#"), null);
  assert.equal(decodeStateFromHash("#cam=10,20,1"), null);
  assert.equal(decodeStateFromHash("#cam=nan,20,1&g=e30"), null);
  assert.equal(decodeStateFromHash("#cam=0,0,0&g=e30"), null);
  assert.equal(decodeStateFromHash("#cam=0,0,1&g=!!!invalid!!!"), null);
  assert.equal(
    decodeStateFromHash(`#cam=0,0,1&g=${Buffer.from('{"nodes":"bad","edges":[]}').toString("base64url")}`),
    null,
  );
  assert.deepEqual(decodeCameraFromHash("#cam=-42.5,18,1.5"), { x: -42.5, y: 18, zoom: 1.5 });
});

test("worldToScreen and screenToWorld are exact mathematical inverses", () => {
  const viewport = { width: 960, height: 600 };
  const cameras = [
    { x: 0, y: 0, zoom: 1 },
    { x: -185.5, y: 92.25, zoom: 0.65 },
    { x: 420, y: -310, zoom: 2.35 },
  ];
  const worldPoints = [
    { x: 0, y: 0 },
    { x: -440, y: 165 },
    { x: 312.75, y: -219.5 },
  ];

  for (const camera of cameras) {
    const centerScreen = worldToScreen(camera.x, camera.y, camera, viewport);
    assert.ok(Math.abs(centerScreen.x - viewport.width / 2) < 1e-9);
    assert.ok(Math.abs(centerScreen.y - viewport.height / 2) < 1e-9);

    for (const pt of worldPoints) {
      const screenPt = worldToScreen(pt.x, pt.y, camera, viewport);
      const roundTripped = screenToWorld(screenPt.x, screenPt.y, camera, viewport);
      assert.ok(Math.abs(roundTripped.x - pt.x) < 1e-9, `x mismatch for zoom=${camera.zoom}`);
      assert.ok(Math.abs(roundTripped.y - pt.y) < 1e-9, `y mismatch for zoom=${camera.zoom}`);
    }
  }
});

test("zoomCameraAtScreenPoint anchors the world coordinate beneath the cursor", () => {
  const viewport = { width: 800, height: 500 };
  const initialCam = { x: 40, y: -20, zoom: 1 };
  const cursorScreen = { x: 620, y: 140 };

  const beforeWorld = screenToWorld(cursorScreen.x, cursorScreen.y, initialCam, viewport);
  const zoomedCam = zoomCameraAtScreenPoint(
    initialCam,
    cursorScreen.x,
    cursorScreen.y,
    1.8,
    viewport,
  );
  const afterWorld = screenToWorld(cursorScreen.x, cursorScreen.y, zoomedCam, viewport);

  assert.equal(zoomedCam.zoom, 1.8);
  assert.ok(Math.abs(afterWorld.x - beforeWorld.x) < 0.15);
  assert.ok(Math.abs(afterWorld.y - beforeWorld.y) < 0.15);
});

test("hitTestNode respects boundaries and top-most z-order", () => {
  const nodes = [
    { id: "bottom", title: "Bottom", kind: "surface", x: 0, y: 0, w: 200, h: 100, summary: "a" },
    { id: "top", title: "Top", kind: "runtime", x: 100, y: 40, w: 200, h: 100, summary: "b" },
  ];

  assert.equal(hitTestNode(nodes, -1, 50), null);
  assert.equal(hitTestNode(nodes, 305, 80), null);
  assert.equal(hitTestNode(nodes, 20, 20)?.id, "bottom");
  assert.equal(hitTestNode(nodes, 150, 60)?.id, "top", "overlapping region selects top-most node");
  assert.equal(hitTestNode(nodes, 250, 120)?.id, "top");
});

test("computeVisibleViewportCount accurately culls offscreen nodes", () => {
  const viewport = { width: 800, height: 500 };
  const camera = { x: 0, y: 0, zoom: 1 }; // World bounds: x [-400, 400], y [-250, 250]

  const nodes = [
    { id: "center", title: "Center", kind: "surface", x: -50, y: -50, w: 100, h: 100, summary: "" },
    { id: "edge", title: "Edge", kind: "surface", x: 350, y: -50, w: 120, h: 80, summary: "" },
    { id: "far-right", title: "Far Right", kind: "surface", x: 420, y: 0, w: 200, h: 100, summary: "" },
    { id: "far-top", title: "Far Top", kind: "surface", x: 0, y: -420, w: 200, h: 100, summary: "" },
  ];

  assert.equal(computeVisibleViewportCount(nodes, camera, viewport), 2);

  const metrics = computeViewportMetrics(nodes, camera, viewport);
  assert.equal(metrics.visibleCount, 2);
  assert.equal(metrics.culledCount, 2);
  assert.equal(metrics.totalCount, 4);
  assert.deepEqual(metrics.visibleIds, ["center", "edge"]);

  // Panning right brings far-right into frustum and culls center when zoomed in
  const zoomedPanCam = { x: 520, y: 40, zoom: 2 }; // World bounds: x [320, 720], y [-85, 165]
  assert.equal(computeVisibleViewportCount(nodes, zoomedPanCam, viewport), 2);
  const zoomedMetrics = computeViewportMetrics(nodes, zoomedPanCam, viewport);
  assert.deepEqual(zoomedMetrics.visibleIds, ["edge", "far-right"]);
});

test("createBranchNode never collides on branch-N IDs after add -> delete -> add", () => {
  const base = getSeedGraph("hypermedia-threads");
  const camera = { x: 0, y: 0, zoom: 1 };

  // Add first branch -> branch-8 (since preset has 7 nodes)
  const first = createBranchNode({
    nodes: base.nodes,
    edges: base.edges,
    camera,
    parentNodeId: "ht-root",
  });
  assert.equal(first.node.id, "branch-8");

  // Delete an earlier non-branch node so total length drops back to 7
  const afterDeleteNodes = first.nodes.filter((n) => n.id !== "ht-frustum");
  const afterDeleteEdges = first.edges.filter(
    (e) => e.from !== "ht-frustum" && e.to !== "ht-frustum",
  );
  assert.equal(afterDeleteNodes.length, 7);

  // Adding another branch must NOT reuse branch-8
  const second = createBranchNode({
    nodes: afterDeleteNodes,
    edges: afterDeleteEdges,
    camera,
    parentNodeId: "ht-root",
  });
  assert.notEqual(second.node.id, first.node.id);
  assert.equal(second.node.id, "branch-9");

  const uniqueIds = new Set(second.nodes.map((n) => n.id));
  assert.equal(uniqueIds.size, second.nodes.length, "all node IDs must remain unique");
});

test("createStressGraph generates 300 unique clustered nodes with high frustum culling", () => {
  const stress = createStressGraph(300);
  assert.equal(stress.nodes.length, 300);
  assert.ok(stress.edges.length >= 280);

  const ids = new Set(stress.nodes.map((n) => n.id));
  assert.equal(ids.size, 300, "all 300 stress nodes must have unique IDs");
  for (const edge of stress.edges) {
    assert.ok(ids.has(edge.from), `missing edge.from ${edge.from}`);
    assert.ok(ids.has(edge.to), `missing edge.to ${edge.to}`);
  }

  const metrics = computeViewportMetrics(stress.nodes, stress.camera, { width: 800, height: 510 });
  assert.equal(metrics.totalCount, 300);
  assert.ok(metrics.visibleCount >= 1 && metrics.visibleCount <= 35, "only local cluster visible");
  assert.ok(metrics.culledCount >= 265, `expected >= 265 culled nodes, got ${metrics.culledCount}`);
});

test("measureHashBudget measures CompressionStream deflate-raw byte savings", async () => {
  const stress = createStressGraph(300);
  const budget = await measureHashBudget({
    camera: stress.camera,
    nodes: stress.nodes,
    edges: stress.edges,
  });
  assert.ok(budget.rawJsonBytes > 10000);
  assert.ok(budget.rawHashBytes > budget.rawJsonBytes);
  assert.equal(budget.urlSafeLimitBytes, 32000);
  if (budget.compressionSupported) {
    assert.ok(budget.compressedHashBytes !== null);
    assert.ok(
      budget.compressedHashBytes < budget.rawHashBytes,
      "deflate-raw should shrink 300-node repetitive JSON",
    );
    assert.ok(budget.savingsPct > 40);
  }
});

test("decodeHypermediaTrail imports hypermedia-islands-lab #trail= payloads into connected cards", () => {
  const steps = [
    { title: "Step One", url: "https://aifoc.us/hypermedia/", note: "Initial claim" },
    { title: "Step Two", url: "https://aifoc.us/embedding/", note: "Island boundary" },
    { title: "Step Three", url: "https://aifoc.us/super-apps/", note: "Composable origins" },
  ];
  const hash = `#trail=${base64UrlEncodeUtf8(JSON.stringify(steps))}`;
  const decoded = decodeHypermediaTrail(hash);
  assert.ok(decoded);
  assert.equal(decoded.stepCount, 3);
  assert.equal(decoded.nodes.length, 3);
  assert.equal(decoded.edges.length, 2);
  assert.equal(decoded.nodes[0].id, "trail-1");
  assert.equal(decoded.nodes[0].title, "Step One");
  assert.ok(decoded.nodes[0].summary.includes("https://aifoc.us/hypermedia/"));
  assert.deepEqual(decoded.edges[0], { from: "trail-1", to: "trail-2", relation: "trail-next" });

  assert.equal(decodeHypermediaTrail(""), null);
  assert.equal(decodeHypermediaTrail("#cam=0,0,1"), null);
  assert.equal(decodeHypermediaTrail("#trail=!!!bad!!!"), null);
});

test("drawSpatialScene culls offscreen nodes cleanly on a mock 2D context in light and dark modes", () => {
  const calls = [];
  const mockCtx = /** @type {any} */ ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "top",
    save() {},
    restore() {},
    setTransform() {},
    setLineDash() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    fillText(text) {
      calls.push(text);
    },
    measureText(text) {
      return { width: String(text).length * 7 };
    },
  });

  const stress = createStressGraph(300);
  const lightMetrics = drawSpatialScene(mockCtx, {
    camera: stress.camera,
    nodes: stress.nodes,
    edges: stress.edges,
    viewport: { width: 800, height: 510, dpr: 1 },
    selectedId: stress.nodes[0].id,
    darkMode: false,
  });
  const darkMetrics = drawSpatialScene(mockCtx, {
    camera: stress.camera,
    nodes: stress.nodes,
    edges: stress.edges,
    viewport: { width: 800, height: 510, dpr: 1 },
    selectedId: stress.nodes[0].id,
    darkMode: true,
  });

  assert.equal(lightMetrics.totalCount, 300);
  assert.equal(darkMetrics.visibleCount, lightMetrics.visibleCount);
  assert.ok(lightMetrics.culledCount >= 265);
  assert.ok(calls.length > 0);
});
