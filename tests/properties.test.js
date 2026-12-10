"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const engineApi = require("../gesture-engine.js");
const settingsApi = require("../settings.js");

const SETTINGS_SOURCE = fs.readFileSync(path.join(ROOT, "settings.js"), "utf8");
const ENGINE_SOURCE = fs.readFileSync(path.join(ROOT, "gesture-engine.js"), "utf8");
const CONTENT_SOURCE = fs.readFileSync(path.join(ROOT, "content.js"), "utf8");

// Deterministic PRNG (mulberry32) so property test failures are 100% reproducible.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rng, min, max) => Math.floor(rng() * (max - min + 1)) + min;
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// --- GestureEngine Properties ---

test("PROP-1: CANCELLED is an absorbing state and never emits an action", () => {
  const rng = makeRng(0x101);
  for (let trial = 0; trial < 500; trial += 1) {
    const eng = new engineApi.GestureEngine();
    const threshold = randInt(rng, 1, 120);
    const sx = randInt(rng, -500, 500), sy = randInt(rng, -500, 500);
    eng.start(sx, sy, threshold);

    let sawCancel = false;
    const steps = randInt(rng, 2, 25);
    for (let i = 0; i < steps; i += 1) {
      const r = eng.move(randInt(rng, -600, 600), randInt(rng, -600, 600));
      if (sawCancel) {
        assert.equal(r.state, engineApi.STATES.CANCELLED);
        assert.equal(r.suppressContextMenu, true);
      }
      if (r.state === engineApi.STATES.CANCELLED) sawCancel = true;
    }

    const fin = eng.finish();
    if (sawCancel) {
      assert.equal(fin.pattern, "");
      assert.equal(fin.suppressContextMenu, true);
    }
  }
});

test("PROP-2: strokes strictly within threshold never lock, act, or suppress", () => {
  const rng = makeRng(0x202);
  for (let trial = 0; trial < 500; trial += 1) {
    const eng = new engineApi.GestureEngine();
    const threshold = randInt(rng, 2, 120);
    const sx = randInt(rng, -300, 300), sy = randInt(rng, -300, 300);
    eng.start(sx, sy, threshold);

    const steps = randInt(rng, 1, 20);
    for (let i = 0; i < steps; i += 1) {
      const x = sx + randInt(rng, -(threshold - 1), threshold - 1);
      const y = sy + randInt(rng, -(threshold - 1), threshold - 1);
      const r = eng.move(x, y);
      assert.equal(r.state, engineApi.STATES.PENDING);
      assert.equal(r.pattern, "");
      assert.equal(r.suppressContextMenu, false);
    }

    const fin = eng.finish();
    assert.deepEqual(fin, { pattern: "", suppressContextMenu: false });
  }
});

test("PROP-3: exact turn/cancellation boundary ceil(threshold * 2/3) holds for all thresholds 1..120 (incl. <= 9)", () => {
  for (let threshold = 1; threshold <= 120; threshold += 1) {
    const turn = engineApi.cancellationThreshold(threshold);
    for (const [dir, p1, p2] of [[-1, "U", "UD"], [1, "D", "DU"]]) {
      const eng = new engineApi.GestureEngine();
      eng.start(0, 0, threshold);
      const first = eng.move(0, dir * threshold);
      assert.equal(first.state, engineApi.STATES.ACTIVE);
      assert.equal(first.pattern, p1);

      if (turn > 1) {
        const justBefore = eng.move(0, dir * threshold - dir * (turn - 1));
        assert.equal(justBefore.pattern, p1, `threshold=${threshold} should stay ${p1} at turn-1`);
      }

      const secondY = dir * threshold - dir * turn;
      const atSecond = eng.move(0, secondY);
      assert.equal(atSecond.state, engineApi.STATES.ACTIVE);
      assert.equal(atSecond.pattern, p2, `threshold=${threshold} must turn to ${p2} at ${turn}`);

      const atCancel = eng.move(0, secondY + dir * turn);
      assert.equal(atCancel.state, engineApi.STATES.CANCELLED, `threshold=${threshold} must cancel on 3rd turn at ${turn}`);
      assert.equal(eng.finish().pattern, "");
    }
  }
});

test("PROP-4: finish/abort reset leaves engine indistinguishable from a fresh instance", () => {
  const rng = makeRng(0x404);
  for (let trial = 0; trial < 300; trial += 1) {
    const reused = new engineApi.GestureEngine();
    reused.start(randInt(rng, -100, 100), randInt(rng, -100, 100), randInt(rng, 5, 100));
    for (let i = 0; i < randInt(rng, 1, 10); i += 1) {
      reused.move(randInt(rng, -300, 300), randInt(rng, -300, 300));
    }
    if (rng() < 0.5) reused.finish(); else reused.abort();

    const fresh = new engineApi.GestureEngine();
    const threshold = randInt(rng, 10, 100);
    const sx = randInt(rng, -200, 200), sy = randInt(rng, -200, 200);
    assert.deepEqual(reused.start(sx, sy, threshold), fresh.start(sx, sy, threshold));
    for (let i = 0; i < randInt(rng, 1, 12); i += 1) {
      const x = randInt(rng, -400, 400), y = randInt(rng, -400, 400);
      assert.deepEqual(reused.move(x, y), fresh.move(x, y));
    }
    assert.deepEqual(reused.finish(), fresh.finish());
  }
});

// --- Settings Properties ---

test("PROP-5: normalizeSettings is idempotent and enforces all domain invariants", () => {
  const rng = makeRng(0x505);
  const pool = [
    null, undefined, true, false, 0, -5, 10, 15, 30, 33, 100, 105, NaN, Infinity,
    "page", "nearest", "smooth", "", " Example.COM ", "bad/host", "a?b", "sub.example.com",
    "a".repeat(254), [], {},
  ];

  const actionPool = [
    "none", "scroll-top", "scroll-bottom", "history-back", "history-forward",
    "reload", "tab-close", "tab-new", "tab-prev", "tab-next", "tab-duplicate",
    "invalid-action", "", null, 123, undefined,
  ];

  for (let trial = 0; trial < 500; trial += 1) {
    const rawGestures = rng() < 0.8
      ? Object.fromEntries(settingsApi.GESTURE_SLOTS.map((s) => [s.pattern, pick(rng, actionPool)]))
      : pick(rng, pool);
    const raw = {
      threshold: pick(rng, pool),
      enabled: pick(rng, pool),
      excludedHostnames: rng() < 0.8
        ? Array.from({ length: randInt(rng, 0, 8) }, () => pick(rng, pool))
        : pick(rng, pool),
      scrollMode: pick(rng, pool),
      showTrail: pick(rng, pool),
      showBadge: pick(rng, pool),
      ctrlWheelZoom: pick(rng, pool),
      gestures: rawGestures,
      language: pick(rng, ["en", "ko", "ja", "", null, 1, undefined]),
    };

    const once = settingsApi.normalizeSettings(raw);
    const twice = settingsApi.normalizeSettings(once);
    assert.deepEqual(twice, once);
    assert.equal(settingsApi.isValidThreshold(once.threshold), true);
    assert.equal(typeof once.enabled, "boolean");
    assert.equal(settingsApi.isValidScrollMode(once.scrollMode), true);
    assert.equal(typeof once.showTrail, "boolean");
    assert.equal(typeof once.showBadge, "boolean");
    assert.equal(typeof once.ctrlWheelZoom, "boolean");
    assert.equal(settingsApi.isValidLanguage(once.language), true);
    assert.equal(Object.keys(once.gestures).length, settingsApi.GESTURE_SLOTS.length);
    for (const slot of settingsApi.GESTURE_SLOTS) {
      assert.equal(settingsApi.isValidAction(once.gestures[slot.pattern]), true);
    }
    assert.equal(new Set(once.excludedHostnames).size, once.excludedHostnames.length);
    for (const h of once.excludedHostnames) {
      assert.equal(settingsApi.normalizeHostname(h), h);
    }
  }
});

test("PROP-6: isScrollMessage, isZoomMessage, and isActionMessage enforce strict 2-key schemas", () => {
  const rng = makeRng(0x606);
  const dirs = ["up", "down", "left", "right", "", null, 1, undefined];
  const zoomActions = ["in", "out", "reset", "bad", "", null, 1, undefined];
  const bgActions = new Set([
    "history-back", "history-forward", "reload",
    "tab-close", "tab-new", "tab-prev", "tab-next", "tab-duplicate",
  ]);
  const gestureActions = [...bgActions, "scroll-top", "scroll-bottom", "none", "bad", "", null];
  const types = ["scroll", "zoom", "gesture-action", "site-policy", "other", "", null];
  for (let trial = 0; trial < 400; trial += 1) {
    const addExtra = rng() < 0.35;
    const sMsg = { type: pick(rng, types), direction: pick(rng, dirs) };
    if (addExtra) sMsg.extra = 1;
    assert.equal(
      settingsApi.isScrollMessage(sMsg),
      !addExtra && sMsg.type === "scroll" && (sMsg.direction === "up" || sMsg.direction === "down"),
    );

    const zMsg = { type: pick(rng, types), action: pick(rng, zoomActions) };
    if (addExtra) zMsg.extra = 1;
    assert.equal(
      settingsApi.isZoomMessage(zMsg),
      !addExtra && zMsg.type === "zoom" && (zMsg.action === "in" || zMsg.action === "out" || zMsg.action === "reset"),
    );

    const aMsg = { type: pick(rng, types), action: pick(rng, gestureActions) };
    if (addExtra) aMsg.extra = 1;
    assert.equal(
      settingsApi.isActionMessage(aMsg),
      !addExtra && aMsg.type === "gesture-action" && bgActions.has(aMsg.action),
    );
  }
});

// --- Content & Popup Integration Properties ---

function makeMiniContent({ storageValues = {}, delayGet = false } = {}) {
  const listeners = new Map();
  const winListeners = new Map();
  const storageListeners = [];
  const sent = [];
  let pendingGet = null;
  let stored = { ...storageValues };

  const on = (map) => (type, fn) => { const a = map.get(type) || []; a.push(fn); map.set(type, a); };
  const off = (map) => (type, fn) => { const a = map.get(type); if (!a) return; const i = a.indexOf(fn); if (i !== -1) a.splice(i, 1); };
  const fire = (map) => (type, ev = {}) => {
    const e = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...ev };
    for (const fn of [...(map.get(type) || [])]) fn(e);
    return e;
  };

  let createdCount = 0;
  function makeEl(tag) {
    createdCount += 1;
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(), nodeType: 1, style: {}, children: [], parentNode: null, textContent: "",
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parentNode = null; } },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; },
      get isConnected() { let c = this; while (c) { if (c === doc.documentElement) return true; c = c.parentNode; } return false; },
      scrollTo(o) { this.scrollLeft = o.left; this.scrollTop = o.top; },
    };
    if (el.tagName === "CANVAS") {
      const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setTransform() {} };
      el.getContext = () => ctx;
    }
    return el;
  }

  const doc = {
    addEventListener: on(listeners),
    removeEventListener: off(listeners),
    dispatch: fire(listeners),
    createElement: makeEl,
    hidden: false,
    elementFromPoint: () => null,
  };
  doc.documentElement = makeEl("html");
  doc.scrollingElement = doc.documentElement;
  doc.documentElement.scrollHeight = 2000;

  const win = {
    addEventListener: on(winListeners),
    removeEventListener: off(winListeners),
    dispatch: fire(winListeners),
    location: { hostname: "example.com" },
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, scrollX: 0,
    scrollCalls: [],
    scrollTo(o) { win.scrollCalls.push([o.left, o.top]); },
    getComputedStyle: (el) => ({ overflowY: (el && el.style && el.style.overflowY) || "visible" }),
  };
  win.top = win;

  const chrome = {
    runtime: {
      lastError: null,
      onMessage: { addListener() {} },
      sendMessage(m) { sent.push(m); return Promise.resolve(); },
    },
    storage: {
      local: {
        get(defaults, cb) {
          const snap = { ...defaults, ...stored };
          if (delayGet) { pendingGet = () => cb(snap); return; }
          cb(snap);
        },
        set(items) {
          const changes = {};
          for (const [k, v] of Object.entries(items)) { changes[k] = { oldValue: stored[k], newValue: v }; stored[k] = v; }
          for (const fn of storageListeners) fn(changes, "local");
        },
      },
      onChanged: { addListener(fn) { storageListeners.push(fn); } },
    },
  };

  const ctx = { chrome, clearTimeout, console, document: doc, globalThis: null, setTimeout, window: win };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(SETTINGS_SOURCE, ctx);
  vm.runInContext(ENGINE_SOURCE, ctx);
  vm.runInContext(CONTENT_SOURCE, ctx);

  return {
    doc, win, chrome, sent,
    flushGet: () => pendingGet && pendingGet(),
    getCreatedCount: () => createdCount,
    listenerCount: (target, type) => ((target === "win" ? winListeners : listeners).get(type) || []).length,
  };
}

test("PROP-7: mouseup coordinates alone cross threshold and match engine semantics", () => {
  const rng = makeRng(0x707);
  for (let trial = 0; trial < 200; trial += 1) {
    const threshold = randInt(rng, 2, 20) * 5;
    const env = makeMiniContent({ storageValues: { threshold } });
    const sx = randInt(rng, 0, 500), sy = randInt(rng, 0, 500);
    const dx = randInt(rng, -120, 120), dy = randInt(rng, -120, 120);

    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: sx, clientY: sy });
    env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: sx + dx, clientY: sy + dy });
    const cm = env.doc.dispatch("contextmenu", {});

    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const scrolls = JSON.parse(JSON.stringify(env.sent.filter((m) => m.type === "scroll")));
    const actions = JSON.parse(JSON.stringify(env.sent.filter((m) => m.type === "gesture-action")));
    if (dist < threshold) {
      assert.equal(scrolls.length, 0);
      assert.equal(actions.length, 0);
      assert.equal(cm.defaultPrevented, false);
    } else if (Math.abs(dy) >= Math.abs(dx)) {
      assert.deepEqual(scrolls, [{ type: "scroll", direction: dy < 0 ? "up" : "down" }]);
      assert.equal(actions.length, 0);
      assert.equal(cm.defaultPrevented, true);
    } else {
      assert.equal(scrolls.length, 0);
      assert.deepEqual(actions, [{ type: "gesture-action", action: dx < 0 ? "history-back" : "history-forward" }]);
      assert.equal(cm.defaultPrevented, true);
    }
  }
});

test("PROP-8: blur or visibilitychange after mouseup never leaks suppression to a later contextmenu", () => {
  const rng = makeRng(0x808);
  for (let trial = 0; trial < 100; trial += 1) {
    const env = makeMiniContent({ storageValues: { threshold: 20 } });
    const dy = rng() < 0.5 ? -40 : 40;
    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: 100, clientY: 100 });
    env.doc.dispatch("mousemove", { buttons: 2, clientX: 100, clientY: 100 + dy });
    env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: 100, clientY: 100 + dy });

    if (rng() < 0.5) {
      env.win.dispatch("blur", {});
    } else {
      env.doc.hidden = true;
      env.doc.dispatch("visibilitychange", {});
      env.doc.hidden = false;
    }

    const cm = env.doc.dispatch("contextmenu", {});
    assert.equal(cm.defaultPrevented, false);
  }
});

test("PROP-9: all visual preference combinations preserve exact scroll action and clean up overlays", () => {
  const rng = makeRng(0x909);
  const combos = [[true, true], [true, false], [false, true], [false, false]];
  for (let trial = 0; trial < 60; trial += 1) {
    const moves = Array.from({ length: randInt(rng, 1, 5) }, () => [randInt(rng, -60, 60), randInt(rng, -80, 80)]);
    const baseline = [];
    for (const [showTrail, showBadge] of combos) {
      const env = makeMiniContent({ storageValues: { showTrail, showBadge, threshold: 25 } });
      env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: 200, clientY: 200 });
      for (const [dx, dy] of moves) {
        env.doc.dispatch("mousemove", { buttons: 2, clientX: 200 + dx, clientY: 200 + dy });
      }
      const [lx, ly] = moves[moves.length - 1];
      env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: 200 + lx, clientY: 200 + ly });
      const cm = env.doc.dispatch("contextmenu", {});
      const scrolls = JSON.parse(JSON.stringify(env.sent.filter((m) => m.type === "scroll")));
      assert.equal(env.doc.documentElement.children.length, 0);
      baseline.push({ scrolls, suppressed: cm.defaultPrevented });
    }
    for (let i = 1; i < baseline.length; i += 1) {
      assert.deepEqual(baseline[i], baseline[0]);
    }
  }
});

test("PROP-10: nearest mode preserves scrollLeft and targets innermost scrollable element", () => {
  const rng = makeRng(0xa0a);
  for (let trial = 0; trial < 100; trial += 1) {
    const env = makeMiniContent({ storageValues: { scrollMode: "nearest", threshold: 20 } });
    const scroller = env.doc.createElement("div");
    scroller.style.overflowY = pick(rng, ["auto", "scroll", "overlay"]);
    scroller.clientHeight = randInt(rng, 100, 400);
    scroller.scrollHeight = scroller.clientHeight + randInt(rng, 10, 2000);
    scroller.scrollTop = randInt(rng, 0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollLeft = randInt(rng, 0, 500);
    const initialLeft = scroller.scrollLeft;
    env.doc.documentElement.appendChild(scroller);

    const leaf = env.doc.createElement("span");
    scroller.appendChild(leaf);
    const up = rng() < 0.5;

    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: 50, clientY: 50, target: leaf });
    env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: 50, clientY: up ? 10 : 90, target: leaf });

    assert.equal(scroller.scrollTop, up ? 0 : scroller.scrollHeight - scroller.clientHeight);
    assert.equal(scroller.scrollLeft, initialLeft);
    assert.equal(env.sent.filter((m) => m.type === "scroll").length, 0);
  }
});

test("PROP-11: live storage update during delayed initial load always wins over stale snapshot", () => {
  const rng = makeRng(0xb0b);
  for (let trial = 0; trial < 80; trial += 1) {
    const staleThreshold = randInt(rng, 2, 10) * 5;
    const liveThreshold = randInt(rng, 11, 20) * 5;
    const env = makeMiniContent({ storageValues: { threshold: staleThreshold }, delayGet: true });

    env.chrome.storage.local.set({ threshold: liveThreshold });
    env.flushGet();

    // A movement between staleThreshold and liveThreshold - 1 must NOT trigger!
    const dist = liveThreshold - 1;
    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 100 });
    env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: 0, clientY: 100 - dist });
    assert.equal(env.sent.filter((m) => m.type === "scroll").length, 0);
  }
});

test("PROP-12: Ctrl+wheel optical zoom stays within [0.5, 3.0] and reset restores exact initial styles", () => {
  const rng = makeRng(0xd0d);
  for (let trial = 0; trial < 80; trial += 1) {
    const env = makeMiniContent({ storageValues: { ctrlWheelZoom: true } });
    const root = env.doc.documentElement;
    root.style.transform = "translateZ(0)";
    root.style.transformOrigin = "center";

    const steps = randInt(rng, 1, 35);
    for (let i = 0; i < steps; i += 1) {
      const dy = rng() < 0.5 ? -100 : 100;
      const ev = env.win.dispatch("wheel", {
        ctrlKey: true, deltaY: dy, clientX: randInt(rng, 0, 800), clientY: randInt(rng, 0, 600),
      });
      assert.equal(ev.defaultPrevented, true);
      if (root.style.transform !== "translateZ(0)") {
        const m = /^scale\(([0-9.]+)\)$/.exec(root.style.transform);
        assert.ok(m, `unexpected transform: ${root.style.transform}`);
        const s = Number(m[1]);
        assert.ok(s >= 0.5 && s <= 3.0, `scale out of bounds: ${s}`);
      }
    }

    env.doc.dispatch("keydown", { ctrlKey: true, key: "0", code: "Digit0" });
    assert.equal(root.style.transform, "translateZ(0)");
    assert.equal(root.style.transformOrigin, "center");
  }
});

test("PROP-13: Ctrl+middle-click reset suppresses matching auxclick and never leaks to later clicks", () => {
  const rng = makeRng(0xe0e);
  for (let trial = 0; trial < 80; trial += 1) {
    const env = makeMiniContent({ storageValues: { ctrlWheelZoom: true } });
    const zoomSteps = randInt(rng, 1, 8);
    const dy = rng() < 0.5 ? -100 : 100;
    for (let i = 0; i < zoomSteps; i += 1) {
      env.win.dispatch("wheel", { ctrlKey: true, deltaY: dy, clientX: 100, clientY: 100 });
    }

    const down = env.doc.dispatch("mousedown", { type: "mousedown", button: 1, ctrlKey: true });
    assert.equal(down.defaultPrevented, true);
    assert.equal(env.doc.documentElement.style.transform, "");

    // Matching auxclick must be suppressed even though zoomScale is already 1!
    const aux = env.doc.dispatch("auxclick", { type: "auxclick", button: 1, ctrlKey: rng() < 0.5 });
    assert.equal(aux.defaultPrevented, true);

    // Subsequent unrelated middle auxclick must NOT be suppressed.
    const nextAux = env.doc.dispatch("auxclick", { type: "auxclick", button: 1, ctrlKey: false });
    assert.equal(nextAux.defaultPrevented, false);
  }
});

test("PROP-14: steady-state mousemove avoids redundant badge DOM writes and resets cleanly across strokes", () => {
  const env = makeMiniContent({ storageValues: { threshold: 20, showBadge: true, showTrail: false } });
  let labelWrites = 0;
  const origCreate = env.doc.createElement;
  env.doc.createElement = (tag) => {
    const el = origCreate(tag);
    let text = "";
    Object.defineProperty(el, "textContent", {
      get() { return text; },
      set(v) {
        if (el.getAttribute("data-scroll-gesture-role") === "label") labelWrites += 1;
        text = String(v);
      },
      configurable: true,
    });
    return el;
  };

  for (let stroke = 0; stroke < 2; stroke += 1) {
    labelWrites = 0;
    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 0 });
    for (let y = -1; y >= -200; y -= 1) {
      env.doc.dispatch("mousemove", { buttons: 2, clientX: 0, clientY: y });
    }
    assert.equal(labelWrites, 1, `expected exactly 1 label DOM write across 200 mousemoves (stroke ${stroke})`);
    env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: 0, clientY: -200 });
  }
});

test("PROP-15: stationary right-clicks allocate zero overlay DOM nodes and detach stroke listeners on end", () => {
  const rng = makeRng(0xf0f);
  const env = makeMiniContent({ storageValues: { showTrail: true, showBadge: true } });
  assert.equal(env.listenerCount("doc", "mousemove"), 0);
  assert.equal(env.listenerCount("doc", "mouseup"), 0);
  assert.equal(env.listenerCount("doc", "pointercancel"), 0);

  const baselineCreated = env.getCreatedCount();
  for (let trial = 0; trial < 100; trial += 1) {
    const x = randInt(rng, 0, 1000), y = randInt(rng, 0, 700);
    env.doc.dispatch("mousedown", { button: 2, buttons: 2, clientX: x, clientY: y });
    assert.equal(env.listenerCount("doc", "mousemove"), 1);
    if (rng() < 0.5) env.doc.dispatch("mousemove", { buttons: 2, clientX: x, clientY: y });
    if (rng() < 0.8) env.doc.dispatch("mouseup", { button: 2, buttons: 0, clientX: x, clientY: y });
    else env.win.dispatch("blur", {});

    assert.equal(env.getCreatedCount(), baselineCreated);
    assert.equal(env.listenerCount("doc", "mousemove"), 0);
    assert.equal(env.listenerCount("doc", "mouseup"), 0);
    assert.equal(env.listenerCount("doc", "pointercancel"), 0);
  }
});

test("PROP-16: non-passive wheel listener is attached if and only if Ctrl+wheel zoom is allowed", () => {
  const rng = makeRng(0x1616);
  const env = makeMiniContent({ storageValues: { enabled: true, ctrlWheelZoom: true, excludedHostnames: [] } });
  assert.equal(env.listenerCount("win", "wheel"), 1);

  for (let trial = 0; trial < 120; trial += 1) {
    const enabled = rng() < 0.5;
    const ctrlWheelZoom = rng() < 0.5;
    const excluded = rng() < 0.5;
    env.chrome.storage.local.set({
      enabled,
      ctrlWheelZoom,
      excludedHostnames: excluded ? ["example.com"] : [],
    });
    const expected = enabled && ctrlWheelZoom && !excluded ? 1 : 0;
    assert.equal(env.listenerCount("win", "wheel"), expected);
  }
});

test("PROP-17: all supported languages maintain complete i18n schema parity and safe fallback", () => {
  const {
    I18N, SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE, FALLBACK_LANGUAGE,
    isValidLanguage, getStrings, normalizeSettings, detectBrowserLanguage, resolveLanguage,
  } = settingsApi;
  assert.equal(DEFAULT_LANGUAGE, "auto");
  assert.equal(FALLBACK_LANGUAGE, "en");
  assert.deepEqual(SUPPORTED_LANGUAGES, ["en", "ko", "ja", "zh-CN", "es", "de"]);
  assert.equal(isValidLanguage("auto"), true);
  assert.equal(normalizeSettings({ language: "auto" }).language, "auto");

  const base = I18N[FALLBACK_LANGUAGE];
  const baseKeys = Object.keys(base).sort();
  const baseGroupKeys = Object.keys(base.actionGroups).sort();
  const baseActionKeys = Object.keys(base.actions).sort();
  const baseSlotKeys = Object.keys(base.slotNames).sort();

  for (const lang of SUPPORTED_LANGUAGES) {
    assert.equal(isValidLanguage(lang), true, `expected valid language: ${lang}`);
    assert.equal(normalizeSettings({ language: lang }).language, lang);
    const dict = getStrings(lang);
    assert.equal(dict, I18N[lang]);
    assert.deepEqual(Object.keys(dict).sort(), baseKeys, `top-level keys mismatch for ${lang}`);
    assert.deepEqual(Object.keys(dict.actionGroups).sort(), baseGroupKeys, `actionGroups mismatch for ${lang}`);
    assert.deepEqual(Object.keys(dict.actions).sort(), baseActionKeys, `actions mismatch for ${lang}`);
    assert.deepEqual(Object.keys(dict.slotNames).sort(), baseSlotKeys, `slotNames mismatch for ${lang}`);

    for (const k of baseKeys) {
      if (typeof base[k] === "string") {
        assert.equal(typeof dict[k], "string", `${lang}.${k} must be string`);
        assert.ok(dict[k].trim().length > 0, `${lang}.${k} must be non-empty`);
      } else if (typeof base[k] === "function") {
        assert.equal(typeof dict[k], "function", `${lang}.${k} must be function`);
        const rendered = dict[k]("example.com");
        assert.equal(typeof rendered, "string");
        assert.ok(rendered.includes("example.com"), `${lang}.${k} must interpolate argument`);
      }
    }
    for (const mapName of ["actionGroups", "actions", "slotNames"]) {
      for (const [k, v] of Object.entries(dict[mapName])) {
        assert.equal(typeof v, "string", `${lang}.${mapName}.${k} must be string`);
        assert.ok(v.trim().length > 0, `${lang}.${mapName}.${k} must be non-empty`);
      }
    }
  }

  // Browser locale auto-detection cases
  assert.equal(detectBrowserLanguage(["ko-KR", "en-US"]), "ko");
  assert.equal(detectBrowserLanguage(["ja-JP"]), "ja");
  assert.equal(detectBrowserLanguage(["zh_CN"]), "zh-CN");
  assert.equal(detectBrowserLanguage(["zh-Hans-SG"]), "zh-CN");
  assert.equal(detectBrowserLanguage(["zh-TW", "en-US"]), "en");
  assert.equal(detectBrowserLanguage(["es-419"]), "es");
  assert.equal(detectBrowserLanguage(["de-AT"]), "de");
  assert.equal(detectBrowserLanguage(["fr-FR", "pt-BR"]), "en");
  assert.equal(resolveLanguage("auto", ["ja-JP"]), "ja");
  assert.equal(resolveLanguage("de", ["ko-KR"]), "de");

  for (const bad of ["", "fr", "zh", "__proto__", "toString", "constructor", null, undefined, 42]) {
    assert.equal(isValidLanguage(bad), false);
    assert.equal(getStrings(bad, ["fr-FR"]), I18N[FALLBACK_LANGUAGE]);
    assert.equal(normalizeSettings({ language: bad }).language, DEFAULT_LANGUAGE);
  }

  const popupHtml = fs.readFileSync(path.join(ROOT, "popup.html"), "utf8");
  const selectMatch = popupHtml.match(/<select[^>]*id="language"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(selectMatch, "language select not found in popup.html");
  const optionValues = [...selectMatch[1].matchAll(/<option\s+value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(optionValues, ["auto", ...SUPPORTED_LANGUAGES]);
});
