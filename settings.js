"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  else if (root) root.ScrollGestureSettings = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const MIN_THRESHOLD = 10, MAX_THRESHOLD = 100, THRESHOLD_STEP = 5, DEFAULT_THRESHOLD = 30;
  const DEFAULT_SCROLL_MODE = "page";
  const DEFAULT_LANGUAGE = "en";

  const DIRECTION_ARROWS = Object.freeze({ U: "↑", D: "↓", L: "←", R: "→" });

  const GESTURE_SLOTS = Object.freeze([
    Object.freeze({ pattern: "U", label: "↑", group: "basic", defaultAction: "scroll-top" }),
    Object.freeze({ pattern: "D", label: "↓", group: "basic", defaultAction: "scroll-bottom" }),
    Object.freeze({ pattern: "L", label: "←", group: "basic", defaultAction: "history-back" }),
    Object.freeze({ pattern: "R", label: "→", group: "basic", defaultAction: "history-forward" }),
    Object.freeze({ pattern: "UD", label: "↑↓", group: "turn", defaultAction: "reload" }),
    Object.freeze({ pattern: "DU", label: "↓↑", group: "turn", defaultAction: "none" }),
    Object.freeze({ pattern: "DR", label: "↓→", group: "turn", defaultAction: "none" }),
    Object.freeze({ pattern: "DL", label: "↓←", group: "turn", defaultAction: "none" }),
    Object.freeze({ pattern: "UR", label: "↑→", group: "turn", defaultAction: "none" }),
    Object.freeze({ pattern: "UL", label: "↑←", group: "turn", defaultAction: "none" }),
  ]);

  const GESTURE_ACTIONS = Object.freeze([
    Object.freeze({ id: "none", group: "none" }),
    Object.freeze({ id: "scroll-top", group: "scroll" }),
    Object.freeze({ id: "scroll-bottom", group: "scroll" }),
    Object.freeze({ id: "history-back", group: "nav" }),
    Object.freeze({ id: "history-forward", group: "nav" }),
    Object.freeze({ id: "reload", group: "nav" }),
    Object.freeze({ id: "tab-close", group: "tab" }),
    Object.freeze({ id: "tab-new", group: "tab" }),
    Object.freeze({ id: "tab-prev", group: "tab" }),
    Object.freeze({ id: "tab-next", group: "tab" }),
    Object.freeze({ id: "tab-duplicate", group: "tab" }),
  ]);

  const I18N = Object.freeze({
    en: Object.freeze({
      pageTitle: "Scroll Gesture Settings",
      appTitle: "Scroll Gesture",
      masterToggleLabel: "Enable Scroll Gesture",
      tabListLabel: "Settings sections",
      tabGeneral: "General",
      tabGestures: "Gestures",
      sectionCurrentSite: "Current site",
      siteExcluded: "Disable on this site",
      siteChecking: "Checking current site...",
      siteHelpActive: (host) => `Applies only to ${host}. Only the domain is stored on this device.`,
      siteHelpUnavailable: "Site-specific exclusion is unavailable on this page.",
      excludedSitesTitle: "Excluded sites",
      excludedSitesAria: "Excluded sites list",
      removeExcludedAria: (host) => `Remove ${host} from excluded sites`,
      removedExcluded: (host) => `Removed ${host} from excluded sites.`,
      sectionBehavior: "Behavior",
      languageLabel: "Language",
      minDistanceLabel: "Minimum drag distance",
      minDistanceHint: "10–100px (5px steps)",
      scrollTargetLabel: "Scroll target",
      scrollModePage: "Entire page",
      scrollModeNearest: "Nearest scrollable container",
      scrollModeHint: "Falls back to the entire page if no inner container is found.",
      sectionZoom: "Zoom",
      ctrlWheelZoom: "Ctrl + wheel zoom",
      zoomHint: "Zooms the view without breaking layout. Use Ctrl+middle-click or Ctrl+0 to reset.",
      sectionVisuals: "Gesture visuals",
      showTrail: "Show drag trail",
      showBadge: "Show action and cancel badge",
      gestureIntro: "Assign an action to each right-click drag pattern.",
      resetGestures: "Reset defaults",
      sectionBasicGestures: "4 basic directions",
      sectionTurnGestures: "Turn gestures",
      statusLoadError: "Failed to load settings. Showing defaults.",
      statusSiteError: "Could not detect the current site. Site exclusion was not saved.",
      statusNotLoaded: "Could not read existing settings, so nothing was saved. Please reopen the popup.",
      statusInvalidDistance: "Enter a number between 10 and 100 in steps of 5px.",
      statusSaved: "Saved. Applied immediately to open tabs.",
      statusSaveError: "Failed to save. Previous settings were kept.",
      statusResetGestures: "Restored default gestures.",
      zoomResetHud: "100% · Default",
      badgeCancelled: "Cancelled",
      actionGroups: Object.freeze({ scroll: "Scroll", nav: "Navigation", tab: "Tabs" }),
      actions: Object.freeze({
        none: "Disabled",
        "scroll-top": "Scroll to top",
        "scroll-bottom": "Scroll to bottom",
        "history-back": "Go back",
        "history-forward": "Go forward",
        reload: "Reload",
        "tab-close": "Close tab",
        "tab-new": "New tab",
        "tab-prev": "Previous tab",
        "tab-next": "Next tab",
        "tab-duplicate": "Duplicate tab",
      }),
      slotNames: Object.freeze({
        U: "Up", D: "Down", L: "Left", R: "Right",
        UD: "Up then Down", DU: "Down then Up",
        DR: "Down then Right", DL: "Down then Left",
        UR: "Up then Right", UL: "Up then Left",
      }),
      gestureSelectAria: (name) => `${name} gesture action`,
    }),
    ko: Object.freeze({
      pageTitle: "스크롤 제스처 설정",
      appTitle: "스크롤 제스처",
      masterToggleLabel: "스크롤 제스처 사용",
      tabListLabel: "설정 분류",
      tabGeneral: "일반",
      tabGestures: "제스처",
      sectionCurrentSite: "현재 사이트",
      siteExcluded: "이 사이트에서는 사용하지 않기",
      siteChecking: "현재 사이트를 확인하는 중입니다.",
      siteHelpActive: (host) => `${host}에만 적용되며 도메인 주소만 이 기기에 저장합니다.`,
      siteHelpUnavailable: "이 페이지에서는 현재 사이트를 확인할 수 없어 사이트별 제외 설정을 사용할 수 없습니다.",
      excludedSitesTitle: "제외된 사이트",
      excludedSitesAria: "제외된 사이트 목록",
      removeExcludedAria: (host) => `${host} 제외 해제`,
      removedExcluded: (host) => `${host} 제외를 해제했습니다.`,
      sectionBehavior: "동작",
      languageLabel: "언어",
      minDistanceLabel: "최소 이동 거리",
      minDistanceHint: "10~100px (5px 단위)",
      scrollTargetLabel: "스크롤 대상",
      scrollModePage: "페이지 전체",
      scrollModeNearest: "가장 가까운 내부 스크롤 영역",
      scrollModeHint: "내부 영역이 없으면 페이지 전체를 스크롤합니다.",
      sectionZoom: "화면 확대 및 축소",
      ctrlWheelZoom: "Ctrl + 휠 확대/축소",
      zoomHint: "레이아웃을 유지한 채 화면을 확대하거나 축소합니다. Ctrl+휠 클릭 또는 Ctrl+0으로 원래 크기로 돌아갑니다.",
      sectionVisuals: "제스처 표시",
      showTrail: "이동 궤적 표시",
      showBadge: "동작 및 취소 배지 표시",
      gestureIntro: "우클릭 드래그 패턴별 동작을 지정합니다.",
      resetGestures: "기본값 복원",
      sectionBasicGestures: "기본 4방향",
      sectionTurnGestures: "꺾임 제스처",
      statusLoadError: "설정을 불러오지 못했습니다. 기본값을 표시합니다.",
      statusSiteError: "현재 사이트를 확인하지 못했습니다. 사이트별 설정은 저장하지 않습니다.",
      statusNotLoaded: "기존 설정을 읽지 못해 저장하지 않았습니다. 팝업을 다시 열어 주세요.",
      statusInvalidDistance: "10~100 사이의 5px 단위 숫자를 입력해 주세요.",
      statusSaved: "저장되었습니다. 열린 페이지에도 바로 적용됩니다.",
      statusSaveError: "저장하지 못했습니다. 기존 설정을 유지합니다.",
      statusResetGestures: "기본 제스처로 되돌렸습니다.",
      zoomResetHud: "100% · 기본",
      badgeCancelled: "취소됨",
      actionGroups: Object.freeze({ scroll: "스크롤", nav: "탐색", tab: "탭" }),
      actions: Object.freeze({
        none: "사용 안 함",
        "scroll-top": "맨 위로",
        "scroll-bottom": "맨 아래로",
        "history-back": "뒤로 가기",
        "history-forward": "앞으로 가기",
        reload: "새로고침",
        "tab-close": "현재 탭 닫기",
        "tab-new": "새 탭 열기",
        "tab-prev": "이전 탭",
        "tab-next": "다음 탭",
        "tab-duplicate": "탭 복제",
      }),
      slotNames: Object.freeze({
        U: "위로", D: "아래로", L: "왼쪽으로", R: "오른쪽으로",
        UD: "위 → 아래", DU: "아래 → 위",
        DR: "아래 → 오른쪽", DL: "아래 → 왼쪽",
        UR: "위 → 오른쪽", UL: "위 → 왼쪽",
      }),
      gestureSelectAria: (name) => `${name} 제스처 동작`,
    }),
  });

  const VALID_ACTION_SET = new Set(GESTURE_ACTIONS.map((a) => a.id));
  const BACKGROUND_ACTION_SET = new Set(
    GESTURE_ACTIONS.filter((a) => a.group === "nav" || a.group === "tab").map((a) => a.id)
  );
  const DEFAULT_GESTURES = Object.freeze(
    Object.fromEntries(GESTURE_SLOTS.map((s) => [s.pattern, s.defaultAction]))
  );

  const STORAGE_KEYS = Object.freeze({
    threshold: "threshold",
    enabled: "enabled",
    excludedHostnames: "excludedHostnames",
    scrollMode: "scrollMode",
    showTrail: "showTrail",
    showBadge: "showBadge",
    ctrlWheelZoom: "ctrlWheelZoom",
    gestures: "gestures",
    language: "language",
  });
  const DEFAULT_SETTINGS = Object.freeze({
    threshold: DEFAULT_THRESHOLD,
    enabled: true,
    excludedHostnames: Object.freeze([]),
    scrollMode: DEFAULT_SCROLL_MODE,
    showTrail: true,
    showBadge: true,
    ctrlWheelZoom: true,
    gestures: DEFAULT_GESTURES,
    language: DEFAULT_LANGUAGE,
  });

  const isValidThreshold = (v) =>
    Number.isInteger(v) && v >= MIN_THRESHOLD && v <= MAX_THRESHOLD && v % THRESHOLD_STEP === 0;

  const isValidScrollMode = (v) => v === "page" || v === "nearest";
  const isValidAction = (v) => typeof v === "string" && VALID_ACTION_SET.has(v);
  const isValidLanguage = (v) => v === "en" || v === "ko";
  const getStrings = (lang) => (lang === "ko" ? I18N.ko : I18N.en);

  function formatPattern(pattern) {
    if (typeof pattern !== "string" || !pattern) return "";
    let out = "";
    for (let i = 0; i < pattern.length; i += 1) {
      out += DIRECTION_ARROWS[pattern[i]] || "";
    }
    return out;
  }

  function normalizeHostname(value) {
    if (typeof value !== "string") return null;
    const h = value.trim().toLowerCase();
    return h && h.length <= 253 && !/[\s/?#\\]/.test(h) ? h : null;
  }

  function normalizeExcludedHostnames(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    for (let i = 0; i < value.length; i += 1) {
      const h = normalizeHostname(value[i]);
      if (h) seen.add(h);
    }
    return [...seen];
  }

  function normalizeGestures(value) {
    const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const out = {};
    for (let i = 0; i < GESTURE_SLOTS.length; i += 1) {
      const { pattern, defaultAction } = GESTURE_SLOTS[i];
      out[pattern] = isValidAction(src[pattern]) ? src[pattern] : defaultAction;
    }
    return out;
  }

  function normalizeSettings(values) {
    const s = values && typeof values === "object" ? values : {};
    return {
      threshold: isValidThreshold(s.threshold) ? s.threshold : DEFAULT_THRESHOLD,
      enabled: s.enabled !== false,
      excludedHostnames: normalizeExcludedHostnames(s.excludedHostnames),
      scrollMode: isValidScrollMode(s.scrollMode) ? s.scrollMode : DEFAULT_SCROLL_MODE,
      showTrail: s.showTrail !== false,
      showBadge: s.showBadge !== false,
      ctrlWheelZoom: s.ctrlWheelZoom !== false,
      gestures: normalizeGestures(s.gestures),
      language: isValidLanguage(s.language) ? s.language : DEFAULT_LANGUAGE,
    };
  }

  function hasExactTwoKeys(msg) {
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return false;
    let n = 0;
    for (const k in msg) {
      if (Object.prototype.hasOwnProperty.call(msg, k) && ++n > 2) return false;
    }
    return n === 2;
  }

  function isScrollMessage(msg) {
    return hasExactTwoKeys(msg) && msg.type === "scroll" && (msg.direction === "up" || msg.direction === "down");
  }

  function isZoomMessage(msg) {
    return hasExactTwoKeys(msg) && msg.type === "zoom"
      && (msg.action === "in" || msg.action === "out" || msg.action === "reset");
  }

  function isActionMessage(msg) {
    return hasExactTwoKeys(msg) && msg.type === "gesture-action"
      && typeof msg.action === "string" && BACKGROUND_ACTION_SET.has(msg.action);
  }

  return Object.freeze({
    DEFAULT_GESTURES, DEFAULT_LANGUAGE, DEFAULT_SCROLL_MODE, DEFAULT_SETTINGS, DEFAULT_THRESHOLD,
    GESTURE_ACTIONS, GESTURE_SLOTS, I18N, MAX_THRESHOLD, MIN_THRESHOLD, STORAGE_KEYS, THRESHOLD_STEP,
    createDefaultSettings: () => normalizeSettings(DEFAULT_SETTINGS),
    formatPattern, getStrings, isActionMessage, isScrollMessage, isValidAction, isValidLanguage,
    isValidScrollMode, isValidThreshold, isZoomMessage, normalizeExcludedHostnames, normalizeGestures,
    normalizeHostname, normalizeSettings,
  });
});
