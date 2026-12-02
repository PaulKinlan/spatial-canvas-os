/**
 * Shared 2D Canvas scene renderer used identically by OffscreenCanvas Worker
 * and main-thread 2D Canvas fallback.
 */

import {
  computeViewportMetrics,
  isNodeVisibleInViewport,
  worldToScreen,
} from "./canvas-state.js";

const LIGHT_PALETTE = {
  bg: "#faf8f4",
  crosshair: "rgba(207, 200, 184, 0.55)",
  gridDot: "#cfc8b8",
  edgeStroke: "#a8a29e",
  edgeRelated: "#1d4ed8",
  pillBg: "#f6f3ec",
  pillBorder: "#cfc8b8",
  pillFg: "#57534e",
  pillRelatedBg: "#eff6ff",
  pillRelatedBorder: "#93c5fd",
  pillRelatedFg: "#1d4ed8",
  cardShadow: "rgba(22, 22, 20, 0.06)",
  cardShadowSelected: "rgba(29, 78, 216, 0.14)",
  cardBg: "#ffffff",
  cardBorder: "#cfc8b8",
  cardSelected: "#1d4ed8",
  cardHovered: "#0f766e",
  titleInk: "#161614",
  mutedInk: "#57534e",
  kinds: {
    hypermedia: { bg: "#eff6ff", fg: "#1d4ed8", border: "#93c5fd" },
    specification: { bg: "#f0fdfa", fg: "#0f766e", border: "#99f6e4" },
    runtime: { bg: "#fef3c7", fg: "#92400e", border: "#fcd34d" },
    protocol: { bg: "#f3f4f6", fg: "#161614", border: "#cfc8b8" },
    surface: { bg: "#ecfdf5", fg: "#166534", border: "#86efac" },
    branch: { bg: "#fef2f2", fg: "#991b1b", border: "#fca5a5" },
  },
  defaultKind: { bg: "#faf8f4", fg: "#57534e", border: "#cfc8b8" },
};

const DARK_PALETTE = {
  bg: "#1c1a17",
  crosshair: "rgba(120, 113, 102, 0.45)",
  gridDot: "#3d3831",
  edgeStroke: "#787166",
  edgeRelated: "#60a5fa",
  pillBg: "#26231f",
  pillBorder: "#443e36",
  pillFg: "#c7c1b6",
  pillRelatedBg: "#1e2a3d",
  pillRelatedBorder: "#3b82f6",
  pillRelatedFg: "#93c5fd",
  cardShadow: "rgba(0, 0, 0, 0.35)",
  cardShadowSelected: "rgba(96, 165, 250, 0.22)",
  cardBg: "#26231f",
  cardBorder: "#443e36",
  cardSelected: "#60a5fa",
  cardHovered: "#2dd4bf",
  titleInk: "#f4f1ea",
  mutedInk: "#b5afa4",
  kinds: {
    hypermedia: { bg: "#172554", fg: "#93c5fd", border: "#1d4ed8" },
    specification: { bg: "#134e4a", fg: "#5eead4", border: "#0f766e" },
    runtime: { bg: "#451a03", fg: "#fcd34d", border: "#b45309" },
    protocol: { bg: "#2e2a25", fg: "#e7e2d8", border: "#575046" },
    surface: { bg: "#14532d", fg: "#86efac", border: "#15803d" },
    branch: { bg: "#450a0a", fg: "#fca5a5", border: "#b91c1c" },
  },
  defaultKind: { bg: "#2e2a25", fg: "#c7c1b6", border: "#575046" },
};

/**
 * Draw a rounded rectangle path compatible across OffscreenCanvas and HTMLCanvasElement.
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Wrap text into lines fitting maxWidth using Canvas measureText().
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @param {number} maxLines
 * @returns {string[]}
 */
function wrapTextLines(ctx, text, maxWidth, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxWidth <= 20) return [];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Append remainder truncated cleanly if needed
        const rest = [current, ...words.slice(i + 1)].join(" ");
        let clipped = rest;
        while (clipped.length > 4 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped.length < rest.length ? `${clipped.trimEnd()}...` : clipped);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Render archival world dot-grid anchored to world coordinates.
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {import('./canvas-state.d.ts').CameraState} camera
 * @param {import('./canvas-state.d.ts').ViewportSize} viewport
 * @param {import('./canvas-state.d.ts').WorldBounds} bounds
 * @param {typeof LIGHT_PALETTE} palette
 */
function drawWorldGrid(ctx, camera, viewport, bounds, palette) {
  const step = camera.zoom < 0.45 ? 160 : 80;
  const startX = Math.floor(bounds.minX / step) * step;
  const endX = Math.ceil(bounds.maxX / step) * step;
  const startY = Math.floor(bounds.minY / step) * step;
  const endY = Math.ceil(bounds.maxY / step) * step;

  // Origin axes (subtle archival crosshairs)
  const origin = worldToScreen(0, 0, camera, viewport);
  ctx.save();
  ctx.strokeStyle = palette.crosshair;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  if (origin.x >= 0 && origin.x <= viewport.width) {
    ctx.beginPath();
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, viewport.height);
    ctx.stroke();
  }
  if (origin.y >= 0 && origin.y <= viewport.height) {
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(viewport.width, origin.y);
    ctx.stroke();
  }
  ctx.restore();

  // World-space grid dots
  ctx.fillStyle = palette.gridDot;
  const dotRadius = Math.max(1, Math.min(1.8, 1.35 * camera.zoom));
  for (let wx = startX; wx <= endX; wx += step) {
    const sx = (wx - camera.x) * camera.zoom + viewport.width / 2;
    for (let wy = startY; wy <= endY; wy += step) {
      const sy = (wy - camera.y) * camera.zoom + viewport.height / 2;
      ctx.fillRect(sx - dotRadius * 0.5, sy - dotRadius * 0.5, dotRadius, dotRadius);
    }
  }
}

/**
 * Draw directed research graph onto a 2D or Offscreen 2D context.
 * Performs viewport frustum culling and returns telemetry metrics.
 *
 * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} ctx
 * @param {{
 *   camera: import('./canvas-state.d.ts').CameraState,
 *   nodes: ReadonlyArray<import('./canvas-state.d.ts').CanvasNode>,
 *   edges: ReadonlyArray<import('./canvas-state.d.ts').CanvasEdge>,
 *   viewport: { width: number, height: number, dpr: number },
 *   selectedId?: string | null,
 *   hoveredId?: string | null,
 *   darkMode?: boolean
 * }} scene
 */
export function drawSpatialScene(ctx, scene) {
  const startMs = performance.now();
  const { camera, nodes, edges, viewport, selectedId, hoveredId, darkMode } = scene;
  const palette = darkMode ? DARK_PALETTE : LIGHT_PALETTE;
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  const dpr = Math.max(1, viewport.dpr || 1);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Clear with archival surface color
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const metrics = computeViewportMetrics(nodes, camera, { width, height });
  drawWorldGrid(ctx, camera, { width, height }, metrics.bounds, palette);

  /** @type {Map<string, import('./canvas-state.d.ts').CanvasNode>} */
  const nodeById = new Map();
  for (const node of nodes) {
    nodeById.set(node.id, node);
  }

  // Draw directed edges when either endpoint is within the viewport frustum (or spans across it)
  let edgesDrawn = 0;
  for (const edge of edges) {
    const fromNode = nodeById.get(edge.from);
    const toNode = nodeById.get(edge.to);
    if (!fromNode || !toNode) continue;

    const edgeMinX = Math.min(fromNode.x, toNode.x);
    const edgeMaxX = Math.max(fromNode.x + fromNode.w, toNode.x + toNode.w);
    const edgeMinY = Math.min(fromNode.y, toNode.y);
    const edgeMaxY = Math.max(fromNode.y + fromNode.h, toNode.y + toNode.h);
    const edgeVisible =
      edgeMaxX >= metrics.bounds.minX &&
      edgeMinX <= metrics.bounds.maxX &&
      edgeMaxY >= metrics.bounds.minY &&
      edgeMinY <= metrics.bounds.maxY;
    if (!edgeVisible) continue;

    edgesDrawn += 1;
    const fromCenterWorld = {
      x: fromNode.x + fromNode.w / 2,
      y: fromNode.y + fromNode.h / 2,
    };
    const toCenterWorld = {
      x: toNode.x + toNode.w / 2,
      y: toNode.y + toNode.h / 2,
    };
    const p1 = worldToScreen(fromCenterWorld.x, fromCenterWorld.y, camera, { width, height });
    const p2 = worldToScreen(toCenterWorld.x, toCenterWorld.y, camera, { width, height });

    const isRelated =
      selectedId != null && (edge.from === selectedId || edge.to === selectedId);

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const ctrlOffset = Math.max(24, Math.min(90, Math.hypot(dx, dy) * 0.22));
    const cx1 = p1.x;
    const cy1 = p1.y + (dy >= 0 ? ctrlOffset : -ctrlOffset);
    const cx2 = p2.x;
    const cy2 = p2.y + (dy >= 0 ? -ctrlOffset : ctrlOffset);

    ctx.save();
    ctx.strokeStyle = isRelated ? palette.edgeRelated : palette.edgeStroke;
    ctx.lineWidth = isRelated ? Math.max(1.5, 2.1 * camera.zoom) : Math.max(1, 1.4 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.bezierCurveTo(cx1, cy1, cx2, cy2, p2.x, p2.y);
    ctx.stroke();

    // Relation pill at midpoint when zoom is readable
    if (camera.zoom >= 0.5 && edge.relation) {
      const mx = 0.125 * p1.x + 0.375 * cx1 + 0.375 * cx2 + 0.125 * p2.x;
      const my = 0.125 * p1.y + 0.375 * cy1 + 0.375 * cy2 + 0.125 * p2.y;
      ctx.font = `500 ${Math.max(9, Math.round(10 * camera.zoom))}px "JetBrains Mono", ui-monospace, monospace`;
      const textWidth = ctx.measureText(edge.relation).width;
      const padX = 6;
      const pillW = textWidth + padX * 2;
      const pillH = Math.max(15, 17 * camera.zoom);
      ctx.fillStyle = isRelated ? palette.pillRelatedBg : palette.pillBg;
      ctx.strokeStyle = isRelated ? palette.pillRelatedBorder : palette.pillBorder;
      ctx.lineWidth = 1;
      traceRoundedRect(ctx, mx - pillW / 2, my - pillH / 2, pillW, pillH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isRelated ? palette.pillRelatedFg : palette.pillFg;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(edge.relation, mx, my + 0.5);
    }
    ctx.restore();
  }

  // Draw only frustum-visible nodes
  for (const node of nodes) {
    if (!isNodeVisibleInViewport(node, metrics.bounds)) {
      continue;
    }

    const topLeft = worldToScreen(node.x, node.y, camera, { width, height });
    const sw = node.w * camera.zoom;
    const sh = node.h * camera.zoom;
    const isSelected = node.id === selectedId;
    const isHovered = node.id === hoveredId;
    const kindStyle =
      palette.kinds[/** @type {keyof typeof palette.kinds} */ (node.kind)] ?? palette.defaultKind;

    ctx.save();
    // Subtle archival card drop shadow
    ctx.fillStyle = isSelected ? palette.cardShadowSelected : palette.cardShadow;
    traceRoundedRect(ctx, topLeft.x + 2, topLeft.y + 3, sw, sh, Math.max(4, 8 * camera.zoom));
    ctx.fill();

    // Card surface
    ctx.fillStyle = palette.cardBg;
    ctx.strokeStyle = isSelected ? palette.cardSelected : isHovered ? palette.cardHovered : palette.cardBorder;
    ctx.lineWidth = isSelected ? 2.2 : isHovered ? 1.8 : 1.1;
    traceRoundedRect(ctx, topLeft.x, topLeft.y, sw, sh, Math.max(4, 8 * camera.zoom));
    ctx.fill();
    ctx.stroke();

    // Top accent bar on selected card
    if (isSelected) {
      ctx.fillStyle = palette.cardSelected;
      traceRoundedRect(ctx, topLeft.x, topLeft.y, sw, Math.max(3, 4 * camera.zoom), 3);
      ctx.fill();
    }

    if (sw >= 88 && sh >= 46) {
      const pad = Math.max(8, 13 * camera.zoom);
      const innerW = Math.max(20, sw - pad * 2);

      // Kind pill badge
      const badgeFontSize = Math.max(8, Math.round(10 * camera.zoom));
      ctx.font = `600 ${badgeFontSize}px "JetBrains Mono", ui-monospace, monospace`;
      const badgeLabel = node.kind.toUpperCase();
      const badgeW = Math.min(innerW, ctx.measureText(badgeLabel).width + 10 * camera.zoom);
      const badgeH = Math.max(13, 17 * camera.zoom);

      ctx.fillStyle = kindStyle.bg;
      ctx.strokeStyle = kindStyle.border;
      ctx.lineWidth = 1;
      traceRoundedRect(ctx, topLeft.x + pad, topLeft.y + pad * 0.85, badgeW, badgeH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = kindStyle.fg;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeLabel, topLeft.x + pad + 5 * camera.zoom, topLeft.y + pad * 0.85 + badgeH / 2);

      // Coordinate label on top-right
      if (sw >= 150) {
        ctx.fillStyle = palette.mutedInk;
        ctx.textAlign = "right";
        ctx.fillText(
          `${Math.round(node.x)},${Math.round(node.y)}`,
          topLeft.x + sw - pad,
          topLeft.y + pad * 0.85 + badgeH / 2,
        );
      }

      // Title
      const titleFontSize = Math.max(10, Math.round(14 * camera.zoom));
      ctx.font = `600 ${titleFontSize}px "Inter", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = palette.titleInk;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const titleY = topLeft.y + pad * 0.85 + badgeH + 7 * camera.zoom;
      const titleLines = wrapTextLines(ctx, node.title, innerW, 1);
      if (titleLines[0]) {
        ctx.fillText(titleLines[0], topLeft.x + pad, titleY);
      }

      // Summary prose
      if (sh >= 78 && camera.zoom >= 0.45) {
        const bodyFontSize = Math.max(9, Math.round(11.5 * camera.zoom));
        ctx.font = `400 ${bodyFontSize}px "Inter", system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = palette.mutedInk;
        const bodyStartY = titleY + titleFontSize + 6 * camera.zoom;
        const lineHeight = Math.round(bodyFontSize * 1.38);
        const maxLines = Math.max(1, Math.min(3, Math.floor((topLeft.y + sh - pad - bodyStartY) / lineHeight)));
        const summaryLines = wrapTextLines(ctx, node.summary, innerW, maxLines);
        for (let i = 0; i < summaryLines.length; i += 1) {
          ctx.fillText(summaryLines[i], topLeft.x + pad, bodyStartY + i * lineHeight);
        }
      }
    }
    ctx.restore();
  }

  ctx.restore();

  const renderMs = Math.round((performance.now() - startMs) * 100) / 100;
  return {
    visibleCount: metrics.visibleCount,
    culledCount: metrics.culledCount,
    totalCount: metrics.totalCount,
    edgesDrawn,
    renderMs,
    bounds: metrics.bounds,
  };
}
