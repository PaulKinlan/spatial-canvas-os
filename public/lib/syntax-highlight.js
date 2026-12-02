const JS_KEYWORDS = new Set([
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "else",
  "export",
  "extends",
  "false",
  "for",
  "from",
  "function",
  "if",
  "import",
  "in",
  "let",
  "new",
  "null",
  "of",
  "return",
  "switch",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "while",
]);

/**
 * @typedef {import('./syntax-highlight.d.ts').TokenType} TokenType
 * @typedef {import('./syntax-highlight.d.ts').HighlightToken} HighlightToken
 * @typedef {import('./syntax-highlight.d.ts').HighlightLanguage} HighlightLanguage
 */

/**
 * @param {HighlightToken[]} tokens
 * @param {TokenType} type
 * @param {string} value
 */
function pushToken(tokens, type, value) {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.value += value;
  } else {
    tokens.push({ type, value });
  }
}

/**
 * @param {string} src
 * @param {number} start
 * @param {string} quoteChar
 * @returns {number}
 */
function readQuoted(src, start, quoteChar) {
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\\") {
      i += Math.min(2, src.length - i);
      continue;
    }
    if (ch === quoteChar) {
      return i + 1;
    }
    if (quoteChar !== "`" && ch === "\n") {
      return i;
    }
    i += 1;
  }
  return src.length;
}

/**
 * @param {string} src
 * @param {number} start
 * @returns {{ end: number, tokens: HighlightToken[] } | null}
 */
function tryTokenizeHtmlTag(src, start) {
  if (src[start] !== "<") return null;
  let i = start + 1;
  const isClosing = src[i] === "/";
  if (isClosing) i += 1;

  if (i >= src.length || !/[A-Za-z]/.test(src[i])) return null;
  while (i < src.length && /[A-Za-z0-9-]/.test(src[i])) i += 1;

  if (start > 0 && /[A-Za-z0-9_$]/.test(src[start - 1])) return null;

  /** @type {HighlightToken[]} */
  const out = [];
  out.push({ type: "tag", value: src.slice(start, i) });

  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n" || ch === "\r") {
      return null;
    }
    if (ch === " " || ch === "\t") {
      const wsStart = i;
      while (i < src.length && (src[i] === " " || src[i] === "\t")) i += 1;
      out.push({ type: "plain", value: src.slice(wsStart, i) });
      continue;
    }
    if (ch === ">") {
      out.push({ type: "tag", value: ">" });
      return { end: i + 1, tokens: out };
    }
    if (ch === "/" && src[i + 1] === ">") {
      out.push({ type: "tag", value: "/>" });
      return { end: i + 2, tokens: out };
    }
    if (!isClosing && /[A-Za-z_:]/.test(ch)) {
      const attrStart = i;
      while (i < src.length && /[A-Za-z0-9_.:-]/.test(src[i])) i += 1;
      out.push({ type: "attr", value: src.slice(attrStart, i) });
      while (i < src.length && (src[i] === " " || src[i] === "\t")) {
        out.push({ type: "plain", value: src[i] });
        i += 1;
      }
      if (src[i] === "=") {
        out.push({ type: "plain", value: "=" });
        i += 1;
        while (i < src.length && (src[i] === " " || src[i] === "\t")) {
          out.push({ type: "plain", value: src[i] });
          i += 1;
        }
        const valCh = src[i];
        if (valCh === '"' || valCh === "'") {
          const endStr = readQuoted(src, i, valCh);
          out.push({ type: "str", value: src.slice(i, endStr) });
          i = endStr;
        } else {
          const valStart = i;
          while (i < src.length && /[A-Za-z0-9_.:/-]/.test(src[i])) i += 1;
          if (i === valStart) return null;
          out.push({ type: "str", value: src.slice(valStart, i) });
        }
      }
      continue;
    }
    return null;
  }
  return null;
}

/**
 * @param {string} src
 * @returns {HighlightToken[]}
 */
function tokenizeJsAndMarkup(src) {
  /** @type {HighlightToken[]} */
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    if (src.startsWith("<!--", i)) {
      const close = src.indexOf("-->", i + 4);
      const end = close === -1 ? src.length : close + 3;
      pushToken(tokens, "cm", src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      const end = nl === -1 ? src.length : nl;
      pushToken(tokens, "cm", src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === "/" && src[i + 1] === "*") {
      const close = src.indexOf("*/", i + 2);
      const end = close === -1 ? src.length : close + 2;
      pushToken(tokens, "cm", src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '"' || src[i] === "'" || src[i] === "`") {
      const end = readQuoted(src, i, src[i]);
      pushToken(tokens, "str", src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === "<") {
      const parsedTag = tryTokenizeHtmlTag(src, i);
      if (parsedTag) {
        for (const t of parsedTag.tokens) {
          pushToken(tokens, t.type, t.value);
        }
        i = parsedTag.end;
        continue;
      }
      pushToken(tokens, "plain", "<");
      i += 1;
      continue;
    }

    if (
      /[0-9]/.test(src[i]) &&
      (i === 0 || !/[A-Za-z0-9_$]/.test(src[i - 1]))
    ) {
      const slice = src.slice(i);
      const numMatch = slice.match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
      if (numMatch) {
        pushToken(tokens, "num", numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[A-Za-z_$]/.test(src[i])) {
      const slice = src.slice(i);
      const idMatch = slice.match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (idMatch) {
        const word = idMatch[0];
        const nextChar = src[i + word.length];
        if (JS_KEYWORDS.has(word)) {
          pushToken(tokens, "kw", word);
        } else if (nextChar === "(") {
          pushToken(tokens, "fn", word);
        } else {
          pushToken(tokens, "plain", word);
        }
        i += word.length;
        continue;
      }
    }

    pushToken(tokens, "plain", src[i]);
    i += 1;
  }

  return tokens;
}

/**
 * @param {string} src
 * @returns {HighlightToken[]}
 */
function tokenizeJson(src) {
  /** @type {HighlightToken[]} */
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    if (src[i] === '"') {
      const end = readQuoted(src, i, '"');
      const raw = src.slice(i, end);
      let j = end;
      while (j < src.length && (src[j] === " " || src[j] === "\t")) j += 1;
      if (src[j] === ":") {
        pushToken(tokens, "key", raw);
      } else {
        const inner = raw.slice(1, -1);
        if (inner === "ok" || inner === "worker" || inner === "exact-match") {
          pushToken(tokens, "ok", raw);
        } else if (inner === "failed" || inner === "error") {
          pushToken(tokens, "deny", raw);
        } else {
          pushToken(tokens, "str", raw);
        }
      }
      i = end;
      continue;
    }

    if (
      (src[i] === "-" && /[0-9]/.test(src[i + 1] || "")) ||
      /[0-9]/.test(src[i])
    ) {
      const numMatch = src
        .slice(i)
        .match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        pushToken(tokens, "num", numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[a-z]/.test(src[i]) && (i === 0 || !/[A-Za-z0-9_]/.test(src[i - 1]))) {
      const kwMatch = src.slice(i).match(/^(?:true|false|null)\b/);
      if (kwMatch) {
        pushToken(tokens, "kw", kwMatch[0]);
        i += kwMatch[0].length;
        continue;
      }
    }

    pushToken(tokens, "plain", src[i]);
    i += 1;
  }

  return tokens;
}

const WIRE_INLINE_PATTERN =
  /(#cam=-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,\d+(?:\.\d+)?|&g=|\b(?:WORKER_READY|POST_TRANSFER|MAIN_2D_INIT|LOAD_PRESET|ADD_NODE|DELETE_NODE|POINTER_PAN|NODE_MOVE|DEMO_PAN|HYDRATE_HASH|CLIPBOARD_COPY|HASH_ROUNDTRIP|HTTP_PROBE|HTTP_PROBE_ERR|WORKER_ERROR|TRANSFER_FALLBACK|GET|HEAD|200|404|500)\b)/g;

/**
 * @param {string} text
 * @returns {TokenType}
 */
function classifyWireMatch(text) {
  if (text.startsWith("#cam=")) return "num";
  if (text === "&g=") return "key";
  if (text === "WORKER_READY" || text === "HASH_ROUNDTRIP" || text === "200") return "ok";
  if (text === "HTTP_PROBE_ERR" || text === "WORKER_ERROR" || text === "404" || text === "500") return "deny";
  if (text === "GET" || text === "HEAD") return "kw";
  return "hdr";
}

/**
 * @param {HighlightToken[]} tokens
 * @param {string} line
 */
function tokenizeWireLine(tokens, line) {
  if (line.trimStart().startsWith("//")) {
    pushToken(tokens, "cm", line);
    return;
  }

  WIRE_INLINE_PATTERN.lastIndex = 0;
  let lastIdx = 0;
  let match;
  while ((match = WIRE_INLINE_PATTERN.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(tokens, "plain", line.slice(lastIdx, match.index));
    }
    pushToken(tokens, classifyWireMatch(match[0]), match[0]);
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < line.length) {
    pushToken(tokens, "plain", line.slice(lastIdx));
  }
}

/**
 * @param {string} src
 * @returns {HighlightToken[]}
 */
function tokenizeWire(src) {
  /** @type {HighlightToken[]} */
  const tokens = [];
  const lines = src.split("\n");
  for (let idx = 0; idx < lines.length; idx += 1) {
    if (idx > 0) pushToken(tokens, "plain", "\n");
    tokenizeWireLine(tokens, lines[idx]);
  }
  return tokens;
}

/**
 * @param {string} source
 * @returns {HighlightLanguage}
 */
export function detectLanguage(source) {
  const src = String(source ?? "");
  const trimmed = src.trim();
  if (!trimmed) return "plain";

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      if (
        trimmed.startsWith("{") &&
        /^\{\s*(?:"[^"]+"\s*:|\})/.test(trimmed)
      ) {
        return "json";
      }
    }
  }

  if (
    src.includes("#cam=") ||
    /\b(?:WORKER_READY|POST_TRANSFER|HTTP_PROBE|HASH_ROUNDTRIP)\b/.test(src)
  ) {
    return "wire";
  }

  if (
    /(?:^|\n)\s*(?:export\s|import\s|const\s|let\s|async\s|function\s|await\s|\/\/|<!--|<[A-Za-z][A-Za-z0-9-]*[\s>])/.test(
      src
    )
  ) {
    return "js";
  }

  return "plain";
}

/**
 * Tokenize source text losslessly for CSP-safe span-based highlighting.
 * @param {string} source
 * @param {"auto" | "js" | "json" | "wire" | "plain"} [language]
 * @returns {Array<{ type: string, value: string }>}
 */
export function tokenizeCode(source, language = "auto") {
  const src = String(source ?? "");
  if (!src) return [];
  const lang = language === "auto" ? detectLanguage(src) : language;
  if (lang === "json") return tokenizeJson(src);
  if (lang === "wire") return tokenizeWire(src);
  if (lang === "js") return tokenizeJsAndMarkup(src);
  return [{ type: "plain", value: src }];
}

/**
 * Build a DocumentFragment of highlighted nodes for a single block of code.
 * @param {Document} doc
 * @param {string} sourceText
 * @param {"auto" | "js" | "json" | "wire" | "plain"} [language]
 * @returns {DocumentFragment}
 */
export function createHighlightedFragment(doc, sourceText, language = "auto") {
  const tokens = tokenizeCode(sourceText, language);
  const fragment = doc.createDocumentFragment();
  for (const token of tokens) {
    if (token.type === "plain") {
      fragment.appendChild(doc.createTextNode(token.value));
    } else {
      const span = doc.createElement("span");
      span.className = `hl-${token.type}`;
      span.textContent = token.value;
      fragment.appendChild(span);
    }
  }
  return fragment;
}

/**
 * Highlight a <code> or <pre> element in place using DocumentFragment and text nodes only.
 * @param {HTMLElement | null} codeEl
 * @param {string | null} [sourceText]
 * @param {HighlightLanguage} [language]
 */
export function highlightElement(codeEl, sourceText, language = "auto") {
  if (!codeEl) return;
  const text =
    sourceText === undefined || sourceText === null
      ? codeEl.textContent ?? ""
      : String(sourceText);
  const effectiveLang = /** @type {HighlightLanguage} */ (
    language === "auto"
      ? codeEl.dataset?.lang || "auto"
      : language
  );
  const fragment = createHighlightedFragment(codeEl.ownerDocument, text, effectiveLang);
  codeEl.replaceChildren(fragment);
  if (codeEl.dataset) {
    codeEl.dataset.highlighted = "true";
  }
}
