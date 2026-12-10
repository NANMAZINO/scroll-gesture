"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SETTINGS_SOURCE = fs.readFileSync(path.join(__dirname, "..", "settings.js"), "utf8");
const POPUP_SOURCE = fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8");

function createControl(id) {
  const listeners = new Map();
  return {
    id,
    checked: false,
    children: [],
    className: "",
    dataset: {},
    disabled: false,
    focused: 0,
    hidden: false,
    textContent: "",
    value: "",
    addEventListener(type, listener) {
      const entries = listeners.get(type) || [];
      entries.push(listener);
      listeners.set(type, entries);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    dispatch(type, event = {}) {
      for (const listener of listeners.get(type) || []) {
        listener({ currentTarget: this, preventDefault() {}, ...event });
      }
    },
    focus() {
      this.focused += 1;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
    removeAttribute(name) {
      delete this[name];
    },
    setAttribute(name, value) {
      this[name] = value;
    },
  };
}

function createPopupEnvironment({
  storedValues = {},
  storageError = null,
  storageSetError = null,
  siteAvailable = true,
  delayed = false,
  delayedSet = false,
  browserLanguages = null,
} = {}) {
  const ids = [
    "settings-form",
    "enabled",
    "site-excluded",
    "site-help",
    "excluded-sites-section",
    "excluded-sites-list",
    "language",
    "min-distance",
    "scroll-mode",
    "ctrl-wheel-zoom",
    "show-trail",
    "show-badge",
    "status",
    "tab-general",
    "tab-gestures",
    "panel-general",
    "panel-gestures",
    "gesture-list-basic",
    "gesture-list-turn",
    "reset-gestures",
  ];
  const controls = Object.fromEntries(ids.map((id) => [id, createControl(id)]));
  controls["panel-gestures"].hidden = true;
  controls["settings-form"].elements = [
    controls.enabled,
    controls["site-excluded"],
    controls.language,
    controls["min-distance"],
    controls["scroll-mode"],
    controls["ctrl-wheel-zoom"],
    controls["show-trail"],
    controls["show-badge"],
  ];
  const document = {
    documentElement: { lang: "en" },
    title: "",
    createElement(tagName) {
      return createControl(tagName);
    },
    getElementById(id) {
      return controls[id];
    },
  };
  let pendingGet = null, pendingSet = null;
  const writes = [];
  const runtime = {
    lastError: null,
    sendMessage(_message, callback) {
      callback(siteAvailable ? { available: true, hostname: "example.com" } : {
        available: false,
      });
    },
  };
  const chrome = {
    runtime,
    storage: {
      local: {
        get(defaults, callback) {
          if (delayed) {
            pendingGet = { defaults, callback };
            return;
          }
          runtime.lastError = storageError;
          callback({ ...defaults, ...storedValues });
          runtime.lastError = null;
        },
        set(items, callback) {
          writes.push({ ...items });
          if (delayedSet) {
            pendingSet = { callback };
            return;
          }
          runtime.lastError = storageSetError;
          callback();
          runtime.lastError = null;
        },
      },
    },
  };
  const context = { chrome, console, document, globalThis: null, Promise };
  if (Array.isArray(browserLanguages)) {
    context.navigator = { languages: browserLanguages, language: browserLanguages[0] || "" };
  }
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(SETTINGS_SOURCE, context, { filename: "settings.js" });
  vm.runInContext(POPUP_SOURCE, context, { filename: "popup.js" });

  return {
    controls,
    document,
    resolveGet(values = storedValues, error = null) {
      runtime.lastError = error;
      pendingGet.callback({ ...pendingGet.defaults, ...values });
      runtime.lastError = null;
    },
    resolveSet(error = null) {
      runtime.lastError = error;
      pendingSet.callback();
      runtime.lastError = null;
    },
    writes,
  };
}

async function flushPopup() {
  for (let index = 0; index < 6; index += 1) {
    await Promise.resolve();
  }
}

test("popup keeps controls disabled until delayed settings and site reads finish", async () => {
  const environment = createPopupEnvironment({
    delayed: true,
    storedValues: { enabled: false, threshold: 50, excludedHostnames: ["example.com"] },
  });

  assert.equal(environment.controls.enabled.disabled, true);
  environment.controls.enabled.checked = true;
  environment.controls["settings-form"].dispatch("submit");
  assert.deepEqual(environment.writes, []);

  environment.resolveGet();
  await flushPopup();

  assert.equal(environment.controls.enabled.checked, false);
  assert.equal(environment.controls["min-distance"].value, "50");
  assert.equal(environment.controls["site-excluded"].checked, true);
  assert.equal(environment.controls.enabled.disabled, false);
});

test("popup does not overwrite settings after a storage read failure", async () => {
  const environment = createPopupEnvironment({
    storageError: { message: "storage unavailable" },
    storedValues: { enabled: false, excludedHostnames: ["keep.example"] },
  });

  await flushPopup();
  assert.equal(environment.controls.enabled.disabled, true);
  assert.match(environment.controls.status.textContent, /Failed to load/);
  environment.controls.enabled.checked = true;
  environment.controls["settings-form"].dispatch("submit");

  assert.deepEqual(environment.writes, []);
  assert.match(environment.controls.status.textContent, /Could not read/);
});

test("popup auto-saves the exact current hostname exclusion with other settings", async () => {
  const environment = createPopupEnvironment({
    storedValues: { enabled: true, threshold: 30, excludedHostnames: ["other.example"] },
  });

  await flushPopup();
  environment.controls.enabled.checked = true;
  environment.controls["site-excluded"].checked = true;
  environment.controls["min-distance"].value = "45";
  environment.controls["scroll-mode"].value = "nearest";
  environment.controls["ctrl-wheel-zoom"].checked = false;
  environment.controls["show-trail"].checked = false;
  environment.controls["show-badge"].checked = true;
  environment.controls["settings-form"].dispatch("change", { target: environment.controls["site-excluded"] });
  await flushPopup();

  assert.deepEqual(JSON.parse(JSON.stringify(environment.writes)), [{
    threshold: 45,
    enabled: true,
    excludedHostnames: ["other.example", "example.com"],
    scrollMode: "nearest",
    showTrail: false,
    showBadge: true,
    ctrlWheelZoom: false,
    language: "auto",
    gestures: {
      U: "scroll-top",
      D: "scroll-bottom",
      L: "history-back",
      R: "history-forward",
      UD: "reload",
      DU: "none",
      DR: "none",
      DL: "none",
      UR: "none",
      UL: "none",
    },
  }]);
});

test("popup switches tabs, auto-saves custom gesture mappings, resets defaults, and switches language", async () => {
  const environment = createPopupEnvironment();
  await flushPopup();

  environment.controls["tab-gestures"].dispatch("click");
  assert.equal(environment.controls["panel-general"].hidden, true);
  assert.equal(environment.controls["panel-gestures"].hidden, false);

  const turnRows = environment.controls["gesture-list-turn"].children;
  const drRow = turnRows.find((row) => row.children[1].id === "gesture-DR");
  assert.ok(drRow, "DR gesture row should be rendered");
  drRow.children[1].value = "tab-close";
  drRow.children[1].dispatch("change");
  environment.controls["settings-form"].dispatch("change", { target: drRow.children[1] });
  await flushPopup();
  assert.equal(environment.writes[0].gestures.DR, "tab-close");

  environment.controls["reset-gestures"].dispatch("click");
  await flushPopup();
  assert.equal(drRow.children[1].value, "none");
  assert.equal(environment.writes[1].gestures.DR, "none");
  assert.match(environment.controls.status.textContent, /Restored default gestures/);

  environment.controls.language.value = "ko";
  environment.controls["settings-form"].dispatch("change", { target: environment.controls.language });
  await flushPopup();
  assert.match(environment.controls["site-help"].textContent, /example\.com/);
  assert.equal(environment.writes[2].language, "ko");
  assert.match(environment.controls.status.textContent, /저장되었습니다/);
});

test("popup reports a storage write failure and keeps the attempted values unsaved", async () => {
  const environment = createPopupEnvironment({
    storageSetError: { message: "quota exceeded" },
  });

  await flushPopup();
  environment.controls["min-distance"].value = "45";
  environment.controls["settings-form"].dispatch("change", { target: environment.controls["min-distance"] });
  await flushPopup();

  assert.equal(environment.writes.length, 1);
  assert.match(environment.controls.status.textContent, /Failed to save/);
});

test("popup disables the site policy control on unsupported pages", async () => {
  const environment = createPopupEnvironment({ siteAvailable: false });

  await flushPopup();
  assert.equal(environment.controls["site-excluded"].disabled, true);
  assert.match(environment.controls["site-help"].textContent, /unavailable/);
});

test("popup renders excluded hostnames and removes one directly", async () => {
  const environment = createPopupEnvironment({
    storedValues: { excludedHostnames: ["example.com", "news.example"] },
  });

  await flushPopup();
  assert.equal(environment.controls["excluded-sites-section"].hidden, false);
  assert.equal(environment.controls["excluded-sites-list"].children.length, 2);
  assert.equal(environment.controls["site-excluded"].checked, true);

  const firstItem = environment.controls["excluded-sites-list"].children[0];
  const removeButton = firstItem.children[1];
  removeButton.dispatch("click");
  await flushPopup();

  assert.deepEqual(JSON.parse(JSON.stringify(environment.writes)), [
    { excludedHostnames: ["news.example"] },
  ]);
  assert.equal(environment.controls["site-excluded"].checked, false);
  assert.equal(environment.controls["excluded-sites-list"].children.length, 1);
  assert.match(environment.controls.status.textContent, /Removed example\.com/);
});

test("popup clears stale saved status when user types into distance field", async () => {
  const environment = createPopupEnvironment();

  await flushPopup();
  environment.controls["settings-form"].dispatch("change", { target: environment.controls.enabled });
  await flushPopup();
  assert.equal(environment.controls.status.dataset.state, "success");

  environment.controls["min-distance"].dispatch("input");
  assert.equal(environment.controls.status.textContent, "");
  assert.equal(environment.controls.status.dataset.state, undefined);
});

test("popup supports keyboard tab navigation with roving tabindex and focus", async () => {
  const environment = createPopupEnvironment();
  await flushPopup();

  environment.controls["tab-general"].dispatch("keydown", { key: "ArrowRight" });
  assert.equal(environment.controls["tab-gestures"]["aria-selected"], "true");
  assert.equal(environment.controls["tab-gestures"].tabindex, "0");
  assert.equal(environment.controls["tab-general"].tabindex, "-1");
  assert.equal(environment.controls["panel-gestures"].hidden, false);
  assert.equal(environment.controls["tab-gestures"].focused, 1);

  environment.controls["tab-gestures"].dispatch("keydown", { key: "Home" });
  assert.equal(environment.controls["tab-general"]["aria-selected"], "true");
  assert.equal(environment.controls["tab-general"].tabindex, "0");
  assert.equal(environment.controls["tab-gestures"].tabindex, "-1");
  assert.equal(environment.controls["tab-general"].focused, 1);

  const firstBasicRow = environment.controls["gesture-list-basic"].children[0];
  assert.equal(firstBasicRow.children[0]["aria-hidden"], "true");
  assert.equal(firstBasicRow.children[0]["aria-label"], undefined);
});

test("popup focuses invalid distance field and scopes status aria-describedby to error state", async () => {
  const environment = createPopupEnvironment();
  await flushPopup();

  environment.controls["tab-gestures"].dispatch("click");
  environment.controls["min-distance"].value = "12";
  environment.controls["settings-form"].dispatch("submit");

  assert.equal(environment.controls["panel-general"].hidden, false);
  assert.equal(environment.controls["min-distance"]["aria-invalid"], "true");
  assert.equal(environment.controls["min-distance"]["aria-describedby"], "distance-help status");
  assert.equal(environment.controls["min-distance"].focused, 1);

  environment.controls["min-distance"].value = "25";
  environment.controls["min-distance"].dispatch("input");
  assert.equal(environment.controls["min-distance"]["aria-invalid"], undefined);
  assert.equal(environment.controls["min-distance"]["aria-describedby"], "distance-help");
  assert.equal(environment.controls.status.textContent, "");
});

test("popup coalesces rapid consecutive auto-saves without dropping changes", async () => {
  const environment = createPopupEnvironment({ delayedSet: true });
  await flushPopup();

  environment.controls["show-trail"].checked = false;
  environment.controls["settings-form"].dispatch("change", { target: environment.controls["show-trail"] });
  assert.equal(environment.writes.length, 1);
  assert.equal(environment.writes[0].showTrail, false);

  environment.controls["show-badge"].checked = false;
  environment.controls["settings-form"].dispatch("change", { target: environment.controls["show-badge"] });
  assert.equal(environment.writes.length, 1);

  environment.resolveSet();
  await flushPopup();
  assert.equal(environment.writes.length, 2);
  assert.equal(environment.writes[1].showTrail, false);
  assert.equal(environment.writes[1].showBadge, false);

  environment.resolveSet();
  await flushPopup();
  assert.equal(environment.controls.status.dataset.state, "success");
});

test("popup skips redundant gesture option rebuilds when language is unchanged", async () => {
  const environment = createPopupEnvironment({ storedValues: { language: "en" } });
  await flushPopup();

  const select = environment.controls["gesture-list-basic"].children[0].children[1];
  let rebuilds = 0;
  const origReplace = select.replaceChildren.bind(select);
  select.replaceChildren = (...nodes) => { rebuilds += 1; return origReplace(...nodes); };

  environment.controls["settings-form"].dispatch("change", { target: environment.controls.enabled });
  await flushPopup();
  assert.equal(rebuilds, 0);

  environment.controls.language.value = "ko";
  environment.controls["settings-form"].dispatch("change", { target: environment.controls.language });
  await flushPopup();
  assert.equal(rebuilds, 1);
});

test("popup applies and saves newly added languages (ja, zh-CN, es, de)", async () => {
  const environment = createPopupEnvironment({ storedValues: { language: "en" } });
  await flushPopup();

  for (const [lang, expectedTitle] of [
    ["ja", "Scroll Gesture 設定"],
    ["zh-CN", "Scroll Gesture 设置"],
    ["es", "Configuración de Scroll Gesture"],
    ["de", "Scroll Gesture Einstellungen"],
  ]) {
    environment.controls.language.value = lang;
    environment.controls["settings-form"].dispatch("change", { target: environment.controls.language });
    await flushPopup();

    assert.equal(environment.document.documentElement.lang, lang);
    assert.equal(environment.document.title, expectedTitle);
    assert.equal(environment.writes.at(-1).language, lang);
  }
});

test("popup auto-detects browser language when language setting is auto", async () => {
  const environment = createPopupEnvironment({ browserLanguages: ["ja-JP", "en-US"] });
  await flushPopup();

  assert.equal(environment.controls.language.value, "auto");
  assert.equal(environment.document.documentElement.lang, "ja");
  assert.equal(environment.document.title, "Scroll Gesture 設定");
});
