"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
const RUNTIME_JS = ["settings.js", "gesture-engine.js", "background.js", "content.js", "popup.js"];
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("POLICY-1: manifest is MV3, storage-only, HTTP/HTTPS-only, with all referenced files present", () => {
  assert.equal(MANIFEST.manifest_version, 3);
  assert.deepEqual(MANIFEST.permissions, ["storage"]);
  assert.equal(MANIFEST.host_permissions, undefined);
  assert.equal(MANIFEST.content_scripts.length, 1);
  assert.deepEqual(MANIFEST.content_scripts[0].matches, ["http://*/*", "https://*/*"]);
  assert.equal(MANIFEST.content_scripts[0].run_at, "document_start");
  assert.equal(MANIFEST.content_scripts[0].all_frames, true);

  const refs = [
    MANIFEST.background.service_worker,
    MANIFEST.action.default_popup,
    ...Object.values(MANIFEST.icons),
    ...Object.values(MANIFEST.action.default_icon),
    ...MANIFEST.content_scripts.flatMap((c) => c.js),
  ];
  for (const rel of refs) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `missing referenced file: ${rel}`);
  }
});

test("POLICY-2: every manifest icon is a valid PNG matching its declared pixel dimensions", () => {
  for (const [size, rel] of Object.entries(MANIFEST.icons)) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    assert.equal(buf.subarray(0, 8).equals(PNG_SIG), true, `invalid PNG header: ${rel}`);
    const expected = Number(size);
    assert.equal(buf.readUInt32BE(16), expected, `width mismatch for ${rel}`);
    assert.equal(buf.readUInt32BE(20), expected, `height mismatch for ${rel}`);
  }
});

test("POLICY-3: runtime scripts contain no network APIs or dynamic code execution", () => {
  for (const file of RUNTIME_JS) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.doesNotMatch(src, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|eval)\b/, `forbidden API in ${file}`);
    assert.doesNotMatch(src, /\bnew\s+Function\b/, `forbidden Function constructor in ${file}`);
  }
});

test("POLICY-4: popup.html defaults to English, is CSP-clean (no inline scripts/handlers), and references valid assets", () => {
  const html = fs.readFileSync(path.join(ROOT, "popup.html"), "utf8");
  assert.match(html, /<html\s+lang="en">/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);

  for (const [, asset] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.equal(fs.existsSync(path.join(ROOT, asset)), true, `missing popup asset: ${asset}`);
  }
});
