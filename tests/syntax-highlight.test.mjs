import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  detectLanguage,
  tokenizeCode,
} from "../public/lib/syntax-highlight.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

describe("CSP-safe syntax highlighter", () => {
  it("tokenizes JS + HTML setup snippets losslessly with expected token classes", () => {
    const sample = [
      "<!-- 1. Page HTML Setup -->",
      '<canvas id="spatial-canvas" tabindex="0"></canvas>',
      "// Comparison must not misparse as an HTML tag",
      "const visible = x < maxX && zoom >= 0.25;",
      'const hash = encodeStateToHash({ camera, nodes, edges });',
    ].join("\n");

    assert.equal(detectLanguage(sample), "js");
    const tokens = tokenizeCode(sample, "js");
    assert.equal(tokens.map((t) => t.value).join(""), sample);

    const types = new Set(tokens.map((t) => t.type));
    assert.ok(types.has("cm"));
    assert.ok(types.has("tag"));
    assert.ok(types.has("attr"));
    assert.ok(types.has("str"));
    assert.ok(types.has("kw"));
    assert.ok(types.has("num"));
    assert.ok(types.has("fn"));

    const maxXToken = tokens.find((t) => t.value.includes("maxX"));
    assert.equal(maxXToken?.type, "plain");
  });

  it("tokenizes JSON graph telemetry losslessly", () => {
    const sample = JSON.stringify(
      {
        status: "ok",
        thread: "worker",
        visibleNodes: 7,
        culledNodes: 0,
        crossOriginIsolated: false,
      },
      null,
      2,
    );

    assert.equal(detectLanguage(sample), "json");
    const tokens = tokenizeCode(sample, "json");
    assert.equal(tokens.map((t) => t.value).join(""), sample);
    assert.ok(tokens.some((t) => t.type === "key" && t.value === '"status"'));
    assert.ok(tokens.some((t) => t.type === "ok" && t.value === '"ok"'));
    assert.ok(tokens.some((t) => t.type === "num" && t.value === "7"));
    assert.ok(tokens.some((t) => t.type === "kw" && t.value === "false"));
  });

  it("tokenizes #cam= hash and runtime wire logs losslessly", () => {
    const sample = [
      "// Deterministic URL fragment synced via history.replaceState()",
      "#cam=0,10,0.86&g=eyJub2RlcyI6W119",
      "12:00:00.123  WORKER_READY  OffscreenCanvas context=2d",
      "12:00:00.456  HASH_ROUNDTRIP  exact-match",
    ].join("\n");

    assert.equal(detectLanguage(sample), "wire");
    const tokens = tokenizeCode(sample, "wire");
    assert.equal(tokens.map((t) => t.value).join(""), sample);
    assert.ok(tokens.some((t) => t.type === "cm" && t.value.startsWith("//")));
    assert.ok(tokens.some((t) => t.type === "num" && t.value === "#cam=0,10,0.86"));
    assert.ok(tokens.some((t) => t.type === "key" && t.value === "&g="));
    assert.ok(tokens.some((t) => t.type === "ok" && t.value === "WORKER_READY"));
  });

  it("keeps public client files free of unsafe HTML injection sinks", () => {
    const files = [
      "public/lib/syntax-highlight.js",
      "public/lib/canvas-state.js",
      "public/lib/canvas-draw.js",
      "public/canvas-renderer.js",
      "public/app.js",
    ];
    const sinkRe = /\b(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|document\.write)\b|\beval\s*\(|\bnew\s+Function\b/;
    for (const rel of files) {
      const src = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(sinkRe.test(src), false, `Unsafe sink found in ${rel}`);
    }
  });
});
