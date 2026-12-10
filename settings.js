"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  else if (root) root.ScrollGestureSettings = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const MIN_THRESHOLD = 10, MAX_THRESHOLD = 100, THRESHOLD_STEP = 5, DEFAULT_THRESHOLD = 30;
  const DEFAULT_SCROLL_MODE = "page";
  const FALLBACK_LANGUAGE = "en";
  const DEFAULT_LANGUAGE = "auto";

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
      languageAuto: "Auto (browser)",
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
      languageAuto: "자동 (브라우저)",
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
    ja: Object.freeze({
      pageTitle: "Scroll Gesture 設定",
      appTitle: "Scroll Gesture",
      masterToggleLabel: "Scroll Gesture を有効にする",
      tabListLabel: "設定セクション",
      tabGeneral: "一般",
      tabGestures: "ジェスチャー",
      sectionCurrentSite: "現在のサイト",
      siteExcluded: "このサイトでは無効にする",
      siteChecking: "現在のサイトを確認しています...",
      siteHelpActive: (host) => `${host} にのみ適用され、ドメイン名のみがこの端末に保存されます。`,
      siteHelpUnavailable: "このページではサイト別の除外設定を利用できません。",
      excludedSitesTitle: "除外されたサイト",
      excludedSitesAria: "除外されたサイト一覧",
      removeExcludedAria: (host) => `${host} の除外を解除`,
      removedExcluded: (host) => `${host} の除外を解除しました。`,
      sectionBehavior: "動作",
      languageLabel: "言語",
      languageAuto: "自動（ブラウザ）",
      minDistanceLabel: "最小ドラッグ距離",
      minDistanceHint: "10〜100px（5px単位）",
      scrollTargetLabel: "スクロール対象",
      scrollModePage: "ページ全体",
      scrollModeNearest: "最も近いスクロール領域",
      scrollModeHint: "内部領域が見つからない場合はページ全体をスクロールします。",
      sectionZoom: "ズーム",
      ctrlWheelZoom: "Ctrl + ホイールでズーム",
      zoomHint: "レイアウトを崩さずに拡大・縮小します。Ctrl+中クリックまたは Ctrl+0 でリセットします。",
      sectionVisuals: "ジェスチャー表示",
      showTrail: "ドラッグ軌跡を表示",
      showBadge: "操作・キャンセルバッジを表示",
      gestureIntro: "右クリックドラッグのパターンごとに動作を割り当てます。",
      resetGestures: "初期設定に戻す",
      sectionBasicGestures: "基本4方向",
      sectionTurnGestures: "折り返しジェスチャー",
      statusLoadError: "設定を読み込めませんでした。初期値を表示しています。",
      statusSiteError: "現在のサイトを取得できませんでした。サイト除外は保存されませんでした。",
      statusNotLoaded: "既存の設定を読み込めなかったため保存できませんでした。ポップアップを開き直してください。",
      statusInvalidDistance: "10〜100の5px単位の数値を入力してください。",
      statusSaved: "保存しました。開いているタブにもすぐ反映されます。",
      statusSaveError: "保存に失敗しました。以前の設定を維持します。",
      statusResetGestures: "ジェスチャーを初期設定に戻しました。",
      zoomResetHud: "100% · 標準",
      badgeCancelled: "キャンセル",
      actionGroups: Object.freeze({ scroll: "スクロール", nav: "ナビゲーション", tab: "タブ" }),
      actions: Object.freeze({
        none: "無効",
        "scroll-top": "先頭へスクロール",
        "scroll-bottom": "末尾へスクロール",
        "history-back": "戻る",
        "history-forward": "進む",
        reload: "再読み込み",
        "tab-close": "タブを閉じる",
        "tab-new": "新しいタブ",
        "tab-prev": "前のタブ",
        "tab-next": "次のタブ",
        "tab-duplicate": "タブを複製",
      }),
      slotNames: Object.freeze({
        U: "上", D: "下", L: "左", R: "右",
        UD: "上 → 下", DU: "下 → 上",
        DR: "下 → 右", DL: "下 → 左",
        UR: "上 → 右", UL: "上 → 左",
      }),
      gestureSelectAria: (name) => `${name} ジェスチャーの動作`,
    }),
    "zh-CN": Object.freeze({
      pageTitle: "Scroll Gesture 设置",
      appTitle: "Scroll Gesture",
      masterToggleLabel: "启用 Scroll Gesture",
      tabListLabel: "设置分区",
      tabGeneral: "常规",
      tabGestures: "手势",
      sectionCurrentSite: "当前网站",
      siteExcluded: "在此网站禁用",
      siteChecking: "正在检测当前网站...",
      siteHelpActive: (host) => `仅对 ${host} 生效，仅在本地保存域名。`,
      siteHelpUnavailable: "此页面不支持按网站禁用。",
      excludedSitesTitle: "已排除的网站",
      excludedSitesAria: "已排除的网站列表",
      removeExcludedAria: (host) => `取消排除 ${host}`,
      removedExcluded: (host) => `已将 ${host} 移出排除列表。`,
      sectionBehavior: "行为",
      languageLabel: "语言",
      languageAuto: "自动（浏览器）",
      minDistanceLabel: "最小拖动距离",
      minDistanceHint: "10–100px（步长 5px）",
      scrollTargetLabel: "滚动目标",
      scrollModePage: "整个页面",
      scrollModeNearest: "最近的可滚动区域",
      scrollModeHint: "若未找到内部滚动区域，则滚动整个页面。",
      sectionZoom: "缩放",
      ctrlWheelZoom: "Ctrl + 滚轮缩放",
      zoomHint: "保持页面布局缩放视图。按 Ctrl+中键 或 Ctrl+0 重置为 100%。",
      sectionVisuals: "手势视觉反馈",
      showTrail: "显示拖动轨迹",
      showBadge: "显示操作与取消徽章",
      gestureIntro: "为每个右键拖动轨迹分配操作。",
      resetGestures: "恢复默认",
      sectionBasicGestures: "基础 4 方向",
      sectionTurnGestures: "折返手势",
      statusLoadError: "无法加载设置，已显示默认值。",
      statusSiteError: "无法识别当前网站，未保存网站排除设置。",
      statusNotLoaded: "未能读取现有设置，因此未保存。请重新打开弹窗。",
      statusInvalidDistance: "请输入 10 到 100 之间且为 5px 倍数的数字。",
      statusSaved: "已保存，并立即应用到已打开的标签页。",
      statusSaveError: "保存失败，已保留原有设置。",
      statusResetGestures: "已恢复默认手势。",
      zoomResetHud: "100% · 默认",
      badgeCancelled: "已取消",
      actionGroups: Object.freeze({ scroll: "滚动", nav: "导航", tab: "标签页" }),
      actions: Object.freeze({
        none: "禁用",
        "scroll-top": "滚动到顶部",
        "scroll-bottom": "滚动到底部",
        "history-back": "后退",
        "history-forward": "前进",
        reload: "刷新",
        "tab-close": "关闭标签页",
        "tab-new": "新建标签页",
        "tab-prev": "上一个标签页",
        "tab-next": "下一个标签页",
        "tab-duplicate": "复制标签页",
      }),
      slotNames: Object.freeze({
        U: "上", D: "下", L: "左", R: "右",
        UD: "上 → 下", DU: "下 → 上",
        DR: "下 → 右", DL: "下 → 左",
        UR: "上 → 右", UL: "上 → 左",
      }),
      gestureSelectAria: (name) => `${name} 手势操作`,
    }),
    es: Object.freeze({
      pageTitle: "Configuración de Scroll Gesture",
      appTitle: "Scroll Gesture",
      masterToggleLabel: "Activar Scroll Gesture",
      tabListLabel: "Secciones de configuración",
      tabGeneral: "General",
      tabGestures: "Gestos",
      sectionCurrentSite: "Sitio actual",
      siteExcluded: "Desactivar en este sitio",
      siteChecking: "Comprobando sitio actual...",
      siteHelpActive: (host) => `Solo se aplica a ${host}. Solo se guarda el dominio en este dispositivo.`,
      siteHelpUnavailable: "La exclusión por sitio no está disponible en esta página.",
      excludedSitesTitle: "Sitios excluidos",
      excludedSitesAria: "Lista de sitios excluidos",
      removeExcludedAria: (host) => `Quitar ${host} de sitios excluidos`,
      removedExcluded: (host) => `Se quitó ${host} de sitios excluidos.`,
      sectionBehavior: "Comportamiento",
      languageLabel: "Idioma",
      languageAuto: "Automático (navegador)",
      minDistanceLabel: "Distancia mínima",
      minDistanceHint: "10–100px (pasos de 5px)",
      scrollTargetLabel: "Objetivo de desplazamiento",
      scrollModePage: "Página completa",
      scrollModeNearest: "Contenedor desplazable más cercano",
      scrollModeHint: "Usa la página completa si no se encuentra un contenedor interno.",
      sectionZoom: "Zoom",
      ctrlWheelZoom: "Zoom con Ctrl + rueda",
      zoomHint: "Amplía o reduce sin romper el diseño. Usa Ctrl+clic central o Ctrl+0 para restablecer.",
      sectionVisuals: "Indicadores visuales",
      showTrail: "Mostrar trazo de arrastre",
      showBadge: "Mostrar insignia de acción y cancelación",
      gestureIntro: "Asigna una acción a cada patrón de arrastre con clic derecho.",
      resetGestures: "Restablecer",
      sectionBasicGestures: "4 direcciones básicas",
      sectionTurnGestures: "Gestos con giro",
      statusLoadError: "No se pudo cargar la configuración. Se muestran los valores predeterminados.",
      statusSiteError: "No se detectó el sitio actual. No se guardó la exclusión.",
      statusNotLoaded: "No se pudo leer la configuración actual. Vuelve a abrir el panel.",
      statusInvalidDistance: "Introduce un número entre 10 y 100 en pasos de 5px.",
      statusSaved: "Guardado. Aplicado al instante en las pestañas abiertas.",
      statusSaveError: "Error al guardar. Se mantuvo la configuración anterior.",
      statusResetGestures: "Gestos predeterminados restablecidos.",
      zoomResetHud: "100% · Predeterminado",
      badgeCancelled: "Cancelado",
      actionGroups: Object.freeze({ scroll: "Desplazamiento", nav: "Navegación", tab: "Pestañas" }),
      actions: Object.freeze({
        none: "Desactivado",
        "scroll-top": "Ir arriba",
        "scroll-bottom": "Ir abajo",
        "history-back": "Atrás",
        "history-forward": "Adelante",
        reload: "Recargar",
        "tab-close": "Cerrar pestaña",
        "tab-new": "Nueva pestaña",
        "tab-prev": "Pestaña anterior",
        "tab-next": "Pestaña siguiente",
        "tab-duplicate": "Duplicar pestaña",
      }),
      slotNames: Object.freeze({
        U: "Arriba", D: "Abajo", L: "Izquierda", R: "Derecha",
        UD: "Arriba y abajo", DU: "Abajo y arriba",
        DR: "Abajo y derecha", DL: "Abajo e izquierda",
        UR: "Arriba y derecha", UL: "Arriba e izquierda",
      }),
      gestureSelectAria: (name) => `Acción del gesto ${name}`,
    }),
    de: Object.freeze({
      pageTitle: "Scroll Gesture Einstellungen",
      appTitle: "Scroll Gesture",
      masterToggleLabel: "Scroll Gesture aktivieren",
      tabListLabel: "Einstellungsbereiche",
      tabGeneral: "Allgemein",
      tabGestures: "Gesten",
      sectionCurrentSite: "Aktuelle Website",
      siteExcluded: "Auf dieser Website deaktivieren",
      siteChecking: "Aktuelle Website wird geprüft...",
      siteHelpActive: (host) => `Gilt nur für ${host}. Es wird nur die Domain lokal gespeichert.`,
      siteHelpUnavailable: "Website-Ausnahmen sind auf dieser Seite nicht verfügbar.",
      excludedSitesTitle: "Ausgeschlossene Websites",
      excludedSitesAria: "Liste ausgeschlossener Websites",
      removeExcludedAria: (host) => `${host} aus Ausnahmen entfernen`,
      removedExcluded: (host) => `${host} wurde aus den Ausnahmen entfernt.`,
      sectionBehavior: "Verhalten",
      languageLabel: "Sprache",
      languageAuto: "Automatisch (Browser)",
      minDistanceLabel: "Mindest-Ziehabstand",
      minDistanceHint: "10–100px (5px-Schritte)",
      scrollTargetLabel: "Scroll-Ziel",
      scrollModePage: "Gesamte Seite",
      scrollModeNearest: "Nächster scrollbarer Bereich",
      scrollModeHint: "Scrollt die gesamte Seite, wenn kein innerer Bereich gefunden wird.",
      sectionZoom: "Zoom",
      ctrlWheelZoom: "Strg + Mausrad-Zoom",
      zoomHint: "Zoomt ohne Layout-Umbruch. Strg+Mittelklick oder Strg+0 setzt auf 100% zurück.",
      sectionVisuals: "Gesten-Anzeige",
      showTrail: "Ziehspur anzeigen",
      showBadge: "Aktions- und Abbruch-Badge anzeigen",
      gestureIntro: "Weise jedem Rechtsklick-Ziehmuster eine Aktion zu.",
      resetGestures: "Zurücksetzen",
      sectionBasicGestures: "4 Grundrichtungen",
      sectionTurnGestures: "Richtungswechsel",
      statusLoadError: "Einstellungen konnten nicht geladen werden. Standardwerte werden angezeigt.",
      statusSiteError: "Aktuelle Website nicht erkannt. Ausnahme wurde nicht gespeichert.",
      statusNotLoaded: "Vorhandene Einstellungen konnten nicht gelesen werden. Bitte Popup neu öffnen.",
      statusInvalidDistance: "Gib eine Zahl zwischen 10 und 100 in 5px-Schritten ein.",
      statusSaved: "Gespeichert. Sofort in offenen Tabs aktiv.",
      statusSaveError: "Speichern fehlgeschlagen. Vorherige Einstellungen bleiben erhalten.",
      statusResetGestures: "Standardgesten wiederhergestellt.",
      zoomResetHud: "100% · Standard",
      badgeCancelled: "Abgebrochen",
      actionGroups: Object.freeze({ scroll: "Scrollen", nav: "Navigation", tab: "Tabs" }),
      actions: Object.freeze({
        none: "Deaktiviert",
        "scroll-top": "Nach oben",
        "scroll-bottom": "Nach unten",
        "history-back": "Zurück",
        "history-forward": "Vorwärts",
        reload: "Neu laden",
        "tab-close": "Tab schließen",
        "tab-new": "Neuer Tab",
        "tab-prev": "Vorheriger Tab",
        "tab-next": "Nächster Tab",
        "tab-duplicate": "Tab duplizieren",
      }),
      slotNames: Object.freeze({
        U: "Hoch", D: "Runter", L: "Links", R: "Rechts",
        UD: "Hoch → Runter", DU: "Runter → Hoch",
        DR: "Runter → Rechts", DL: "Runter → Links",
        UR: "Hoch → Rechts", UL: "Hoch → Links",
      }),
      gestureSelectAria: (name) => `Aktion für Geste ${name}`,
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
  const SUPPORTED_LANGUAGES = Object.freeze(Object.keys(I18N));
  const isSpecificLanguage = (v) => typeof v === "string" && Object.prototype.hasOwnProperty.call(I18N, v);
  const isValidLanguage = (v) => v === "auto" || isSpecificLanguage(v);

  function matchLocaleTag(tag) {
    if (typeof tag !== "string") return null;
    const norm = tag.trim().toLowerCase().replace(/_/g, "-");
    if (!norm) return null;
    if (norm === "zh" || norm === "zh-cn" || norm === "zh-sg" || norm.startsWith("zh-hans")) return "zh-CN";
    const primary = norm.split("-")[0];
    if (primary === "ko" || primary === "ja" || primary === "es" || primary === "de" || primary === "en") {
      return primary;
    }
    return null;
  }

  function detectBrowserLanguage(candidates) {
    let list = candidates;
    if (!Array.isArray(list)) {
      list = [];
      if (typeof chrome !== "undefined" && chrome && chrome.i18n && typeof chrome.i18n.getUILanguage === "function") {
        try { list.push(chrome.i18n.getUILanguage()); } catch (_e) { /* ignore */ }
      }
      if (typeof navigator !== "undefined" && navigator) {
        if (Array.isArray(navigator.languages)) list.push(...navigator.languages);
        if (typeof navigator.language === "string") list.push(navigator.language);
      }
    }
    for (let i = 0; i < list.length; i += 1) {
      const matched = matchLocaleTag(list[i]);
      if (matched) return matched;
    }
    return FALLBACK_LANGUAGE;
  }

  const resolveLanguage = (lang, browserLanguages) =>
    isSpecificLanguage(lang) ? lang : detectBrowserLanguage(browserLanguages);

  const getStrings = (lang, browserLanguages) => I18N[resolveLanguage(lang, browserLanguages)];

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
    FALLBACK_LANGUAGE, GESTURE_ACTIONS, GESTURE_SLOTS, I18N, MAX_THRESHOLD, MIN_THRESHOLD,
    STORAGE_KEYS, SUPPORTED_LANGUAGES, THRESHOLD_STEP,
    createDefaultSettings: () => normalizeSettings(DEFAULT_SETTINGS),
    detectBrowserLanguage, formatPattern, getStrings, isActionMessage, isScrollMessage, isValidAction,
    isValidLanguage, isValidScrollMode, isValidThreshold, isZoomMessage, normalizeExcludedHostnames,
    normalizeGestures, normalizeHostname, normalizeSettings, resolveLanguage,
  });
});
