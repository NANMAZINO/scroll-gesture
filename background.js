(function () {
  "use strict";

  if (!globalThis.ScrollGestureSettings && typeof importScripts === "function") {
    importScripts("settings.js");
  }
  const {
    isActionMessage, isScrollMessage, isZoomMessage, normalizeHostname,
  } = globalThis.ScrollGestureSettings;

  const isValidTabId = (id) => Number.isInteger(id) && id >= 0;

  function safeCall(fn) {
    try {
      const p = fn();
      if (p && typeof p.catch === "function") p.catch(() => {});
      return true;
    } catch (_e) {
      return false;
    }
  }

  function safeSend(tabId, message, options, cb) {
    if (!isValidTabId(tabId)) return false;
    return safeCall(() => (cb
      ? chrome.tabs.sendMessage(tabId, message, options, cb)
      : options
        ? chrome.tabs.sendMessage(tabId, message, options)
        : chrome.tabs.sendMessage(tabId, message)));
  }

  function queryTopHostname(tabId, onResult) {
    const ok = safeSend(tabId, { type: "get-top-site-hostname" }, { frameId: 0 }, (res) => {
      if (chrome.runtime.lastError || !res || res.available !== true) return onResult(null, "site-unavailable");
      const hostname = normalizeHostname(res.hostname);
      onResult(hostname, hostname ? null : "hostname-unavailable");
    });
    if (!ok) onResult(null, "site-unavailable");
  }

  function switchAdjacentTab(tab, delta) {
    if (!chrome.tabs || typeof chrome.tabs.query !== "function" || typeof chrome.tabs.update !== "function") return;
    const query = Number.isInteger(tab && tab.windowId)
      ? { windowId: tab.windowId }
      : { currentWindow: true };
    safeCall(() => chrome.tabs.query(query, (tabs) => {
      if (chrome.runtime.lastError || !Array.isArray(tabs) || tabs.length < 2) return;
      const ordered = [...tabs].sort((a, b) => (a.index || 0) - (b.index || 0));
      const idx = ordered.findIndex((t) => t && t.id === tab.id);
      if (idx === -1) return;
      const target = ordered[(idx + delta + ordered.length) % ordered.length];
      if (target && isValidTabId(target.id)) {
        safeCall(() => chrome.tabs.update(target.id, { active: true }));
      }
    }));
  }

  function runGestureAction(action, tab) {
    if (!chrome.tabs || !tab || !isValidTabId(tab.id)) return;
    const tabId = tab.id;
    if (action === "history-back" && typeof chrome.tabs.goBack === "function") {
      safeCall(() => chrome.tabs.goBack(tabId));
    } else if (action === "history-forward" && typeof chrome.tabs.goForward === "function") {
      safeCall(() => chrome.tabs.goForward(tabId));
    } else if (action === "reload" && typeof chrome.tabs.reload === "function") {
      safeCall(() => chrome.tabs.reload(tabId));
    } else if (action === "tab-close" && typeof chrome.tabs.remove === "function") {
      safeCall(() => chrome.tabs.remove(tabId));
    } else if (action === "tab-new" && typeof chrome.tabs.create === "function") {
      const opts = {};
      if (Number.isInteger(tab.windowId)) opts.windowId = tab.windowId;
      if (Number.isInteger(tab.index)) opts.index = tab.index + 1;
      safeCall(() => chrome.tabs.create(opts));
    } else if (action === "tab-duplicate" && typeof chrome.tabs.duplicate === "function") {
      safeCall(() => chrome.tabs.duplicate(tabId));
    } else if (action === "tab-prev") {
      switchAdjacentTab(tab, -1);
    } else if (action === "tab-next") {
      switchAdjacentTab(tab, 1);
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== "object") return;

    if (message.type === "get-current-site") {
      if (!chrome.tabs || typeof chrome.tabs.query !== "function") {
        sendResponse({ available: false, reason: "tabs-unavailable" });
        return true;
      }
      try {
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
          const tab = !chrome.runtime.lastError && Array.isArray(tabs) ? tabs[0] : null;
          if (!tab || !isValidTabId(tab.id)) {
            sendResponse({ available: false, reason: "active-tab-unavailable" });
            return;
          }
          queryTopHostname(tab.id, (hostname, reason) =>
            sendResponse(hostname ? { available: true, hostname } : { available: false, reason }));
        });
      } catch (_e) {
        sendResponse({ available: false, reason: "active-tab-unavailable" });
      }
      return true;
    }

    const tabId = sender && sender.tab ? sender.tab.id : -1;
    if (!isValidTabId(tabId)) return;

    if (message.type === "top-site-hostname" && sender.frameId === 0) {
      const hostname = normalizeHostname(message.hostname);
      if (hostname) safeSend(tabId, { type: "site-policy", hostname });
      return;
    }

    if (message.type === "request-top-site-hostname" && Number.isInteger(sender.frameId) && sender.frameId > 0) {
      queryTopHostname(tabId, (hostname) => {
        if (hostname) safeSend(tabId, { type: "site-policy", hostname }, { frameId: sender.frameId });
      });
      return;
    }

    if (isActionMessage(message)) {
      runGestureAction(message.action, sender.tab);
      return;
    }

    if (isScrollMessage(message) || isZoomMessage(message)) safeSend(tabId, message, { frameId: 0 });
  });
})();
