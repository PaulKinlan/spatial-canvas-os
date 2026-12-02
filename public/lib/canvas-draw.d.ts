import type { CameraState, CanvasEdge, CanvasNode, WorldBounds } from "./canvas-state.d.ts";

export interface DrawSceneInput {
  camera: CameraState;
  nodes: ReadonlyArray<CanvasNode>;
  edges: ReadonlyArray<CanvasEdge>;
  viewport: { width: number; height: number; dpr: number };
  selectedId?: string | null;
  hoveredId?: string | null;
  darkMode?: boolean;
}

export interface DrawSceneMetrics {
  visibleCount: number;
  culledCount: number;
  totalCount: number;
  edgesDrawn: number;
  renderMs: number;
  bounds: WorldBounds;
}

export function drawSpatialScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  scene: DrawSceneInput,
): DrawSceneMetrics;
