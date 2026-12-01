import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

function createMockEnv() {
  return {
    ASSETS: {
      async fetch(request) {
        const url = new URL(request.url);
        const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\//, "");
        const fullPath = path.join(root, "public", rel);
        if (!fs.existsSync(fullPath)) {
          return new Response("Not Found", { status: 404 });
        }
        const body = fs.readFileSync(fullPath);
        const contentType = rel.endsWith(".html")
          ? "text/html; charset=utf-8"
          : rel.endsWith(".css")
            ? "text/css; charset=utf-8"
            : "application/javascript; charset=utf-8";
        return new Response(body, {
          status: 200,
          headers: { "Content-Type": contentType },
        });
      },
    },
  };
}

describe("Worker CSP, caching, API routes, and HTML hygiene", () => {
  it("sets frame-ancestors CSP, omits X-Frame-Options/COEP, and sets no-cache on HTML and static assets", async () => {
    const env = createMockEnv();
    const htmlRes = await worker.fetch(new Request("https://spatial-canvas-os.example/"), env);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get("Cache-Control"), "no-cache");
    assert.equal(htmlRes.headers.get("X-Frame-Options"), null);
    assert.equal(htmlRes.headers.get("Cross-Origin-Embedder-Policy"), null);
    const csp = htmlRes.headers.get("Content-Security-Policy") || "";
    assert.ok(csp.includes("frame-ancestors 'self' https://aifoc.us https://*.aifoc.us http://localhost:* http://127.0.0.1:*"));

    for (const assetPath of [
      "/index.html",
      "/styles.css",
      "/app.js",
      "/canvas-renderer.js",
      "/lib/canvas-state.js",
      "/lib/canvas-draw.js",
      "/lib/syntax-highlight.js",
    ]) {
      const res = await worker.fetch(new Request(`https://spatial-canvas-os.example${assetPath}`), env);
      assert.equal(res.status, 200, `Expected 200 for ${assetPath}`);
      assert.equal(res.headers.get("Cache-Control"), "no-cache", `Expected no-cache for ${assetPath}`);
      assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
    }
  });

  it("serves seed graphs and health API cleanly", async () => {
    const env = createMockEnv();
    const seedRes = await worker.fetch(new Request("https://spatial-canvas-os.example/api/seed-graphs"), env);
    assert.equal(seedRes.status, 200);
    const data = await seedRes.json();
    assert.equal(data.defaultPreset, "hypermedia-threads");
    assert.equal(data.presets.length, 3);

    const healthRes = await worker.fetch(new Request("https://spatial-canvas-os.example/api/health"), env);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, "ok");
  });

  it("keeps public/index.html free of inline scripts, inline style attributes, and on*= handlers", () => {
    const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, "No inline <script> allowed");
    assert.equal(/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), false, "No inline event handlers allowed");
    assert.equal(/<[a-z][^>]*\ssrcdoc\s*=/i.test(html), false, "No srcdoc allowed");
    assert.equal(/<[a-z][^>]*\sstyle\s*=/i.test(html), false, "No inline style attributes in index.html");
  });
});
