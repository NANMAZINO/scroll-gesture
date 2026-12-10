"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  else if (root) root.ScrollGesture = Object.assign(root.ScrollGesture || {}, api);
})(typeof globalThis === "object" ? globalThis : this, function () {
  const STATES = Object.freeze({ IDLE: "idle", PENDING: "pending", ACTIVE: "active", CANCELLED: "cancelled" });
  const DIRECTIONS = Object.freeze(["U", "D", "L", "R"]);
  const MAX_STEPS = 2;
  const DEFAULT_THRESHOLD_PX = 30;

  const RES_IDLE = Object.freeze({ state: STATES.IDLE, pattern: "", suppressContextMenu: false });
  const RES_PENDING = Object.freeze({ state: STATES.PENDING, pattern: "", suppressContextMenu: false });
  const RES_CANCELLED = Object.freeze({ state: STATES.CANCELLED, pattern: "", suppressContextMenu: true });

  const ACTIVE_RESULTS = Object.create(null);
  for (const d1 of DIRECTIONS) {
    ACTIVE_RESULTS[d1] = Object.freeze({ state: STATES.ACTIVE, pattern: d1, suppressContextMenu: true });
    for (const d2 of DIRECTIONS) {
      if (d2 !== d1) {
        ACTIVE_RESULTS[d1 + d2] = Object.freeze({ state: STATES.ACTIVE, pattern: d1 + d2, suppressContextMenu: true });
      }
    }
  }

  function assertFinite(v, name) {
    if (typeof v !== "number" || !Number.isFinite(v)) throw new TypeError(`${name} must be a finite number`);
  }

  function cancellationThreshold(threshold) {
    assertFinite(threshold, "threshold");
    if (threshold <= 0) throw new RangeError("threshold must be greater than zero");
    return Math.ceil(threshold * 2 / 3);
  }

  class GestureEngine {
    constructor() {
      this._reset();
    }

    start(x, y, threshold = DEFAULT_THRESHOLD_PX) {
      assertFinite(x, "x");
      assertFinite(y, "y");
      this._turnThreshold = cancellationThreshold(threshold);
      this.state = STATES.PENDING;
      this._sx = this._ax = x;
      this._sy = this._ay = y;
      this._threshold = threshold;
      this._pattern = "";
      this._lastDir = "";
      return RES_PENDING;
    }

    move(x, y) {
      assertFinite(x, "x");
      assertFinite(y, "y");
      const st = this.state;
      if (st === STATES.IDLE) return RES_IDLE;
      if (st === STATES.CANCELLED) return RES_CANCELLED;

      if (st === STATES.PENDING) {
        const dx = x - this._sx, dy = y - this._sy;
        const ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy;
        if ((ax > ay ? ax : ay) < this._threshold) return RES_PENDING;
        const dir = ay >= ax ? (dy < 0 ? "U" : "D") : (dx < 0 ? "L" : "R");
        this._ax = x;
        this._ay = y;
        this._pattern = this._lastDir = dir;
        this.state = STATES.ACTIVE;
        return ACTIVE_RESULTS[dir];
      }

      const dx = x - this._ax, dy = y - this._ay;
      const ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy;
      if ((ax > ay ? ax : ay) < this._turnThreshold) return ACTIVE_RESULTS[this._pattern];

      const dir = ay >= ax ? (dy < 0 ? "U" : "D") : (dx < 0 ? "L" : "R");
      if (dir === this._lastDir) {
        this._ax = x;
        this._ay = y;
        return ACTIVE_RESULTS[this._pattern];
      }

      if (this._pattern.length < MAX_STEPS) {
        this._pattern += dir;
        this._lastDir = dir;
        this._ax = x;
        this._ay = y;
        return ACTIVE_RESULTS[this._pattern];
      }

      this.state = STATES.CANCELLED;
      this._pattern = "";
      return RES_CANCELLED;
    }

    finish() {
      const st = this.state;
      const pattern = st === STATES.ACTIVE ? this._pattern : "";
      const suppressContextMenu = st === STATES.ACTIVE || st === STATES.CANCELLED;
      this._reset();
      return { pattern, suppressContextMenu };
    }

    abort() {
      this._reset();
      return RES_IDLE;
    }

    _reset() {
      this.state = STATES.IDLE;
      this._sx = this._sy = this._ax = this._ay = 0;
      this._threshold = this._turnThreshold = 0;
      this._pattern = this._lastDir = "";
    }
  }

  return { DEFAULT_THRESHOLD_PX, DIRECTIONS, GestureEngine, MAX_STEPS, STATES, cancellationThreshold };
});
