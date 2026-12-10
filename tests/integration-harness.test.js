"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const ROOT = require("node:path").resolve(__dirname, "..");
const SETTINGS_SOURCE = fs.readFileSync(require("node:path").join(ROOT, "settings.js"), "utf8");
const ENGINE_SOURCE = fs.readFileSync(require("node:path").join(ROOT, "gesture-engine.js"), "utf8");
const CONTENT_SOURCE = fs.readFileSync(require("node:path").join(ROOT, "content.js"), "utf8");
const BACKGROUND_SOURCE = fs.readFileSync(require("node:path").join(ROOT, "background.js"), "utf8");

function createEventTarget() {
  const listeners = new Map();

  return {
    addEventListener(type, listener) {
      const entries = listeners.get(type) || [];
      entries.push(listener);
      listeners.set(type, entries);
    },

    removeEventListener(type, listener) {
      const entries = listeners.get(type);
      if (!entries) return;
      const idx = entries.indexOf(listener);
      if (idx !== -1) entries.splice(idx, 1);
    },

    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) || [])]) {
        listener(event);
        if (event.propagationStopped) {
          break;
        }
      }
    },
  };
}

function createMessageEvent() {
  const listeners = [];
  return {
    addListener(listener) {
      listeners.push(listener);
    },
    emit(...args) {
      for (const listener of listeners) {
        listener(...args);
      }
    },
  };
}

function createStorage(initialValues = {}, { delayGet = false } = {}) {
  const values = { ...initialValues };
  const listeners = [];
  const pendingGets = [];

  return {
    local: {
      get(defaults, callback) {
        const snapshot = { ...defaults, ...values };
        if (delayGet) {
          pendingGets.push(() => callback(snapshot));
          return;
        }
        callback(snapshot);
      },
      set(items, callback) {
        const changes = {};
        for (const [key, newValue] of Object.entries(items)) {
          changes[key] = { oldValue: values[key], newValue };
          values[key] = newValue;
        }
        for (const listener of listeners) {
          listener(changes, "local");
        }
        callback();
      },
    },
    onChanged: {
      addListener(listener) {
        listeners.push(listener);
      },
    },
    flushGets() {
      while (pendingGets.length > 0) {
        pendingGets.shift()();
      }
    },
  };
}

function createContentEnvironment({
  storage,
  sendToBackground,
  isTopFrame,
  frameId,
  hostname = "example.com",
  engineOverrideSource = null,
}) {
  const createdElements = [];

  function createElement(tagName) {
    const attributes = new Map();
    const elListeners = new Map();
    const element = {
      tagName: String(tagName).toUpperCase(),
      style: {},
      children: [],
      parentNode: null,
      nodeType: 1,
      textContent: "",
      addEventListener(type, fn) {
        const list = elListeners.get(type) || [];
        list.push(fn);
        elListeners.set(type, list);
      },
      dispatch(type, ev = {}) {
        const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...ev };
        for (const fn of elListeners.get(type) || []) fn(event);
        return event;
      },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      getAttribute(name) {
        return attributes.get(name) ?? null;
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.removeChild(this);
        }
      },
      removeChild(child) {
        const index = this.children.indexOf(child);
        if (index !== -1) {
          this.children.splice(index, 1);
          child.parentNode = null;
        }
        return child;
      },
      setAttribute(name, value) {
        attributes.set(name, String(value));
      },
      get parentElement() {
        return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
      },
      get isConnected() {
        let current = this;
        while (current) {
          if (current === document.documentElement) {
            return true;
          }
          current = current.parentNode;
        }
        return false;
      },
      scrollTo(optionsOrX, maybeY) {
        if (typeof optionsOrX === "object") {
          this.scrollLeft = optionsOrX.left;
          this.scrollTop = optionsOrX.top;
        } else {
          this.scrollLeft = optionsOrX;
          this.scrollTop = maybeY;
        }
      },
    };

    if (element.tagName === "CANVAS") {
      const context2d = {
        beginPath() {},
        lineToCalls: [],
        moveToCalls: [],
        setTransform() {},
        strokeCalls: 0,
        lineTo(x, y) {
          this.lineToCalls.push([x, y]);
        },
        moveTo(x, y) {
          this.moveToCalls.push([x, y]);
        },
        stroke() {
          this.strokeCalls += 1;
        },
      };
      element.context2d = context2d;
      element.getContext = (type) => type === "2d" ? context2d : null;
    }

    createdElements.push(element);
    return element;
  }

  const document = createEventTarget();
  document.createElement = createElement;
  document.documentElement = createElement("html");
  document.documentElement.clientHeight = 720;
  document.documentElement.clientWidth = 1280;
  document.documentElement.scrollHeight = 2400;
  document.body = null;
  document.scrollingElement = document.documentElement;
  document.elementFromPoint = () => document.pointElement || null;

  const window = createEventTarget();
  window.top = isTopFrame ? window : {};
  window.location = { hostname };
  window.devicePixelRatio = 1;
  window.innerHeight = 720;
  window.innerWidth = 1280;
  window.scrollCalls = [];
  window.scrollX = 0;
  window.scrollTo = (x, y) => {
    const left = typeof x === "object" ? x.left : x;
    const top = typeof x === "object" ? x.top : y;
    window.scrollCalls.push([left, top]);
    window.scrollX = left;
  };
  window.getComputedStyle = (element) => ({
    overflowY: element && element.style && element.style.overflowY
      ? element.style.overflowY
      : "visible",
  });

  const chrome = {
    storage,
    runtime: {
      lastError: null,
      onMessage: createMessageEvent(),
      sendMessage(message) {
        return Promise.resolve(sendToBackground(message, {
          tab: { id: 42 },
          frameId,
        }));
      },
    },
  };

  const context = {
    clearTimeout,
    chrome,
    console,
    document,
    globalThis: null,
    setTimeout,
    window,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(SETTINGS_SOURCE, context, { filename: "settings.js" });
  vm.runInContext(ENGINE_SOURCE, context, { filename: "gesture-engine.js" });
  if (engineOverrideSource !== null) {
    vm.runInContext(engineOverrideSource, context, { filename: "engine-override.js" });
  }
  vm.runInContext(CONTENT_SOURCE, context, { filename: "content.js" });

  return { chrome, createdElements, document, window };
}

function createHarness({
  iframeEngineOverrideSource = null,
  storageValues = {},
  topHostname = "example.com",
  delayStorageGet = false,
} = {}) {
  const storage = createStorage(storageValues, { delayGet: delayStorageGet });
  let topFrame;
  let iframe;
  const frames = new Map();
  const routedMessages = [];
  const tabActions = [];
  let backgroundListener;

  const backgroundChrome = {
    runtime: {
      onMessage: {
        addListener(listener) {
          backgroundListener = listener;
        },
      },
    },
    tabs: {
      goBack(tabId) { tabActions.push({ type: "goBack", tabId }); return Promise.resolve(); },
      goForward(tabId) { tabActions.push({ type: "goForward", tabId }); return Promise.resolve(); },
      reload(tabId) { tabActions.push({ type: "reload", tabId }); return Promise.resolve(); },
      remove(tabId) { tabActions.push({ type: "remove", tabId }); return Promise.resolve(); },
      create(opts) { tabActions.push({ type: "create", opts }); return Promise.resolve(); },
      duplicate(tabId) { tabActions.push({ type: "duplicate", tabId }); return Promise.resolve(); },
      update(tabId, props) { tabActions.push({ type: "update", tabId, props }); return Promise.resolve(); },
      query(_query, callback) {
        callback([
          { id: 10, index: 0, windowId: 1 },
          { id: 42, index: 1, windowId: 1 },
          { id: 99, index: 2, windowId: 1 },
        ]);
      },
      sendMessage(tabId, message, options, callback) {
        if (message && message.type === "scroll") {
          routedMessages.push({ tabId, message, options });
        }
        const emitTo = (frame, targetFrameId) => {
          if (!frame) {
          return undefined;
          }
          let response;
          frame.chrome.runtime.onMessage.emit(
            message,
            { tab: { id: tabId }, frameId: 0 },
            (value) => {
              response = value;
            },
          );
          if (typeof callback === "function") {
            callback(response);
          }
          return response;
        };

        if (options && Number.isInteger(options.frameId)) {
          return emitTo(frames.get(options.frameId), options.frameId);
        }
        for (const [frameId, frame] of frames) {
          emitTo(frame, frameId);
        }
        return Promise.resolve();
      },
    },
  };

  const backgroundContext = { chrome: backgroundChrome, globalThis: null };
  backgroundContext.globalThis = backgroundContext;
  vm.createContext(backgroundContext);
  vm.runInContext(SETTINGS_SOURCE, backgroundContext, { filename: "settings.js" });
  vm.runInContext(BACKGROUND_SOURCE, backgroundContext, { filename: "background.js" });

  const sendToBackground = (message, sender) => {
    if (typeof backgroundListener === "function") {
      if (message && message.type === "request-top-site-hostname") {
        queueMicrotask(() => backgroundListener(message, sender));
      } else {
        backgroundListener(message, sender);
      }
    }
  };

  topFrame = createContentEnvironment({
    frameId: 0,
    isTopFrame: true,
    sendToBackground,
    storage,
    hostname: topHostname,
  });
  frames.set(0, topFrame);
  iframe = createContentEnvironment({
    engineOverrideSource: iframeEngineOverrideSource,
    frameId: 7,
    isTopFrame: false,
    sendToBackground,
    storage,
    hostname: "frame.example.com",
  });
  frames.set(7, iframe);
  // The real top frame announces before a child is necessarily present. Make
  // the initial harness deterministic, while delayed-child coverage below
  // exercises the explicit request handshake.
  backgroundListener({ type: "top-site-hostname", hostname: topHostname }, {
    tab: { id: 42 },
    frameId: 0,
  });

  function createDelayedFrame(frameId = 9) {
    let delayedFrame = createContentEnvironment({
      frameId,
      isTopFrame: false,
      sendToBackground,
      storage,
      hostname: "late-frame.example.com",
    });
    frames.set(frameId, delayedFrame);
    backgroundListener({ type: "request-top-site-hostname" }, {
      tab: { id: 42 },
      frameId,
    });
    return delayedFrame;
  }

  return {
    createDelayedFrame,
    flushStorageReads: () => storage.flushGets(),
    iframe,
    routedMessages,
    storage,
    tabActions,
    topFrame,
  };
}

function dispatch(target, type, values = {}) {
  const event = {
    ...values,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };
  target.dispatch(type, event);
  return event;
}

function rightButtonStroke(target, moves, origin = target) {
  dispatch(target, "mousedown", {
    button: 2,
    buttons: 2,
    clientX: 0,
    clientY: 0,
    target: origin,
  });
  for (const [clientX, clientY] of moves) {
    dispatch(target, "mousemove", { buttons: 2, clientX, clientY, target: origin });
  }
  dispatch(target, "mouseup", {
    button: 2,
    buttons: 0,
    clientX: moves.at(-1)?.[0] ?? 0,
    clientY: moves.at(-1)?.[1] ?? 0,
    target: origin,
  });
  return dispatch(target, "contextmenu", { button: 2 });
}

test("iframe up/down gestures route through service worker to top frame 0 and preserve scrollX", () => {
  const harness = createHarness();
  harness.topFrame.window.scrollX = 73;

  const upMenu = rightButtonStroke(harness.iframe.document, [[0, -30]]);
  assert.equal(upMenu.defaultPrevented, true);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.routedMessages)), [{
    tabId: 42,
    message: { type: "scroll", direction: "up" },
    options: { frameId: 0 },
  }]);
  assert.deepEqual(harness.topFrame.window.scrollCalls, [[73, 0]]);
  assert.deepEqual(harness.iframe.window.scrollCalls, []);

  const downMenu = rightButtonStroke(harness.iframe.document, [[0, 30]]);
  assert.equal(downMenu.defaultPrevented, true);
  assert.deepEqual(harness.topFrame.window.scrollCalls.at(-1), [73, 2400]);
});

test("an active gesture draws a trail and shows the recognized command at screen center", () => {
  const harness = createHarness();
  const target = harness.iframe.document;

  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 20, clientY: 80 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 20, clientY: 50 });

  const findByRole = (role) => harness.iframe.createdElements.find(
    (element) => element.getAttribute("data-scroll-gesture-role") === role,
  );
  const trail = findByRole("trail");
  const command = findByRole("command");
  const glyph = findByRole("glyph");
  const label = findByRole("label");

  assert.ok(trail);
  assert.equal(trail.context2d.strokeCalls, 1);
  assert.deepEqual(trail.context2d.moveToCalls, [[20, 80]]);
  assert.deepEqual(trail.context2d.lineToCalls, [[20, 50]]);
  assert.equal(command.style.left, "50%");
  assert.equal(command.style.top, "50%");
  assert.equal(command.style.opacity, "1");
  assert.equal(glyph.textContent, "↑");
  assert.equal(label.textContent, "Scroll to top");

  dispatch(target, "mouseup", { button: 2, buttons: 0, clientX: 20, clientY: 50 });
  dispatch(target, "contextmenu", { button: 2 });
  assert.equal(harness.iframe.document.documentElement.children.length, 0);
});

test("a downward gesture shows the bottom command and an abort removes all visuals", () => {
  const harness = createHarness();
  const target = harness.iframe.document;

  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 10, clientY: 10 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 10, clientY: 40 });

  const findByRole = (role) => harness.iframe.createdElements.find(
    (element) => element.getAttribute("data-scroll-gesture-role") === role,
  );
  assert.equal(findByRole("glyph").textContent, "↓");
  assert.equal(findByRole("label").textContent, "Scroll to bottom");

  dispatch(harness.iframe.window, "blur");
  assert.equal(harness.iframe.document.documentElement.children.length, 0);
  assert.deepEqual(harness.routedMessages, []);
});

test("a storage threshold change applies to already-open frames", () => {
  const harness = createHarness();

  harness.storage.local.set({ threshold: 50 }, () => {});
  const belowNewThreshold = rightButtonStroke(harness.iframe.document, [[0, -30]]);
  assert.equal(belowNewThreshold.defaultPrevented, false);
  assert.deepEqual(harness.routedMessages, []);

  const atNewThreshold = rightButtonStroke(harness.iframe.document, [[0, -50]]);
  assert.equal(atNewThreshold.defaultPrevented, true);
  assert.equal(harness.routedMessages.length, 1);
  assert.deepEqual(harness.topFrame.window.scrollCalls, [[0, 0]]);
});

test("a finish failure aborts without scrolling or suppressing an unrelated menu", () => {
  const harness = createHarness({
    iframeEngineOverrideSource: `
      globalThis.ScrollGesture.GestureEngine = class {
        start() { return { state: "pending", pattern: "", suppressContextMenu: false }; }
        move() { return { state: "active", pattern: "U", suppressContextMenu: true }; }
        finish() { throw new Error("test finish failure"); }
        abort() { return { state: "idle", pattern: "", suppressContextMenu: false }; }
      };
    `,
  });

  const target = harness.iframe.document;
  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 0 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 0, clientY: -30 });
  dispatch(target, "mouseup", { button: 2, buttons: 0, clientX: 0, clientY: -30 });
  const contextMenu = dispatch(target, "contextmenu", { button: 2 });

  assert.equal(contextMenu.defaultPrevented, false);
  assert.deepEqual(harness.routedMessages, []);
});

test("a cancelled gesture (3rd turn) has distinct held feedback", () => {
  const harness = createHarness();
  const target = harness.iframe.document;

  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 0 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 30, clientY: 0 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 30, clientY: 20 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 10, clientY: 20 });

  const findByRole = (role) => harness.iframe.createdElements.find(
    (element) => element.getAttribute("data-scroll-gesture-role") === role,
  );
  assert.equal(findByRole("glyph").textContent, "×");
  assert.equal(findByRole("label").textContent, "Cancelled");
  assert.equal(findByRole("command").style.opacity, "1");
});

test("default navigation gestures and custom turn tab gestures route to background actions", () => {
  const harness = createHarness({
    storageValues: {
      gestures: {
        DR: "tab-close",
        DL: "tab-new",
        UR: "tab-next",
        UL: "tab-prev",
        DU: "tab-duplicate",
      },
    },
  });
  const target = harness.iframe.document;

  const stroke = (points) => {
    const [sx, sy] = points[0];
    dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: sx, clientY: sy });
    for (let i = 1; i < points.length; i += 1) {
      dispatch(target, "mousemove", { buttons: 2, clientX: points[i][0], clientY: points[i][1] });
    }
    const [ex, ey] = points[points.length - 1];
    dispatch(target, "mouseup", { button: 2, buttons: 0, clientX: ex, clientY: ey });
  };

  stroke([[0, 0], [-30, 0]]); // L -> history-back
  stroke([[0, 0], [30, 0]]); // R -> history-forward
  stroke([[0, 0], [0, -30], [0, -10]]); // UD -> reload
  stroke([[0, 0], [0, 30], [20, 30]]); // DR -> tab-close
  stroke([[0, 0], [0, 30], [-20, 30]]); // DL -> tab-new
  stroke([[0, 0], [0, -30], [20, -30]]); // UR -> tab-next (42 -> 99)
  stroke([[0, 0], [0, -30], [-20, -30]]); // UL -> tab-prev (42 -> 10)
  stroke([[0, 0], [0, 30], [0, 10]]); // DU -> tab-duplicate

  assert.deepEqual(JSON.parse(JSON.stringify(harness.tabActions)), [
    { type: "goBack", tabId: 42 },
    { type: "goForward", tabId: 42 },
    { type: "reload", tabId: 42 },
    { type: "remove", tabId: 42 },
    { type: "create", opts: {} },
    { type: "update", tabId: 99, props: { active: true } },
    { type: "update", tabId: 10, props: { active: true } },
    { type: "duplicate", tabId: 42 },
  ]);
});

test("global pause keeps right-click native, aborts active stroke, and re-enabling restores", () => {
  const harness = createHarness({ storageValues: { enabled: false } });
  const target = harness.iframe.document;
  assert.equal(rightButtonStroke(target, [[0, -30]]).defaultPrevented, false);
  assert.deepEqual(harness.routedMessages, []);

  harness.storage.local.set({ enabled: true }, () => {});
  assert.equal(rightButtonStroke(target, [[0, -30]]).defaultPrevented, true);
  assert.deepEqual(harness.topFrame.window.scrollCalls, [[0, 0]]);

  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 0 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 0, clientY: -30 });
  harness.storage.local.set({ enabled: false }, () => {});
  assert.equal(
    dispatch(target, "mouseup", { button: 2, buttons: 0, clientX: 0, clientY: -30 }).defaultPrevented,
    false,
  );
  assert.equal(harness.routedMessages.length, 1);
});

test("a live site exclusion aborts an active stroke and removing it restores behavior", () => {
  const harness = createHarness();
  const target = harness.iframe.document;
  dispatch(target, "mousedown", { button: 2, buttons: 2, clientX: 0, clientY: 0 });
  dispatch(target, "mousemove", { buttons: 2, clientX: 0, clientY: -30 });

  harness.storage.local.set({ excludedHostnames: ["example.com"] }, () => {});
  assert.equal(
    dispatch(target, "mouseup", { button: 2, buttons: 0, clientX: 0, clientY: -30 }).defaultPrevented,
    false,
  );
  assert.deepEqual(harness.routedMessages, []);

  harness.storage.local.set({ excludedHostnames: [] }, () => {});
  assert.equal(rightButtonStroke(target, [[0, -30]]).defaultPrevented, true);
  assert.equal(harness.routedMessages.length, 1);
});

test("an exact top-site exclusion applies to a cross-origin child frame only", () => {
  const excluded = createHarness({ storageValues: { excludedHostnames: ["example.com"] } });
  assert.equal(rightButtonStroke(excluded.iframe.document, [[0, -30]]).defaultPrevented, false);
  assert.deepEqual(excluded.routedMessages, []);

  const subdomain = createHarness({
    storageValues: { excludedHostnames: ["example.com"] },
    topHostname: "sub.example.com",
  });
  assert.equal(rightButtonStroke(subdomain.iframe.document, [[0, -30]]).defaultPrevented, true);
  assert.equal(subdomain.routedMessages.length, 1);
});

test("a child frame created after the top announcement can request policy explicitly", () => {
  const harness = createHarness();
  const delayedFrame = harness.createDelayedFrame(9);

  assert.equal(rightButtonStroke(delayedFrame.document, [[0, -30]]).defaultPrevented, true);
  assert.equal(harness.routedMessages.at(-1).options.frameId, 0);
});

test("nearest mode selects the innermost of two nested scrollable ancestors", () => {
  const harness = createHarness({ storageValues: { scrollMode: "nearest" } });
  const outer = harness.iframe.document.createElement("section");
  outer.style.overflowY = "auto";
  outer.clientHeight = 300;
  outer.scrollHeight = 1200;
  outer.scrollTop = 400;
  harness.iframe.document.documentElement.appendChild(outer);

  const inner = harness.iframe.document.createElement("div");
  inner.style.overflowY = "auto";
  inner.clientHeight = 150;
  inner.scrollHeight = 700;
  inner.scrollTop = 250;
  outer.appendChild(inner);

  rightButtonStroke(harness.iframe.document, [[0, -30]], inner);
  assert.equal(inner.scrollTop, 0);
  assert.equal(outer.scrollTop, 400);
});

test("a disconnected captured target safely falls back to the top page", () => {
  const harness = createHarness({ storageValues: { scrollMode: "nearest" } });
  const target = harness.iframe.document.createElement("section");
  target.style.overflowY = "auto";
  target.clientHeight = 200;
  target.scrollHeight = 1000;
  harness.iframe.document.documentElement.appendChild(target);

  dispatch(harness.iframe.document, "mousedown", {
    button: 2,
    buttons: 2,
    clientX: 0,
    clientY: 0,
    target,
  });
  dispatch(harness.iframe.document, "mousemove", {
    buttons: 2,
    clientX: 0,
    clientY: -30,
    target,
  });
  target.remove();
  dispatch(harness.iframe.document, "mouseup", {
    button: 2,
    buttons: 0,
    clientX: 0,
    clientY: -30,
    target,
  });

  assert.deepEqual(harness.topFrame.window.scrollCalls, [[0, 0]]);
});

test("nearest mode finds a scrollable target inside Shadow DOM via composedPath", () => {
  const harness = createHarness({ storageValues: { scrollMode: "nearest" } });
  const host = harness.topFrame.document.createElement("div");
  harness.topFrame.document.documentElement.appendChild(host);

  const shadowScroller = harness.topFrame.document.createElement("div");
  shadowScroller.style.overflowY = "auto";
  shadowScroller.clientHeight = 200;
  shadowScroller.scrollHeight = 900;
  shadowScroller.scrollTop = 350;
  shadowScroller.scrollLeft = 12;
  Object.defineProperty(shadowScroller, "isConnected", { value: true });

  const innerChild = harness.topFrame.document.createElement("span");

  dispatch(harness.topFrame.document, "mousedown", {
    button: 2,
    buttons: 2,
    clientX: 100,
    clientY: 100,
    target: host,
    composedPath: () => [innerChild, shadowScroller, { nodeType: 11, host }, host, harness.topFrame.document],
  });
  dispatch(harness.topFrame.document, "mousemove", {
    buttons: 2,
    clientX: 100,
    clientY: 60,
    target: host,
  });
  dispatch(harness.topFrame.document, "mouseup", {
    button: 2,
    buttons: 0,
    clientX: 100,
    clientY: 60,
    target: host,
  });

  assert.equal(shadowScroller.scrollTop, 0);
  assert.equal(shadowScroller.scrollLeft, 12);
  assert.deepEqual(harness.topFrame.window.scrollCalls, []);
});

test("visibilitychange to hidden aborts an active stroke and cleans up overlay", () => {
  const harness = createHarness();
  dispatch(harness.topFrame.document, "mousedown", {
    button: 2,
    buttons: 2,
    clientX: 50,
    clientY: 100,
  });
  dispatch(harness.topFrame.document, "mousemove", {
    buttons: 2,
    clientX: 50,
    clientY: 60,
  });

  const overlay = harness.topFrame.document.documentElement.children.find(
    (child) => child.getAttribute("data-scroll-gesture-role") === "overlay",
  );
  assert.ok(overlay);
  assert.equal(overlay.style.all, "initial");
  assert.equal(overlay.style.width, undefined);
  assert.equal(overlay.style.height, undefined);

  harness.topFrame.document.hidden = true;
  dispatch(harness.topFrame.document, "visibilitychange", {});

  const remainingOverlay = harness.topFrame.document.documentElement.children.find(
    (child) => child.getAttribute("data-scroll-gesture-role") === "overlay",
  );
  assert.equal(remainingOverlay, undefined);

  const contextMenu = dispatch(harness.topFrame.document, "contextmenu", {});
  assert.equal(contextMenu.defaultPrevented, false);
});

test("Ctrl+wheel zooms optically without reflow, Ctrl+0 resets, and disabling restores native wheel", () => {
  const harness = createHarness();
  const root = harness.topFrame.document.documentElement;
  harness.topFrame.window.scrollX = 100;
  harness.topFrame.window.scrollY = 200;

  const zoomIn = dispatch(harness.topFrame.window, "wheel", {
    ctrlKey: true, deltaY: -100, clientX: 200, clientY: 150,
  });
  assert.equal(zoomIn.defaultPrevented, true);
  assert.equal(root.style.transform, "scale(1.1)");
  assert.equal(root.style.transformOrigin, "0 0");
  // Cursor-anchored scroll: (100+200)/1*1.1 - 200 = 130, (200+150)/1*1.1 - 150 = 235
  const lastScroll = harness.topFrame.window.scrollCalls.at(-1);
  assert.ok(Math.abs(lastScroll[0] - 130) < 0.01);
  assert.ok(Math.abs(lastScroll[1] - 235) < 0.01);

  // Iframe Ctrl+wheel routes zoom to top frame
  const iframeZoomIn = dispatch(harness.iframe.window, "wheel", {
    ctrlKey: true, deltaY: -100, clientX: 50, clientY: 50,
  });
  assert.equal(iframeZoomIn.defaultPrevented, true);
  assert.equal(root.style.transform, "scale(1.2)");

  // Ctrl+0 resets back to 100% and clears inline transform
  const resetKey = dispatch(harness.topFrame.document, "keydown", {
    ctrlKey: true, key: "0", code: "Digit0",
  });
  assert.equal(resetKey.defaultPrevented, true);
  assert.equal(root.style.transform, "");

  // Zoom again then disable ctrlWheelZoom in storage -> auto-resets and stops intercepting
  dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: -100, clientX: 0, clientY: 0 });
  assert.equal(root.style.transform, "scale(1.1)");
  harness.storage.local.set({ ctrlWheelZoom: false }, () => {});
  assert.equal(root.style.transform, "");

  const nativeWheel = dispatch(harness.topFrame.window, "wheel", {
    ctrlKey: true, deltaY: -100, clientX: 0, clientY: 0,
  });
  assert.equal(nativeWheel.defaultPrevented, false);
});

test("zoom snaps at 100%, shows top-right pill only at 100%, and resets on Ctrl+middle-click", () => {
  const harness = createHarness();
  const root = harness.topFrame.document.documentElement;

  // Zoom in 1.0 -> 1.1 -> 1.2: no HUD pill while zoomed
  dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: -100, clientX: 100, clientY: 100 });
  dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: -100, clientX: 100, clientY: 100 });
  assert.equal(root.style.transform, "scale(1.2)");
  assert.equal(root.children.find((c) => c.getAttribute("data-scroll-gesture-role") === "zoom-hud"), undefined);

  // Snap at 100%: 1.2 -> 1.1 -> 1.0 shows top-right 100% pill, then immediate wheel down stays snapped at 1.0
  dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: 100, clientX: 100, clientY: 100 });
  dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: 100, clientX: 100, clientY: 100 });
  assert.equal(root.style.transform, "");

  const hud = root.children.find((c) => c.getAttribute("data-scroll-gesture-role") === "zoom-hud");
  assert.ok(hud);
  assert.equal(hud.textContent, "100% · Default");
  assert.equal(hud.style.top, "20px");
  assert.equal(hud.style.right, "20px");
  assert.equal(hud.style.pointerEvents, "none");

  const snappedWheel = dispatch(harness.topFrame.window, "wheel", { ctrlKey: true, deltaY: 100, clientX: 100, clientY: 100 });
  assert.equal(snappedWheel.defaultPrevented, true);
  assert.equal(root.style.transform, "");

  // Ctrl + middle-click resets active zoom (from iframe too) and shows 100% pill
  const harness2 = createHarness();
  const root2 = harness2.topFrame.document.documentElement;
  dispatch(harness2.topFrame.window, "wheel", { ctrlKey: true, deltaY: -100, clientX: 50, clientY: 50 });
  assert.equal(root2.style.transform, "scale(1.1)");
  const mid = dispatch(harness2.iframe.document, "mousedown", { button: 1, ctrlKey: true, type: "mousedown" });
  assert.equal(mid.defaultPrevented, true);
  assert.equal(root2.style.transform, "");
  assert.ok(root2.children.find((c) => c.getAttribute("data-scroll-gesture-role") === "zoom-hud"));
});
