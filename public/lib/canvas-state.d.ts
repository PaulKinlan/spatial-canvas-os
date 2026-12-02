export const MIN_ZOOM: number;
export const MAX_ZOOM: number;

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface CanvasNode {
  id: string;
  title: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  summary: string;
}

export interface CanvasEdge {
  from: string;
  to: string;
  relation: string;
}

export interface CanvasSnapshot {
  camera: CameraState;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface SeedGraph {
  id: string;
  label: string;
  description: string;
  camera: CameraState;
  nodes: ReadonlyArray<CanvasNode>;
  edges: ReadonlyArray<CanvasEdge>;
}

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ViewportMetrics {
  visibleCount: number;
  culledCount: number;
  totalCount: number;
  visibleIds: string[];
  bounds: WorldBounds;
}

export const SEED_GRAPHS: Readonly<Record<string, SeedGraph>>;
export const GRAPH_PRESET_ORDER: ReadonlyArray<string>;
export const SEED_GRAPH_LIST: ReadonlyArray<SeedGraph>;

export function roundCoord(value: number, decimals?: number): number;
export function clampZoom(zoom: number): number;
export function getSeedGraph(presetId: string): SeedGraph;
export function worldToScreen(
  wx: number,
  wy: number,
  camera: CameraState,
  viewport?: ViewportSize,
): { x: number; y: number };
export function screenToWorld(
  sx: number,
  sy: number,
  camera: CameraState,
  viewport?: ViewportSize,
): { x: number; y: number };
export function zoomCameraAtScreenPoint(
  camera: CameraState,
  screenX: number,
  screenY: number,
  nextZoom: number,
  viewport: ViewportSize,
): CameraState;
export function hitTestNode(
  nodes: ReadonlyArray<CanvasNode>,
  wx: number,
  wy: number,
): CanvasNode | null;
export function getViewportWorldBounds(
  camera: CameraState,
  viewport: ViewportSize,
): WorldBounds;
export function isNodeVisibleInViewport(
  node: CanvasNode,
  bounds: WorldBounds,
): boolean;
export function computeViewportMetrics(
  nodes: ReadonlyArray<CanvasNode>,
  camera: CameraState,
  viewport: ViewportSize,
): ViewportMetrics;
export function computeVisibleViewportCount(
  nodes: ReadonlyArray<CanvasNode>,
  camera: CameraState,
  viewport: ViewportSize,
): number;
export function base64UrlEncodeUtf8(text: string): string;
export function base64UrlDecodeUtf8(encoded: string): string | null;
export function normalizeCamera(
  camera: Partial<CameraState> | null | undefined,
): CameraState;
export function encodeStateToHash(state: CanvasSnapshot): string;
export function decodeCameraFromHash(hash: string): CameraState | null;
export function decodeStateFromHash(hash: string): CanvasSnapshot | null;
export function createBranchNode(input: {
  nodes: ReadonlyArray<CanvasNode>;
  edges: ReadonlyArray<CanvasEdge>;
  camera: CameraState;
  parentNodeId?: string | null;
  title?: string;
  kind?: string;
  summary?: string;
  relation?: string;
}): {
  node: CanvasNode;
  edge: CanvasEdge | null;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
};
export interface HashBudgetMetrics {
  rawJsonBytes: number;
  rawHashBytes: number;
  compressedHashBytes: number | null;
  compressionSupported: boolean;
  savingsPct: number;
  urlSafeLimitBytes: number;
  exceedsRawBudget: boolean;
  exceedsCompressedBudget: boolean;
}

export function createStressGraph(nodeCount?: number): SeedGraph;
export function measureHashBudget(state: CanvasSnapshot): Promise<HashBudgetMetrics>;
export function decodeHypermediaTrail(
  hashOrUrl: string,
): (CanvasSnapshot & { stepCount: number }) | null;
