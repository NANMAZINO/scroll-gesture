(function () {
  "use strict";

  const {
    DEFAULT_GESTURES, DEFAULT_LANGUAGE, DEFAULT_SETTINGS, GESTURE_ACTIONS, GESTURE_SLOTS,
    STORAGE_KEYS, createDefaultSettings, getStrings, isValidLanguage, isValidThreshold,
    normalizeHostname, normalizeSettings,
  } = globalThis.ScrollGestureSettings;

  const $ = (id) => document.getElementById(id);
  const form = $("settings-form"), enabledInput = $("enabled"), siteExcludedInput = $("site-excluded");
  const siteHelp = $("site-help"), excludedSection = $("excluded-sites-section"), excludedList = $("excluded-sites-list");
  const languageInput = $("language");
  const distanceInput = $("min-distance"), scrollModeInput = $("scroll-mode");
  const ctrlWheelZoomInput = $("ctrl-wheel-zoom");
  const showTrailInput = $("show-trail"), showBadgeInput = $("show-badge"), status = $("status");
  const tabGeneral = $("tab-general"), tabGestures = $("tab-gestures");
  const panelGeneral = $("panel-general"), panelGestures = $("panel-gestures");
  const basicList = $("gesture-list-basic"), turnList = $("gesture-list-turn");
  const resetGesturesButton = $("reset-gestures");

  const ACTION_GROUP_KEYS = ["scroll", "nav", "tab"];

  const gestureSelects = new Map();
  let settings = createDefaultSettings(), currentSite = null, settingsLoaded = false;
  let isSaving = false, pendingSave = null;
  let activeLang = DEFAULT_LANGUAGE, renderedLang = DEFAULT_LANGUAGE;

  const t = () => getStrings(activeLang);

  const setStatus = (msg, state) => {
    status.textContent = msg;
    if (state) status.dataset.state = state; else delete status.dataset.state;
  };

  const setFormEnabled = (on) => {
    for (const el of form.elements) {
      if (el === tabGeneral || el === tabGestures) continue;
      el.disabled = !on;
    }
    if (on) siteExcludedInput.disabled = currentSite === null;
  };

  function setDistanceInvalid(invalid) {
    if (invalid) {
      distanceInput.setAttribute("aria-invalid", "true");
      distanceInput.setAttribute("aria-describedby", "distance-help status");
    } else {
      distanceInput.removeAttribute("aria-invalid");
      distanceInput.setAttribute("aria-describedby", "distance-help");
    }
  }

  function setActiveTab(tab, focus = false) {
    if (!tabGeneral || !tabGestures || !panelGeneral || !panelGestures) return;
    const isGestures = tab === "gestures";
    tabGeneral.setAttribute("aria-selected", String(!isGestures));
    tabGeneral.setAttribute("tabindex", isGestures ? "-1" : "0");
    tabGestures.setAttribute("aria-selected", String(isGestures));
    tabGestures.setAttribute("tabindex", isGestures ? "0" : "-1");
    panelGeneral.hidden = isGestures;
    panelGestures.hidden = !isGestures;
    if (focus) {
      const target = isGestures ? tabGestures : tabGeneral;
      if (typeof target.focus === "function") target.focus();
    }
  }

  function handleTabKeyDown(event) {
    const key = event.key;
    if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      const next = event.currentTarget === tabGeneral ? "gestures" : "general";
      setActiveTab(next, true);
    } else if (key === "Home") {
      event.preventDefault();
      setActiveTab("general", true);
    } else if (key === "End") {
      event.preventDefault();
      setActiveTab("gestures", true);
    }
  }

  function updateSelectAssigned(select) {
    if (select && select.dataset) {
      select.dataset.assigned = select.value !== "none" ? "true" : "false";
    }
  }

  function populateActionOptions(select, str) {
    const prev = select.value;
    if (typeof select.replaceChildren === "function") select.replaceChildren();
    else select.textContent = "";

    const noneOpt = document.createElement("option");
    noneOpt.value = "none";
    noneOpt.textContent = str.actions.none;
    select.appendChild(noneOpt);

    for (const group of ACTION_GROUP_KEYS) {
      const og = document.createElement("optgroup");
      og.label = str.actionGroups[group];
      for (const action of GESTURE_ACTIONS) {
        if (action.group !== group) continue;
        const opt = document.createElement("option");
        opt.value = action.id;
        opt.textContent = str.actions[action.id];
        og.appendChild(opt);
      }
      select.appendChild(og);
    }
    if (prev) select.value = prev;
  }

  function buildGestureLists() {
    if (!basicList || !turnList || typeof document.createElement !== "function") return;
    const str = t();
    for (const slot of GESTURE_SLOTS) {
      const container = slot.group === "basic" ? basicList : turnList;
      const row = document.createElement("label");
      row.className = "gesture-row";
      const selectId = `gesture-${slot.pattern}`;
      row.setAttribute("for", selectId);

      const badge = document.createElement("span");
      badge.className = "gesture-pattern";
      badge.textContent = slot.label;
      badge.setAttribute("aria-hidden", "true");

      const select = document.createElement("select");
      select.id = selectId;
      select.name = selectId;
      select.className = "gesture-select";
      select.setAttribute("aria-label", str.gestureSelectAria(str.slotNames[slot.pattern]));
      populateActionOptions(select, str);
      select.addEventListener("change", () => updateSelectAssigned(select));

      row.appendChild(badge);
      row.appendChild(select);
      container.appendChild(row);
      gestureSelects.set(slot.pattern, select);
    }
  }

  function applyLanguage(lang, syncDynamic = true) {
    activeLang = isValidLanguage(lang) ? lang : DEFAULT_LANGUAGE;
    if (activeLang !== renderedLang) {
      renderedLang = activeLang;
      const str = t();
      if (document.documentElement) document.documentElement.lang = activeLang;
      document.title = str.pageTitle;
      if (typeof document.querySelectorAll === "function") {
        for (const el of document.querySelectorAll("[data-i18n]")) {
          const key = el.getAttribute("data-i18n");
          if (typeof str[key] === "string") el.textContent = str[key];
        }
        for (const el of document.querySelectorAll("[data-i18n-aria]")) {
          const key = el.getAttribute("data-i18n-aria");
          if (typeof str[key] === "string") el.setAttribute("aria-label", str[key]);
        }
      }
      for (const slot of GESTURE_SLOTS) {
        const select = gestureSelects.get(slot.pattern);
        const slotName = str.slotNames[slot.pattern];
        if (select) {
          select.setAttribute("aria-label", str.gestureSelectAria(slotName));
          populateActionOptions(select, str);
        }
      }
    }
    if (syncDynamic) {
      renderSiteHelp();
      renderExcludedSites();
    }
  }

  function readGestureValues() {
    const out = { ...settings.gestures };
    for (const [pattern, select] of gestureSelects.entries()) {
      out[pattern] = select.value;
    }
    return out;
  }

  function renderGestures(gestures) {
    for (const [pattern, select] of gestureSelects.entries()) {
      select.value = gestures[pattern] || "none";
      updateSelectAssigned(select);
    }
  }

  const chromeCall = (fn) => new Promise((resolve, reject) => {
    try {
      fn((result) => chrome.runtime.lastError
        ? reject(new Error(chrome.runtime.lastError.message))
        : resolve(result));
    } catch (e) { reject(e); }
  });

  const saveItems = (items) => chromeCall((cb) => chrome.storage.local.set(items, cb));

  async function removeExcludedHostname(hostname) {
    if (!settingsLoaded) return;
    const next = settings.excludedHostnames.filter((h) => h !== hostname);
    try {
      await saveItems({ [STORAGE_KEYS.excludedHostnames]: next });
      settings = { ...settings, excludedHostnames: next };
      if (currentSite && currentSite.hostname === hostname) siteExcludedInput.checked = false;
      renderExcludedSites();
      setStatus(t().removedExcluded(hostname), "success");
    } catch (_e) {
      setStatus(t().statusSaveError, "error");
    }
  }

  function renderExcludedSites() {
    if (!excludedSection || !excludedList || typeof document.createElement !== "function") return;
    const str = t();
    excludedSection.hidden = settings.excludedHostnames.length === 0;
    if (typeof excludedList.replaceChildren === "function") excludedList.replaceChildren();
    else excludedList.textContent = "";

    for (const hostname of settings.excludedHostnames) {
      const li = document.createElement("li");
      li.className = "excluded-site-item";
      const name = document.createElement("span");
      name.className = "excluded-site-name";
      name.textContent = hostname;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "excluded-site-remove";
      btn.textContent = "×";
      btn.setAttribute("aria-label", str.removeExcludedAria(hostname));
      btn.addEventListener("click", () => removeExcludedHostname(hostname));
      li.appendChild(name);
      li.appendChild(btn);
      excludedList.appendChild(li);
    }
  }

  function renderSiteHelp() {
    const canEditSite = currentSite !== null;
    siteHelp.textContent = canEditSite
      ? t().siteHelpActive(currentSite.hostname)
      : t().siteHelpUnavailable;
  }

  function renderSettings() {
    applyLanguage(settings.language, false);
    if (languageInput) languageInput.value = settings.language;
    enabledInput.checked = settings.enabled;
    distanceInput.value = String(settings.threshold);
    scrollModeInput.value = settings.scrollMode;
    if (ctrlWheelZoomInput) ctrlWheelZoomInput.checked = settings.ctrlWheelZoom;
    showTrailInput.checked = settings.showTrail;
    showBadgeInput.checked = settings.showBadge;
    const canEditSite = currentSite !== null;
    siteExcludedInput.disabled = !canEditSite;
    siteExcludedInput.checked = canEditSite && settings.excludedHostnames.includes(currentSite.hostname);
    renderSiteHelp();
    renderExcludedSites();
    renderGestures(settings.gestures);
  }

  async function persistSettings({ validateDistance = false, focusInvalid = false, statusMessage = null } = {}) {
    if (!settingsLoaded) {
      return setStatus(t().statusNotLoaded, "error");
    }
    if (isSaving) {
      pendingSave = {
        validateDistance: validateDistance || Boolean(pendingSave && pendingSave.validateDistance),
        focusInvalid: focusInvalid || Boolean(pendingSave && pendingSave.focusInvalid),
        statusMessage: statusMessage || (pendingSave && pendingSave.statusMessage) || null,
      };
      return;
    }

    const raw = distanceInput.value.trim();
    const parsed = raw !== "" && isValidThreshold(Number(raw)) ? Number(raw) : null;
    if (parsed === null && validateDistance) {
      setDistanceInvalid(true);
      setActiveTab("general");
      setStatus(t().statusInvalidDistance, "error");
      if (focusInvalid && typeof distanceInput.focus === "function") distanceInput.focus();
      return;
    }

    const next = normalizeSettings({
      threshold: parsed !== null ? parsed : settings.threshold,
      enabled: enabledInput.checked,
      scrollMode: scrollModeInput.value,
      ctrlWheelZoom: ctrlWheelZoomInput ? ctrlWheelZoomInput.checked : settings.ctrlWheelZoom,
      showTrail: showTrailInput.checked,
      showBadge: showBadgeInput.checked,
      excludedHostnames: settings.excludedHostnames,
      gestures: readGestureValues(),
      language: languageInput ? languageInput.value : settings.language,
    });
    if (currentSite !== null) {
      const rest = settings.excludedHostnames.filter((h) => h !== currentSite.hostname);
      next.excludedHostnames = siteExcludedInput.checked ? [...rest, currentSite.hostname] : rest;
    }

    isSaving = true;
    try {
      await saveItems(next);
      settings = next;
      if (parsed !== null) setDistanceInvalid(false);
      applyLanguage(settings.language, false);
      renderSiteHelp();
      renderExcludedSites();
      if (parsed !== null) distanceInput.value = String(settings.threshold);
      setStatus(statusMessage || t().statusSaved, "success");
    } catch (_e) {
      setStatus(t().statusSaveError, "error");
    } finally {
      isSaving = false;
      if (pendingSave) {
        const queued = pendingSave;
        pendingSave = null;
        persistSettings(queued);
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    persistSettings({ validateDistance: true, focusInvalid: true });
  }

  function handleFormChange(event) {
    const target = event && event.target;
    if (target === languageInput) applyLanguage(languageInput.value);
    persistSettings({ validateDistance: target === distanceInput });
  }

  async function loadSettings() {
    let settingsError = false, siteError = false;
    try {
      settings = normalizeSettings(await chromeCall((cb) => chrome.storage.local.get(DEFAULT_SETTINGS, cb)));
      settingsLoaded = true;
    } catch (_e) {
      settings = createDefaultSettings();
      settingsError = true;
    }
    try {
      const res = await chromeCall((cb) => chrome.runtime.sendMessage({ type: "get-current-site" }, cb));
      const hostname = res && res.available === true ? normalizeHostname(res.hostname) : null;
      currentSite = hostname ? { hostname } : null;
    } catch (_e) {
      currentSite = null;
      siteError = true;
    }
    renderSettings();
    if (settingsError) setStatus(t().statusLoadError, "error");
    else if (siteError) setStatus(t().statusSiteError, "error");
    setFormEnabled(settingsLoaded);
  }

  buildGestureLists();
  if (tabGeneral && tabGestures) {
    tabGeneral.addEventListener("click", () => setActiveTab("general"));
    tabGestures.addEventListener("click", () => setActiveTab("gestures"));
    tabGeneral.addEventListener("keydown", handleTabKeyDown);
    tabGestures.addEventListener("keydown", handleTabKeyDown);
  }
  if (resetGesturesButton) {
    resetGesturesButton.addEventListener("click", () => {
      renderGestures(DEFAULT_GESTURES);
      persistSettings({ statusMessage: t().statusResetGestures });
    });
  }

  setFormEnabled(false);
  form.addEventListener("submit", handleSubmit);
  form.addEventListener("change", handleFormChange);
  distanceInput.addEventListener("input", () => {
    setDistanceInvalid(false);
    if (status.dataset.state === "success" || status.dataset.state === "error") setStatus("");
  });
  loadSettings();
})();
