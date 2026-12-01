import {
  GRAPH_PRESET_ORDER,
  SEED_GRAPHS,
  SEED_GRAPH_LIST,
  getSeedGraph,
} from "../public/lib/canvas-state.js";

export const DOCUMENT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*",
].join("; ") + ";";

function isNoCacheAssetPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/index.html" ||
    pathname === "/styles.css" ||
    pathname === "/app.js" ||
    pathname === "/canvas-renderer.js" ||
    pathname.startsWith("/lib/")
  );
}

function withSecurityHeaders(
  response: Response,
  pathname: string,
  isHtmlDocument: boolean,
  isHead: boolean,
): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.delete("Cross-Origin-Embedder-Policy");
  headers.delete("X-Frame-Options");

  if (isNoCacheAssetPath(pathname) || isHtmlDocument) {
    headers.set("Cache-Control", "no-cache");
  }

  if (isHtmlDocument) {
    headers.set("Content-Security-Policy", DOCUMENT_CSP);
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  }

  return new Response(isHead ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(payload: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=60",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    ...extraHeaders,
  });
  return new Response(JSON.stringify(payload, null, 2), { status, headers });
}

function handleApiRequest(request: Request, url: URL): Response {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse(
      { error: "Method not allowed", method: request.method },
      405,
      { Allow: "GET, HEAD" },
    );
  }

  if (url.pathname === "/api/seed-graphs") {
    const requestedId = url.searchParams.get("id");
    if (requestedId) {
      if (!(requestedId in SEED_GRAPHS)) {
        return jsonResponse(
          { error: "Unknown seed graph preset", id: requestedId, available: GRAPH_PRESET_ORDER },
          404,
        );
      }
      return jsonResponse({ preset: getSeedGraph(requestedId) });
    }

    return jsonResponse({
      defaultPreset: "hypermedia-threads",
      order: GRAPH_PRESET_ORDER,
      graphs: SEED_GRAPHS,
      presets: SEED_GRAPH_LIST,
    });
  }

  if (url.pathname === "/api/health") {
    return jsonResponse({
      status: "ok",
      service: "spatial-canvas-os",
      presets: SEED_GRAPH_LIST.length,
    });
  }

  return jsonResponse({ error: "Not found", path: url.pathname }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (url.pathname.startsWith("/api/")) {
        const apiResponse = handleApiRequest(request, url);
        if (request.method === "HEAD") {
          return new Response(null, { status: apiResponse.status, headers: apiResponse.headers });
        }
        return apiResponse;
      }

      const assetRequest =
        url.pathname === "/" || url.pathname === "/index.html"
          ? new Request(new URL("/index.html", url.origin).toString(), {
              method: request.method,
              headers: request.headers,
            })
          : request;

      const assetResponse = await env.ASSETS.fetch(assetRequest);
      const contentType = assetResponse.headers.get("Content-Type") ?? "";
      const isHtml =
        url.pathname === "/" ||
        url.pathname === "/index.html" ||
        contentType.includes("text/html");

      return withSecurityHeaders(
        assetResponse,
        url.pathname,
        isHtml,
        request.method === "HEAD",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(
        JSON.stringify({
          message: "worker fetch failed",
          path: url.pathname,
          error: message,
        }),
      );
      return jsonResponse({ error: "Internal server error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
