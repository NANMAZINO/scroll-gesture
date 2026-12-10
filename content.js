(function () {
  "use strict";

  const {
    DEFAULT_SETTINGS, createDefaultSettings, formatPattern, getStrings,
    isActionMessage, isScrollMessage, isZoomMessage, normalizeHostname, normalizeSettings,
  } = globalThis.ScrollGestureSettings;

  const EngineCtor = globalThis.ScrollGesture && globalThis.ScrollGesture.GestureEngine;
  const engine = typeof EngineCtor === "function" ? new EngineCtor() : null;
  const CONTEXT_MENU_TIMEOUT_MS = 1000, RIGHT_BUTTON_MASK = 2;
  const TRAIL_COLOR = "#4285f4", TRAIL_WIDTH = 5;
  const MIN_ZOOM = 0.5, MAX_ZOOM = 3.0, ZOOM_STEP = 0.1, ZOOM_HUD_MS = 900, ZOOM_SNAP_MS = 280;
  const OVERLAY_FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  const prefersReducedMotion = () =>
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let settings = createDefaultSettings();
  let excludedSet = new Set();
  let settingsReady = false;
  let settingsChangeEpoch = 0;
  const changedDuringLoad = new Set();
  let topSiteHostname = null;
  let sitePolicyReady = window.top === window;
  let siteExcluded = false;

  let strokeActive = false;
  let strokeState = "idle";
  let strokePattern = "";
  let contextMenuHandledForStroke = false;
  let suppressNextContextMenu = false;
  let suppressionTimer = null;
  let activeScrollTarget = null;

  let visualOverlay = null, trailCanvas = null, trailCtx = null;
  let commandBadge = null, commandGlyph = null, commandLabel = null;
  let visualLastX = 0, visualLastY = 0, hasVisualLast = false, lastVisualKey = "";
  let trailQueue = [], trailRafId = null;

  let zoomScale = 1;
  let savedRootTransform = null, savedRootOrigin = null;
  let zoomHud = null, zoomHudTimer = null, zoomSnapUntil = 0;
  let suppressMiddleAuxClick = false, middleAuxTimer = null;
  let strokeListenersAttached = false;
  let wheelListenerAttached = false;

  const isGestureAllowed = () => settingsReady && sitePolicyReady && settings.enabled && !siteExcluded;
  const isZoomAllowed = () => isGestureAllowed() && settings.ctrlWheelZoom;
  const updateSiteExclusion = () => { siteExcluded = topSiteHostname !== null && excludedSet.has(topSiteHostname); };

  function setStrokeListeners(attach) {
    if (attach === strokeListenersAttached) return;
    const method = attach ? "addEventListener" : "removeEventListener";
    if (typeof document[method] !== "function") return;
    document[method]("mousemove", handleMouseMove, true);
    document[method]("mouseup", handleMouseUp, true);
    document[method]("pointercancel", abortActiveStroke, true);
    strokeListenersAttached = attach;
  }

  function syncZoomWheelListener() {
    const want = isZoomAllowed();
    if (want === wheelListenerAttached) return;
    const method = want ? "addEventListener" : "removeEventListener";
    if (typeof window[method] !== "function") return;
    window[method]("wheel", handleWheel, { passive: false, capture: true });
    wheelListenerAttached = want;
  }

  function safeRuntimeSend(message) {
    if (typeof chrome === "undefined" || !chrome.runtime || typeof chrome.runtime.sendMessage !== "function") return;
    try {
      const p = chrome.runtime.sendMessage(message);
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_e) {}
  }

  function applySettings(values) {
    settings = normalizeSettings(values);
    excludedSet = new Set(settings.excludedHostnames);
    updateSiteExclusion();
    syncZoomWheelListener();
    if (strokeActive && !isGestureAllowed()) abortActiveStroke();
    if (zoomScale !== 1 && !isZoomAllowed()) resetOpticalZoom(true);
  }

  function applyStorageChange(changes) {
    if (!changes || typeof changes !== "object") return;
    settingsChangeEpoch += 1;
    const next = { ...settings };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        if (!settingsReady) changedDuringLoad.add(key);
        next[key] = changes[key].newValue;
      }
    }
    applySettings(next);
  }

  function setTopSiteHostname(value) {
    const hostname = normalizeHostname(value);
    if (!hostname) return false;
    topSiteHostname = hostname;
    sitePolicyReady = true;
    updateSiteExclusion();
    syncZoomWheelListener();
    if (strokeActive && !isGestureAllowed()) abortActiveStroke();
    if (zoomScale !== 1 && !isZoomAllowed()) resetOpticalZoom(true);
    return true;
  }

  function removeZoomHud() {
    if (zoomHudTimer !== null) { clearTimeout(zoomHudTimer); zoomHudTimer = null; }
    if (zoomHud) {
      if (typeof zoomHud.remove === "function") zoomHud.remove();
      else if (zoomHud.parentNode) zoomHud.parentNode.removeChild(zoomHud);
      zoomHud = null;
    }
  }

  function showZoomHud(scale) {
    if (scale !== 1) { removeZoomHud(); return; }
    const mountPoint = document.documentElement || document.body;
    if (!mountPoint || typeof document.createElement !== "function") return;
    if (zoomHudTimer !== null) { clearTimeout(zoomHudTimer); zoomHudTimer = null; }
    if (!zoomHud) {
      zoomHud = document.createElement("div");
      zoomHud.setAttribute("aria-hidden", "true");
      zoomHud.setAttribute("data-scroll-gesture-role", "zoom-hud");
      Object.assign(zoomHud.style, {
        all: "initial", position: "fixed", top: "20px", right: "20px",
        padding: "8px 14px", borderRadius: "999px", pointerEvents: "none",
        zIndex: "2147483647", background: "rgba(17, 19, 24, 0.88)", color: "#f1f3f8",
        border: "1px solid rgba(74, 222, 128, 0.45)",
        fontFamily: OVERLAY_FONT_FAMILY,
        fontSize: "13px", fontWeight: "600", lineHeight: "18px",
        fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em",
        boxShadow: "0 10px 28px rgba(0, 0, 0, 0.28)", backdropFilter: "blur(8px)",
      });
      mountPoint.appendChild(zoomHud);
    }

    zoomHud.textContent = getStrings(settings.language).zoomResetHud;
    zoomHudTimer = setTimeout(removeZoomHud, ZOOM_HUD_MS);
  }

  function applyOpticalZoom(nextScale, anchorX, anchorY, fromWheel = false, silent = false) {
    if (window.top !== window) return;
    const root = document.documentElement;
    if (!root || !root.style) return;
    const clamped = Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextScale)) * 10) / 10;
    const prev = zoomScale;
    if (clamped === prev) { if (!silent) showZoomHud(clamped); return; }

    if (prev === 1 && clamped !== 1) {
      savedRootTransform = root.style.transform || "";
      savedRootOrigin = root.style.transformOrigin || "";
    }

    const sx = Number.isFinite(Number(window.scrollX)) ? Number(window.scrollX) : 0;
    const sy = Number.isFinite(Number(window.scrollY)) ? Number(window.scrollY) : 0;
    const cx = Number.isFinite(anchorX) ? anchorX : (Number(window.innerWidth) || 0) / 2;
    const cy = Number.isFinite(anchorY) ? anchorY : (Number(window.innerHeight) || 0) / 2;

    zoomScale = clamped;
    if (clamped === 1) {
      root.style.transform = savedRootTransform ?? "";
      root.style.transformOrigin = savedRootOrigin ?? "";
      savedRootTransform = savedRootOrigin = null;
      if (fromWheel) zoomSnapUntil = Date.now() + ZOOM_SNAP_MS;
    } else {
      root.style.transformOrigin = "0 0";
      root.style.transform = `scale(${clamped})`;
    }

    const nx = Math.max(0, ((sx + cx) / prev) * clamped - cx);
    const ny = Math.max(0, ((sy + cy) / prev) * clamped - cy);
    try { window.scrollTo({ left: nx, top: ny, behavior: "instant" }); } catch (_e) { window.scrollTo(nx, ny); }
    if (silent) removeZoomHud();
    else showZoomHud(clamped);
  }

  function resetOpticalZoom(silent = false) {
    zoomSnapUntil = 0;
    if (zoomScale === 1) { removeZoomHud(); return; }
    applyOpticalZoom(1, undefined, undefined, false, silent);
  }

  function handleZoomAction(action, anchorX, anchorY, fromWheel = false) {
    if (action === "reset") return resetOpticalZoom();
    if (fromWheel && zoomScale === 1 && Date.now() < zoomSnapUntil) {
      showZoomHud(1);
      return;
    }
    if (action === "in") return applyOpticalZoom(zoomScale + ZOOM_STEP, anchorX, anchorY, fromWheel);
    if (action === "out") return applyOpticalZoom(zoomScale - ZOOM_STEP, anchorX, anchorY, fromWheel);
  }

  function handleWheel(event) {
    if (!event.ctrlKey || event.altKey || event.metaKey || !isZoomAllowed()) return;
    const dy = Number(event.deltaY);
    if (!Number.isFinite(dy) || dy === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const action = dy < 0 ? "in" : "out";
    if (window.top === window) handleZoomAction(action, event.clientX, event.clientY, true);
    else safeRuntimeSend({ type: "zoom", action });
  }

  function clearMiddleAuxSuppression() {
    suppressMiddleAuxClick = false;
    if (middleAuxTimer !== null) { clearTimeout(middleAuxTimer); middleAuxTimer = null; }
  }

  function handleMiddleReset(event) {
    if (event.button !== 1) return;
    if (event.type === "auxclick") {
      if (!suppressMiddleAuxClick) return;
      event.preventDefault();
      event.stopPropagation();
      clearMiddleAuxSuppression();
      return;
    }
    if (!event.ctrlKey || event.altKey || event.metaKey || !isZoomAllowed()) return;
    if (window.top === window && zoomScale === 1) return;
    event.preventDefault();
    event.stopPropagation();
    clearMiddleAuxSuppression();
    suppressMiddleAuxClick = true;
    middleAuxTimer = setTimeout(clearMiddleAuxSuppression, CONTEXT_MENU_TIMEOUT_MS);
    if (window.top === window) resetOpticalZoom();
    else safeRuntimeSend({ type: "zoom", action: "reset" });
  }

  function handleKeyDown(event) {
    if (!event.ctrlKey || event.altKey || event.metaKey || !isZoomAllowed()) return;
    if (event.key !== "0" && event.code !== "Digit0" && event.code !== "Numpad0") return;
    if (window.top === window && zoomScale === 1) return;
    event.preventDefault();
    event.stopPropagation();
    if (window.top === window) resetOpticalZoom();
    else safeRuntimeSend({ type: "zoom", action: "reset" });
  }

  function flushTrail() {
    trailRafId = null;
    if (!trailCtx || trailQueue.length === 0) return;
    trailCtx.beginPath();
    for (let i = 0; i < trailQueue.length; i += 2) {
      const x = trailQueue[i], y = trailQueue[i + 1];
      if (!hasVisualLast) {
        visualLastX = x; visualLastY = y; hasVisualLast = true;
        continue;
      }
      if (x === visualLastX && y === visualLastY) continue;
      trailCtx.moveTo(visualLastX, visualLastY);
      trailCtx.lineTo(x, y);
      visualLastX = x; visualLastY = y;
    }
    trailQueue.length = 0;
    trailCtx.stroke();
  }

  function removeGestureVisual() {
    if (trailRafId !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(trailRafId);
    }
    trailRafId = null;
    trailQueue.length = 0;
    if (visualOverlay) {
      if (typeof visualOverlay.remove === "function") visualOverlay.remove();
      else if (visualOverlay.parentNode) visualOverlay.parentNode.removeChild(visualOverlay);
    }
    visualOverlay = trailCanvas = trailCtx = commandBadge = commandGlyph = commandLabel = null;
    hasVisualLast = false;
    lastVisualKey = "";
  }

  function createGestureVisual() {
    if (visualOverlay) return true;
    if (!settings.showTrail && !settings.showBadge) return false;
    const mountPoint = document.documentElement || document.body;
    if (!mountPoint || typeof document.createElement !== "function") return false;

    const overlay = document.createElement("div");
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("data-scroll-gesture-role", "overlay");
    Object.assign(overlay.style, {
      all: "initial", position: "fixed", inset: "0", pointerEvents: "none",
      zIndex: "2147483647", overflow: "hidden", contain: "layout style paint",
    });

    if (settings.showTrail) {
      trailCanvas = document.createElement("canvas");
      trailCanvas.setAttribute("data-scroll-gesture-role", "trail");
      const root = document.documentElement;
      const w = Math.max(1, Number(window.innerWidth) || (root && root.clientWidth) || 1);
      const h = Math.max(1, Number(window.innerHeight) || (root && root.clientHeight) || 1);
      const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
      trailCanvas.width = Math.round(w * dpr);
      trailCanvas.height = Math.round(h * dpr);
      Object.assign(trailCanvas.style, {
        position: "absolute", inset: "0", display: "block", margin: "0", padding: "0",
        border: "0", pointerEvents: "none", width: `${w}px`, height: `${h}px`,
      });
      trailCtx = typeof trailCanvas.getContext === "function" ? trailCanvas.getContext("2d") : null;
      if (trailCtx) {
        if (typeof trailCtx.setTransform === "function") trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        trailCtx.strokeStyle = TRAIL_COLOR;
        trailCtx.lineWidth = TRAIL_WIDTH;
        trailCtx.lineCap = "round";
        trailCtx.lineJoin = "round";
      }
      overlay.appendChild(trailCanvas);
    }

    if (settings.showBadge) {
      const reducedMotion = prefersReducedMotion();
      commandBadge = document.createElement("div");
      commandBadge.setAttribute("data-scroll-gesture-role", "command");
      Object.assign(commandBadge.style, {
        position: "absolute", left: "50%", top: "50%", width: "112px", height: "112px",
        boxSizing: "border-box", border: "1px solid rgba(255, 255, 255, 0.16)", borderRadius: "28px",
        background: "rgba(17, 19, 24, 0.84)", boxShadow: "0 14px 36px rgba(0, 0, 0, 0.34)",
        color: "#f4f6fa", fontFamily: OVERLAY_FONT_FAMILY,
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", gap: "4px",
        textAlign: "center", opacity: "0",
        transform: reducedMotion ? "translate(-50%, -50%)" : "translate(-50%, -50%) scale(0.92)",
        transition: reducedMotion ? "none" : "opacity 120ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms cubic-bezier(0.22, 1, 0.36, 1)",
        backdropFilter: "blur(10px)",
      });
      commandGlyph = document.createElement("div");
      commandGlyph.setAttribute("data-scroll-gesture-role", "glyph");
      Object.assign(commandGlyph.style, { height: "44px", fontSize: "40px", fontWeight: "400", lineHeight: "44px" });
      commandLabel = document.createElement("div");
      commandLabel.setAttribute("data-scroll-gesture-role", "label");
      Object.assign(commandLabel.style, {
        fontSize: "13px", fontWeight: "600", lineHeight: "18px", letterSpacing: "-0.015em",
      });
      commandBadge.appendChild(commandGlyph);
      commandBadge.appendChild(commandLabel);
      overlay.appendChild(commandBadge);
    }

    mountPoint.appendChild(overlay);
    visualOverlay = overlay;
    return true;
  }

  function drawGestureTrail(x, y) {
    if (!trailCtx) { visualLastX = x; visualLastY = y; hasVisualLast = true; return; }
    if (!hasVisualLast) { visualLastX = x; visualLastY = y; hasVisualLast = true; return; }
    if (x === visualLastX && y === visualLastY) return;
    if (typeof window.requestAnimationFrame === "function") {
      trailQueue.push(x, y);
      if (trailRafId === null) trailRafId = window.requestAnimationFrame(flushTrail);
    } else {
      trailCtx.beginPath();
      trailCtx.moveTo(visualLastX, visualLastY);
      trailCtx.lineTo(x, y);
      trailCtx.stroke();
      visualLastX = x; visualLastY = y;
    }
  }

  function getAssignedAction(pattern) {
    if (!pattern || !settings.gestures || !Object.prototype.hasOwnProperty.call(settings.gestures, pattern)) return null;
    const action = settings.gestures[pattern];
    return action && action !== "none" ? action : null;
  }

  function updateCommandVisual() {
    if (!commandBadge || !commandGlyph || !commandLabel) return;
    const action = strokeState === "active" ? getAssignedAction(strokePattern) : null;
    const lang = settings.language;
    const visualKey = strokeState === "cancelled" || (strokeState === "active" && !action)
      ? `cancelled:${lang}`
      : action ? `active:${lang}:${strokePattern}:${action}` : "hidden";
    if (visualKey === lastVisualKey) return;
    lastVisualKey = visualKey;

    const str = getStrings(lang);
    if (visualKey.startsWith("cancelled:")) {
      commandGlyph.textContent = "×";
      commandGlyph.style.fontSize = "40px";
      commandGlyph.style.letterSpacing = "0";
      commandLabel.textContent = str.badgeCancelled;
      Object.assign(commandBadge.style, {
        background: "rgba(185, 35, 24, 0.9)", borderColor: "rgba(255, 190, 185, 0.42)",
        opacity: "1", transform: "translate(-50%, -50%) scale(1)",
      });
      return;
    }
    if (visualKey === "hidden") {
      Object.assign(commandBadge.style, {
        opacity: "0",
        transform: prefersReducedMotion() ? "translate(-50%, -50%)" : "translate(-50%, -50%) scale(0.92)",
      });
      return;
    }
    commandGlyph.textContent = formatPattern(strokePattern);
    commandGlyph.style.fontSize = strokePattern.length > 1 ? "32px" : "40px";
    commandGlyph.style.letterSpacing = strokePattern.length > 1 ? "-0.04em" : "0";
    commandLabel.textContent = str.actions[action] || "";
    Object.assign(commandBadge.style, {
      background: "rgba(17, 19, 24, 0.84)", borderColor: "rgba(255, 255, 255, 0.16)",
      opacity: "1", transform: "translate(-50%, -50%) scale(1)",
    });
  }

  function clearSuppression() {
    suppressNextContextMenu = false;
    if (suppressionTimer !== null) { clearTimeout(suppressionTimer); suppressionTimer = null; }
  }

  function armSuppression() {
    clearSuppression();
    suppressNextContextMenu = true;
    suppressionTimer = setTimeout(clearSuppression, CONTEXT_MENU_TIMEOUT_MS);
  }

  function resetStrokeState() {
    setStrokeListeners(false);
    strokeActive = false;
    strokeState = "idle";
    strokePattern = "";
    contextMenuHandledForStroke = false;
    activeScrollTarget = null;
  }

  function applyEngineResult(res) {
    if (!res || typeof res !== "object") return;
    if (res.state === "pending") { strokeState = "pending"; strokePattern = ""; }
    else if (res.state === "active") { strokeState = "active"; strokePattern = typeof res.pattern === "string" ? res.pattern : ""; }
    else if (res.state === "cancelled") { strokeState = "cancelled"; strokePattern = ""; }
    else return;
    updateCommandVisual();
  }

  function isScrollableElement(el) {
    if (!el || typeof el !== "object" || (typeof el.nodeType === "number" && el.nodeType !== 1)
        || el === document.documentElement || el === document.body) return false;
    const sh = Number(el.scrollHeight), ch = Number(el.clientHeight);
    if (!Number.isFinite(sh) || !Number.isFinite(ch) || sh <= ch || ch <= 0) return false;
    let oy = "";
    if (typeof window.getComputedStyle === "function") {
      try { oy = window.getComputedStyle(el).overflowY; } catch (_e) { oy = el.style ? el.style.overflowY : ""; }
    } else if (el.style) oy = el.style.overflowY;
    return oy === "auto" || oy === "scroll" || oy === "overlay";
  }

  function captureScrollTarget(event) {
    if (settings.scrollMode !== "nearest") return null;
    if (event && typeof event.composedPath === "function") {
      try {
        const path = event.composedPath();
        if (Array.isArray(path) && path.length > 0) {
          for (const node of path) {
            if (node === document || node === window) break;
            if (isScrollableElement(node)) return node;
          }
          return null;
        }
      } catch (_e) {}
    }
    let cur = event && event.target && event.target !== document
      ? event.target
      : (typeof document.elementFromPoint === "function" && event
        ? (() => { try { return document.elementFromPoint(event.clientX, event.clientY); } catch (_e) { return null; } })()
        : null);
    while (cur && cur !== document) {
      if (isScrollableElement(cur)) return cur;
      cur = cur.parentElement || cur.parentNode || cur.host || null;
    }
    return null;
  }

  function scrollInternalTarget(direction, target) {
    const connected = typeof target.isConnected === "boolean"
      ? target.isConnected
      : Boolean(target.ownerDocument && target.ownerDocument.documentElement
        && target.ownerDocument.documentElement.contains(target));
    if (!connected || !isScrollableElement(target)) return false;
    const left = Number.isFinite(Number(target.scrollLeft)) ? Number(target.scrollLeft) : 0;
    const top = direction === "up" ? 0 : Math.max(0, Number(target.scrollHeight) - Number(target.clientHeight));
    try {
      if (typeof target.scrollTo === "function") target.scrollTo({ left, top, behavior: "instant" });
      else target.scrollTop = top;
      target.scrollLeft = left;
      return true;
    } catch (_e) {
      try { target.scrollTop = top; target.scrollLeft = left; return true; } catch (_e2) { return false; }
    }
  }

  function scrollTopLevel(direction) {
    if (window.top !== window || !isScrollMessage({ type: "scroll", direction })) return;
    const left = Number.isFinite(Number(window.scrollX)) ? Number(window.scrollX) : 0;
    const baseHeight = ((document.scrollingElement || document.documentElement) || {}).scrollHeight || 0;
    const top = direction === "up" ? 0 : (zoomScale === 1 ? baseHeight : Math.ceil(baseHeight * zoomScale));
    try { window.scrollTo({ left, top, behavior: "instant" }); } catch (_e) { window.scrollTo(left, top); }
  }

  function abortActiveStroke() {
    if (!strokeActive) return;
    try { engine.abort(); } catch (_e) {}
    clearSuppression();
    removeGestureVisual();
    resetStrokeState();
  }

  function handleMouseDown(event) {
    if (!engine || event.button !== 2 || !isGestureAllowed()) return;
    clearSuppression();
    abortActiveStroke();
    strokeActive = true;
    strokeState = "pending";
    strokePattern = "";
    contextMenuHandledForStroke = false;
    activeScrollTarget = captureScrollTarget(event);
    removeGestureVisual();
    visualLastX = event.clientX;
    visualLastY = event.clientY;
    hasVisualLast = true;
    setStrokeListeners(true);
    try { applyEngineResult(engine.start(event.clientX, event.clientY, settings.threshold)); }
    catch (_e) { removeGestureVisual(); resetStrokeState(); }
  }

  function handleMouseMove(event) {
    if (!engine || !strokeActive) return;
    if (typeof event.buttons === "number" && (event.buttons & RIGHT_BUTTON_MASK) === 0) return abortActiveStroke();
    if (!visualOverlay && (event.clientX !== visualLastX || event.clientY !== visualLastY)) {
      createGestureVisual();
    }
    drawGestureTrail(event.clientX, event.clientY);
    if (strokeState === "cancelled") return;
    try { applyEngineResult(engine.move(event.clientX, event.clientY)); }
    catch (_e) { abortActiveStroke(); }
  }

  function handleMouseUp(event) {
    if (!engine || event.button !== 2 || !strokeActive) return;
    const prevState = strokeState;
    let res = null, failed = false;
    try {
      if (strokeState !== "cancelled") {
        drawGestureTrail(event.clientX, event.clientY);
        applyEngineResult(engine.move(event.clientX, event.clientY));
      }
      res = engine.finish();
      applyEngineResult(res);
    } catch (_e) {
      try { engine.abort(); } catch (_e2) {}
      failed = true;
      strokeState = prevState;
    }

    const pattern = failed ? ""
      : (res && typeof res.pattern === "string" ? res.pattern : (strokeState === "active" ? strokePattern : ""));
    const action = pattern ? getAssignedAction(pattern) : null;
    const shouldSuppress = !failed && (strokeState === "active" || strokeState === "cancelled"
      || Boolean(res && res.suppressContextMenu) || pattern !== "");

    if (action === "scroll-top" || action === "scroll-bottom") {
      const direction = action === "scroll-top" ? "up" : "down";
      if (!activeScrollTarget || !scrollInternalTarget(direction, activeScrollTarget)) {
        safeRuntimeSend({ type: "scroll", direction });
      }
    } else if (action && isActionMessage({ type: "gesture-action", action })) {
      safeRuntimeSend({ type: "gesture-action", action });
    }
    if (shouldSuppress && !contextMenuHandledForStroke) armSuppression();
    removeGestureVisual();
    resetStrokeState();
  }

  function handleContextMenu(event) {
    const activeSuppress = strokeActive && (strokeState === "active" || strokeState === "cancelled");
    if (!suppressNextContextMenu && !activeSuppress) return;
    event.preventDefault();
    event.stopPropagation();
    clearSuppression();
    if (activeSuppress) contextMenuHandledForStroke = true;
  }

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    if (chrome.storage.onChanged && typeof chrome.storage.onChanged.addListener === "function") {
      chrome.storage.onChanged.addListener((changes, area) => { if (area === "local") applyStorageChange(changes); });
    }
    const loadEpoch = settingsChangeEpoch;
    chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
      if (chrome.runtime.lastError) {
        if (settingsChangeEpoch === loadEpoch) applySettings(DEFAULT_SETTINGS);
      } else {
        const snap = { ...items };
        if (settingsChangeEpoch !== loadEpoch) {
          for (const key of changedDuringLoad) snap[key] = settings[key];
        }
        applySettings(snap);
      }
      changedDuringLoad.clear();
      settingsReady = true;
      syncZoomWheelListener();
    });
  } else {
    applySettings(DEFAULT_SETTINGS);
    settingsReady = true;
    syncZoomWheelListener();
  }

  const abortAndClear = () => { abortActiveStroke(); clearSuppression(); clearMiddleAuxSuppression(); };
  document.addEventListener("mousedown", handleMiddleReset, true);
  document.addEventListener("auxclick", handleMiddleReset, true);
  document.addEventListener("mousedown", handleMouseDown, true);
  document.addEventListener("contextmenu", handleContextMenu, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) abortAndClear(); }, true);
  document.addEventListener("keydown", handleKeyDown, true);
  window.addEventListener("blur", abortAndClear, true);
  window.addEventListener("pagehide", () => { abortAndClear(); removeGestureVisual(); removeZoomHud(); }, true);

  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "site-policy") { setTopSiteHostname(msg.hostname); return; }
      if (msg && msg.type === "get-top-site-hostname" && window.top === window) {
        if (typeof sendResponse === "function") {
          sendResponse(topSiteHostname ? { available: true, hostname: topSiteHostname } : { available: false });
        }
        return;
      }
      if (isZoomMessage(msg) && window.top === window && isZoomAllowed()) {
        handleZoomAction(msg.action, undefined, undefined, msg.action !== "reset");
        return;
      }
      if (isScrollMessage(msg) && window.top === window) scrollTopLevel(msg.direction);
    });
  }

  if (window.top === window) {
    if (window.location && setTopSiteHostname(window.location.hostname)) {
      safeRuntimeSend({ type: "top-site-hostname", hostname: topSiteHostname });
    }
  } else if (typeof window.location !== "undefined") {
    safeRuntimeSend({ type: "request-top-site-hostname" });
  }
})();
