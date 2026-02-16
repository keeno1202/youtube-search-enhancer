window.YTSE = window.YTSE || {};

window.YTSE.createDialog = function createDialog(handlers) {
  const DIALOG_ID = "ytse-dialog-overlay";

  // Prevent duplicate dialogs on extension reload
  const existing = document.getElementById(DIALOG_ID);
  if (existing) existing.remove();

  const VIEWS_PRESETS = [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057", min: "", max: "" },
    { value: "1000", label: "1,000\u56DE\u4EE5\u4E0A", min: "1000", max: "" },
    { value: "1man", label: "1\u4E07\u56DE\u4EE5\u4E0A", min: "10000", max: "" },
    { value: "5man", label: "5\u4E07\u56DE\u4EE5\u4E0A", min: "50000", max: "" },
    { value: "10man", label: "10\u4E07\u56DE\u4EE5\u4E0A", min: "100000", max: "" },
    { value: "50man", label: "50\u4E07\u56DE\u4EE5\u4E0A", min: "500000", max: "" },
    { value: "100man", label: "100\u4E07\u56DE\u4EE5\u4E0A", min: "1000000", max: "" },
    { value: "custom", label: "\u30AB\u30B9\u30BF\u30E0" }
  ];

  const DURATION_PRESETS = [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057", min: "", max: "" },
    { value: "short", label: "4\u5206\u672A\u6E80", min: "", max: "4" },
    { value: "medium", label: "4\u301C20\u5206", min: "4", max: "20" },
    { value: "long", label: "20\u301C60\u5206", min: "20", max: "60" },
    { value: "vlong", label: "60\u5206\u4EE5\u4E0A", min: "60", max: "" },
    { value: "custom", label: "\u30AB\u30B9\u30BF\u30E0" }
  ];

  const defaults = {
    enabled: true,
    autoApply: false,
    sort: { dateOrder: "none", viewOrder: "none", sortPriority: "views" },
    filters: Object.assign({}, window.YTSE.filterManager.DEFAULT_FILTERS),
    hideHomeShorts: false
  };

  // === Overlay & Panel ===
  const overlay = document.createElement("div");
  overlay.id = DIALOG_ID;
  overlay.className = "ytse-dialog-overlay";
  overlay.style.display = "none";

  const panel = document.createElement("section");
  panel.className = "ytse-dialog-panel";
  overlay.appendChild(panel);

  // === Header ===
  const head = document.createElement("header");
  head.className = "ytse-dialog-head";
  const title = document.createElement("h2");
  title.textContent = "YouTube Search Enhancer";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "\u9589\u3058\u308B";
  closeBtn.addEventListener("click", close);
  const headBtns = document.createElement("div");
  headBtns.className = "ytse-dialog-head-btns";
  const optionsBtn = document.createElement("button");
  optionsBtn.type = "button";
  optionsBtn.textContent = "\u8A2D\u5B9A";
  optionsBtn.addEventListener("click", () => handlers.onOpenOptions && handlers.onOpenOptions());
  headBtns.appendChild(optionsBtn);
  headBtns.appendChild(closeBtn);
  head.appendChild(title);
  head.appendChild(headBtns);
  panel.appendChild(head);

  // === Error ===
  const errorBox = document.createElement("p");
  errorBox.className = "ytse-error";
  panel.appendChild(errorBox);

  // === API Guide ===
  const apiGuide = document.createElement("div");
  apiGuide.className = "ytse-api-guide";
  apiGuide.style.display = "none";
  const guideText = document.createElement("p");
  guideText.textContent = "API\u30AD\u30FC\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
  const guideBtn = document.createElement("button");
  guideBtn.type = "button";
  guideBtn.textContent = "\u8A2D\u5B9A\u753B\u9762\u3092\u958B\u304F";
  guideBtn.addEventListener("click", () => handlers.onOpenOptions && handlers.onOpenOptions());
  apiGuide.appendChild(guideText);
  apiGuide.appendChild(guideBtn);
  panel.appendChild(apiGuide);

  // === Body ===
  const body = document.createElement("div");
  body.className = "ytse-dialog-body";
  panel.appendChild(body);

  // --- Helpers ---
  function makeSelect(labelText, options) {
    const field = document.createElement("div");
    field.className = "ytse-field";
    const label = document.createElement("label");
    label.className = "ytse-label";
    label.textContent = labelText;
    const select = document.createElement("select");
    options.forEach(function (o) {
      const op = document.createElement("option");
      op.value = o.value;
      op.textContent = o.label;
      select.appendChild(op);
    });
    field.appendChild(label);
    field.appendChild(select);
    return { field: field, select: select };
  }

  function makeSectionLabel(text) {
    const el = document.createElement("div");
    el.className = "ytse-section-label";
    el.textContent = text;
    return el;
  }

  function makeRow2(child1, child2) {
    const row = document.createElement("div");
    row.className = "ytse-row-2";
    row.appendChild(child1);
    row.appendChild(child2);
    return row;
  }

  function toCountValue(val, unit) {
    if (!val) return "";
    var n = Number(val);
    if (isNaN(n)) return val;
    if (unit === "man") return String(n * 10000);
    if (unit === "oku") return String(n * 100000000);
    return String(n);
  }

  // === Enabled Toggle ===
  const enabledToggle = window.YTSE.ui.createToggleSwitch("\u62E1\u5F35\u6A5F\u80FD\u3092\u6709\u52B9\u5316");
  body.appendChild(enabledToggle.root);

  // === Sort Section ===
  body.appendChild(makeSectionLabel("\u30BD\u30FC\u30C8"));

  const dateSort = makeSelect("\u6295\u7A3F\u65E5", [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057" },
    { value: "new", label: "\u65B0\u3057\u3044\u9806" },
    { value: "old", label: "\u53E4\u3044\u9806" }
  ]);
  const viewSort = makeSelect("\u518D\u751F\u6570", [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057" },
    { value: "high", label: "\u591A\u3044\u9806" },
    { value: "low", label: "\u5C11\u306A\u3044\u9806" }
  ]);
  body.appendChild(makeRow2(viewSort.field, dateSort.field));

  // === Sort Limitation Notice ===
  var sortNotice = document.createElement("p");
  sortNotice.className = "ytse-sort-notice";
  sortNotice.textContent = "\u203B \u53D6\u5F97\u6E08\u307F\u7D50\u679C\u5185\u3067\u306E\u4E26\u3073\u66FF\u3048\u3067\u3059";
  sortNotice.style.display = "none";
  body.appendChild(sortNotice);

  function updateSortNotice() {
    var needsNotice = viewSort.select.value === "low" || dateSort.select.value === "old";
    sortNotice.style.display = needsNotice ? "" : "none";
  }
  viewSort.select.addEventListener("change", updateSortNotice);
  dateSort.select.addEventListener("change", updateSortNotice);

  // === Sort Priority Toggle ===
  var sortPriority = "views";
  var priorityRow = document.createElement("div");
  priorityRow.className = "ytse-sort-priority";
  priorityRow.style.display = "none";
  var priorityBtn = document.createElement("button");
  priorityBtn.type = "button";
  priorityBtn.className = "ytse-priority-btn";
  function updatePriorityLabel() {
    priorityBtn.textContent = sortPriority === "views"
      ? "\u518D\u751F\u6570\u512A\u5148 \u2194 \u6295\u7A3F\u65E5\u512A\u5148"
      : "\u6295\u7A3F\u65E5\u512A\u5148 \u2194 \u518D\u751F\u6570\u512A\u5148";
    var bothActive = dateSort.select.value !== "none" && viewSort.select.value !== "none";
    viewSort.select.classList.toggle("ytse-sort-active", bothActive && sortPriority === "views");
    dateSort.select.classList.toggle("ytse-sort-active", bothActive && sortPriority === "date");
  }
  updatePriorityLabel();
  priorityBtn.addEventListener("click", function () {
    sortPriority = sortPriority === "views" ? "date" : "views";
    updatePriorityLabel();
  });
  priorityRow.appendChild(priorityBtn);
  body.appendChild(priorityRow);

  function updatePriorityVisibility() {
    var bothActive = dateSort.select.value !== "none" && viewSort.select.value !== "none";
    priorityRow.style.display = bothActive ? "" : "none";
    if (bothActive) {
      dateSort.select.blur();
      viewSort.select.blur();
    }
    updatePriorityLabel();
  }
  dateSort.select.addEventListener("change", updatePriorityVisibility);
  viewSort.select.addEventListener("change", updatePriorityVisibility);

  // === Filter Section ===
  body.appendChild(makeSectionLabel("\u30D5\u30A3\u30EB\u30BF\u30FC"));

  const uploadDate = makeSelect("\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u65E5", [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057" },
    { value: "today", label: "\u4ECA\u65E5" },
    { value: "thisWeek", label: "\u4ECA\u9031" },
    { value: "thisMonth", label: "\u4ECA\u6708" },
    { value: "thisYear", label: "\u4ECA\u5E74" },
    { value: "within1w", label: "1\u9031\u9593\u4EE5\u5185" },
    { value: "within1m", label: "1\u30F6\u6708\u4EE5\u5185" },
    { value: "within3m", label: "3\u30F6\u6708\u4EE5\u5185" },
    { value: "within6m", label: "\u534A\u5E74\u4EE5\u5185" },
    { value: "within1y", label: "1\u5E74\u4EE5\u5185" },
    { value: "custom", label: "\u30AB\u30B9\u30BF\u30E0" }
  ]);

  const dateCustom = document.createElement("div");
  dateCustom.className = "ytse-custom-range";
  const dateRow = document.createElement("div");
  dateRow.className = "ytse-range-row";
  const dateFromInput = document.createElement("input");
  dateFromInput.type = "date";
  dateFromInput.className = "ytse-date-input";
  const dateSep = document.createElement("span");
  dateSep.className = "ytse-range-sep";
  dateSep.textContent = "\u301C";
  const dateToInput = document.createElement("input");
  dateToInput.type = "date";
  dateToInput.className = "ytse-date-input";
  dateRow.appendChild(dateFromInput);
  dateRow.appendChild(dateSep);
  dateRow.appendChild(dateToInput);
  dateCustom.appendChild(dateRow);

  uploadDate.select.addEventListener("change", function () {
    dateCustom.classList.toggle("ytse-visible", uploadDate.select.value === "custom");
  });
  uploadDate.field.appendChild(dateCustom);

  const videoType = makeSelect("\u52D5\u753B\u30BF\u30A4\u30D7", [
    { value: "all", label: "\u3059\u3079\u3066" },
    { value: "shorts", label: "\u30B7\u30E7\u30FC\u30C8\u52D5\u753B" },
    { value: "regular", label: "\u6A2A\u52D5\u753B\uFF08\u901A\u5E38\u52D5\u753B\uFF09" }
  ]);
  body.appendChild(makeRow2(uploadDate.field, videoType.field));

  // --- Views Preset ---
  const viewsField = document.createElement("div");
  viewsField.className = "ytse-field";
  const viewsLabel = document.createElement("label");
  viewsLabel.className = "ytse-label";
  viewsLabel.textContent = "\u518D\u751F\u6570\u30D5\u30A3\u30EB\u30BF\u30FC";
  const viewsPresetSelect = document.createElement("select");
  VIEWS_PRESETS.forEach(function (p) {
    const op = document.createElement("option");
    op.value = p.value;
    op.textContent = p.label;
    viewsPresetSelect.appendChild(op);
  });

  const viewsSlider = window.YTSE.ui.createDualSlider({
    label: "\u518D\u751F\u6570",
    min: 0, max: 2000000, step: 1000, unit: "\u56DE", scale: "log"
  });
  const viewsCustom = document.createElement("div");
  viewsCustom.className = "ytse-custom-range";
  viewsCustom.appendChild(viewsSlider.root);

  viewsPresetSelect.addEventListener("change", function () {
    viewsCustom.classList.toggle("ytse-visible", viewsPresetSelect.value === "custom");
  });

  viewsField.appendChild(viewsLabel);
  viewsField.appendChild(viewsPresetSelect);
  viewsField.appendChild(viewsCustom);

  // --- Duration Preset ---
  const durationField = document.createElement("div");
  durationField.className = "ytse-field";
  const durationLabel = document.createElement("label");
  durationLabel.className = "ytse-label";
  durationLabel.textContent = "\u52D5\u753B\u306E\u9577\u3055";
  const durationPresetSelect = document.createElement("select");
  DURATION_PRESETS.forEach(function (p) {
    const op = document.createElement("option");
    op.value = p.value;
    op.textContent = p.label;
    durationPresetSelect.appendChild(op);
  });

  const durationSlider = window.YTSE.ui.createDualSlider({
    label: "\u52D5\u753B\u306E\u9577\u3055",
    min: 0, max: 180, step: 1, unit: "\u5206"
  });
  const durationCustom = document.createElement("div");
  durationCustom.className = "ytse-custom-range";
  durationCustom.appendChild(durationSlider.root);

  durationPresetSelect.addEventListener("change", function () {
    durationCustom.classList.toggle("ytse-visible", durationPresetSelect.value === "custom");
  });

  durationField.appendChild(durationLabel);
  durationField.appendChild(durationPresetSelect);
  durationField.appendChild(durationCustom);
  // --- Subscriber Preset ---
  const SUBSCRIBER_PRESETS = [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057", min: "", max: "" },
    { value: "1000", label: "1,000\u4EBA\u4EE5\u4E0A", min: "1000", max: "" },
    { value: "1man", label: "1\u4E07\u4EBA\u4EE5\u4E0A", min: "10000", max: "" },
    { value: "10man", label: "10\u4E07\u4EBA\u4EE5\u4E0A", min: "100000", max: "" },
    { value: "100man", label: "100\u4E07\u4EBA\u4EE5\u4E0A", min: "1000000", max: "" },
    { value: "custom", label: "\u30AB\u30B9\u30BF\u30E0" }
  ];

  const subscriberField = document.createElement("div");
  subscriberField.className = "ytse-field";
  const subscriberLabel = document.createElement("label");
  subscriberLabel.className = "ytse-label";
  subscriberLabel.textContent = "\u767B\u9332\u8005\u6570\u30D5\u30A3\u30EB\u30BF\u30FC";
  const subscriberPresetSelect = document.createElement("select");
  SUBSCRIBER_PRESETS.forEach(function (p) {
    const op = document.createElement("option");
    op.value = p.value;
    op.textContent = p.label;
    subscriberPresetSelect.appendChild(op);
  });

  const subscriberSlider = window.YTSE.ui.createDualSlider({
    label: "\u767B\u9332\u8005\u6570",
    min: 0, max: 2000000, step: 1000, unit: "\u4EBA", scale: "log"
  });
  const subscriberCustom = document.createElement("div");
  subscriberCustom.className = "ytse-custom-range";
  subscriberCustom.appendChild(subscriberSlider.root);

  subscriberPresetSelect.addEventListener("change", function () {
    subscriberCustom.classList.toggle("ytse-visible", subscriberPresetSelect.value === "custom");
  });

  subscriberField.appendChild(subscriberLabel);
  subscriberField.appendChild(subscriberPresetSelect);
  subscriberField.appendChild(subscriberCustom);

  // --- Exclude Keywords ---
  const excludeField = document.createElement("div");
  excludeField.className = "ytse-field";
  const excludeLabel = document.createElement("label");
  excludeLabel.className = "ytse-label";
  excludeLabel.textContent = "\u9664\u5916\u30AD\u30FC\u30EF\u30FC\u30C9\uFF08\u30B9\u30DA\u30FC\u30B9\u533A\u5207\u308A\uFF09";
  const excludeInput = document.createElement("input");
  excludeInput.type = "text";
  excludeInput.placeholder = "\u4F8B: \u5207\u308A\u629C\u304D shorts";
  excludeField.appendChild(excludeLabel);
  excludeField.appendChild(excludeInput);

  body.appendChild(makeRow2(viewsField, subscriberField));
  body.appendChild(makeRow2(durationField, excludeField));

  // === Settings Section ===
  const settingsSection = document.createElement("section");
  settingsSection.className = "ytse-preset-section";
  const settingsTitle = document.createElement("h3");
  settingsTitle.textContent = "\u8A2D\u5B9A";
  settingsSection.appendChild(settingsTitle);
  const settingsToggles = document.createElement("div");
  settingsToggles.className = "ytse-settings-toggles";
  const jpToggle = window.YTSE.ui.createToggleSwitch("\u65E5\u672C\u8A9E\u306E\u307F");
  const autoApplyToggle = window.YTSE.ui.createToggleSwitch("\u8A2D\u5B9A\u3092\u81EA\u52D5\u3067\u5FA9\u5143\u3059\u308B");
  const hideShortsToggle = window.YTSE.ui.createToggleSwitch("\u30DB\u30FC\u30E0\u3067\u30B7\u30E7\u30FC\u30C8\u3092\u975E\u8868\u793A");
  settingsToggles.appendChild(jpToggle.root);
  settingsToggles.appendChild(autoApplyToggle.root);
  settingsToggles.appendChild(hideShortsToggle.root);
  settingsSection.appendChild(settingsToggles);
  body.appendChild(settingsSection);

  // === Preset Section ===
  const presetSection = document.createElement("section");
  presetSection.className = "ytse-preset-section";
  const presetTitle = document.createElement("h3");
  presetTitle.textContent = "\u30D7\u30EA\u30BB\u30C3\u30C8";
  const presetRow = document.createElement("div");
  presetRow.className = "ytse-preset-save";
  const presetName = document.createElement("input");
  presetName.type = "text";
  presetName.placeholder = "\u30D7\u30EA\u30BB\u30C3\u30C8\u540D";
  const presetSave = document.createElement("button");
  presetSave.type = "button";
  presetSave.textContent = "\u4FDD\u5B58";
  presetRow.appendChild(presetName);
  presetRow.appendChild(presetSave);

  const presetList = window.YTSE.ui.createPresetList({
    onApply: function (p) { handlers.onApplyPreset && handlers.onApplyPreset(p); },
    onDelete: function (p) { handlers.onDeletePreset && handlers.onDeletePreset(p); }
  });

  presetSection.appendChild(presetTitle);
  presetSection.appendChild(presetRow);
  presetSection.appendChild(presetList.root);
  body.appendChild(presetSection);

  // === Footer ===
  const footer = document.createElement("footer");
  footer.className = "ytse-dialog-footer";
  const quotaText = document.createElement("span");
  quotaText.textContent = "";
  const actionRow = document.createElement("div");
  actionRow.className = "ytse-actions";
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.textContent = "\u30EA\u30BB\u30C3\u30C8";
  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.textContent = "\u9069\u7528";
  actionRow.appendChild(resetBtn);
  actionRow.appendChild(applyBtn);
  footer.appendChild(quotaText);
  footer.appendChild(actionRow);
  panel.appendChild(footer);

  document.body.appendChild(overlay);

  var _draggingSlider = false;
  function onThumbDragStart(e) {
    var target = e.target;
    if (target && target.classList && target.classList.contains("ytse-ds-thumb")) {
      _draggingSlider = true;
      var onUp = function () {
        setTimeout(function () { _draggingSlider = false; }, 0);
        document.removeEventListener("mouseup", onUp);
        document.removeEventListener("touchend", onUp);
      };
      document.addEventListener("mouseup", onUp);
      document.addEventListener("touchend", onUp);
    }
  }
  panel.addEventListener("mousedown", onThumbDragStart, true);
  panel.addEventListener("touchstart", onThumbDragStart, true);

  overlay.addEventListener("click", function (e) {
    if (e.target === overlay && !_draggingSlider) close();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.style.display !== "none") close();
  });

  // === Preset Matching ===

  function findViewsPreset(filters) {
    var rawMin = toCountValue(filters.viewsMin, filters.viewsMinUnit);
    var rawMax = toCountValue(filters.viewsMax, filters.viewsMaxUnit);
    if (!rawMin && !rawMax) return "none";
    for (var i = 0; i < VIEWS_PRESETS.length; i++) {
      var p = VIEWS_PRESETS[i];
      if (p.value === "none" || p.value === "custom") continue;
      if (String(p.min) === rawMin && String(p.max) === rawMax) return p.value;
    }
    return "custom";
  }

  function findDurationPreset(filters) {
    var min = String(filters.durationMin || "");
    var max = String(filters.durationMax || "");
    if (!min && !max) return "none";
    for (var i = 0; i < DURATION_PRESETS.length; i++) {
      var p = DURATION_PRESETS[i];
      if (p.value === "none" || p.value === "custom") continue;
      if (String(p.min) === min && String(p.max) === max) return p.value;
    }
    return "custom";
  }

  function findSubscriberPreset(filters) {
    var min = String(filters.subscriberMin || "");
    var max = String(filters.subscriberMax || "");
    if (!min && !max) return "none";
    for (var i = 0; i < SUBSCRIBER_PRESETS.length; i++) {
      var p = SUBSCRIBER_PRESETS[i];
      if (p.value === "none" || p.value === "custom") continue;
      if (String(p.min) === min && String(p.max) === max) return p.value;
    }
    return "custom";
  }

  function getSubscriberValues() {
    var preset = subscriberPresetSelect.value;
    if (preset === "custom") {
      return subscriberSlider.getValue();
    }
    for (var i = 0; i < SUBSCRIBER_PRESETS.length; i++) {
      if (SUBSCRIBER_PRESETS[i].value === preset) {
        var p = SUBSCRIBER_PRESETS[i];
        return { min: p.min, max: p.max };
      }
    }
    return { min: "", max: "" };
  }

  function getViewsValues() {
    var preset = viewsPresetSelect.value;
    if (preset === "custom") {
      var sv = viewsSlider.getValue();
      return { min: sv.min, max: sv.max, minUnit: "count", maxUnit: "count" };
    }
    for (var i = 0; i < VIEWS_PRESETS.length; i++) {
      if (VIEWS_PRESETS[i].value === preset) {
        var p = VIEWS_PRESETS[i];
        return { min: p.min, max: p.max, minUnit: "count", maxUnit: "count" };
      }
    }
    return { min: "", max: "", minUnit: "count", maxUnit: "count" };
  }

  function getDurationValues() {
    var preset = durationPresetSelect.value;
    if (preset === "custom") {
      return durationSlider.getValue();
    }
    for (var i = 0; i < DURATION_PRESETS.length; i++) {
      if (DURATION_PRESETS[i].value === preset) {
        var p = DURATION_PRESETS[i];
        return { min: p.min, max: p.max };
      }
    }
    return { min: "", max: "" };
  }

  // === State ===

  function getState() {
    var vr = getViewsValues();
    var dr = getDurationValues();
    var sr = getSubscriberValues();
    return {
      enabled: enabledToggle.getValue(),
      autoApply: autoApplyToggle.getValue(),
      sort: {
        dateOrder: dateSort.select.value,
        viewOrder: viewSort.select.value,
        sortPriority: sortPriority
      },
      filters: {
        viewsMin: vr.min,
        viewsMinUnit: vr.minUnit || "count",
        viewsMax: vr.max,
        viewsMaxUnit: vr.maxUnit || "count",
        uploadDate: uploadDate.select.value,
        dateFrom: dateFromInput.value,
        dateTo: dateToInput.value,
        videoType: videoType.select.value,
        durationMin: dr.min,
        durationMax: dr.max,
        subscriberMin: sr.min,
        subscriberMax: sr.max,
        japaneseOnly: jpToggle.getValue(),
        excludeKeywords: excludeInput.value.trim()
      },
      hideHomeShorts: hideShortsToggle.getValue()
    };
  }

  function setState(state) {
    var s = Object.assign({}, defaults, state || {});
    enabledToggle.setValue(!!s.enabled);
    autoApplyToggle.setValue(!!s.autoApply);
    dateSort.select.value = s.sort.dateOrder || "none";
    viewSort.select.value = s.sort.viewOrder || "none";
    sortPriority = s.sort.sortPriority || "views";
    updatePriorityLabel();
    updatePriorityVisibility();

    // Views preset
    var vp = findViewsPreset(s.filters);
    viewsPresetSelect.value = vp;
    viewsCustom.classList.toggle("ytse-visible", vp === "custom");
    if (vp === "custom") {
      viewsSlider.setValue({
        min: toCountValue(s.filters.viewsMin, s.filters.viewsMinUnit),
        max: toCountValue(s.filters.viewsMax, s.filters.viewsMaxUnit)
      });
    }

    uploadDate.select.value = s.filters.uploadDate || "none";
    dateCustom.classList.toggle("ytse-visible", s.filters.uploadDate === "custom");
    if (s.filters.uploadDate === "custom") {
      dateFromInput.value = s.filters.dateFrom || "";
      dateToInput.value = s.filters.dateTo || "";
    }

    videoType.select.value = s.filters.videoType || "all";

    // Duration preset
    var dp = findDurationPreset(s.filters);
    durationPresetSelect.value = dp;
    durationCustom.classList.toggle("ytse-visible", dp === "custom");
    if (dp === "custom") {
      durationSlider.setValue({
        min: s.filters.durationMin,
        max: s.filters.durationMax
      });
    }

    // Subscriber preset
    var sp = findSubscriberPreset(s.filters);
    subscriberPresetSelect.value = sp;
    subscriberCustom.classList.toggle("ytse-visible", sp === "custom");
    if (sp === "custom") {
      subscriberSlider.setValue({
        min: s.filters.subscriberMin,
        max: s.filters.subscriberMax
      });
    }

    jpToggle.setValue(!!s.filters.japaneseOnly);
    excludeInput.value = s.filters.excludeKeywords || "";
    hideShortsToggle.setValue(!!s.hideHomeShorts);
    errorBox.textContent = "";
  }

  function setPresets(presets) {
    presetList.setPresets(presets || []);
  }

  function setRateLimitError(flag) {
    if (flag) {
      quotaText.textContent = "\u30EC\u30FC\u30C8\u30EA\u30DF\u30C3\u30C8\u306B\u9054\u3057\u307E\u3057\u305F\u3002\u3057\u3070\u3089\u304F\u3057\u3066\u304B\u3089\u518D\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002";
      quotaText.style.color = "#ff4e45";
    } else {
      quotaText.textContent = "";
      quotaText.style.color = "";
    }
  }

  function setApiMissing(flag) {
    apiGuide.style.display = flag ? "block" : "none";
  }

  function close() {
    overlay.style.display = "none";
  }

  function open() {
    overlay.style.display = "flex";
  }

  // === Event Handlers ===

  presetSave.addEventListener("click", function () {
    var name = presetName.value.trim();
    if (!name) {
      errorBox.textContent = "\u30D7\u30EA\u30BB\u30C3\u30C8\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
      return;
    }
    errorBox.textContent = "";
    if (handlers.onSavePreset) handlers.onSavePreset(name, getState());
    presetName.value = "";
  });

  resetBtn.addEventListener("click", function () {
    setState(defaults);
    if (handlers.onReset) handlers.onReset(getState());
  });

  applyBtn.addEventListener("click", function () {
    var state = getState();
    var errors = window.YTSE.filterManager.validate(state.filters);
    if (errors.length) {
      errorBox.textContent = errors[0];
      return;
    }
    errorBox.textContent = "";
    if (handlers.onApply) handlers.onApply(state);
    close();
  });

  return {
    open: open,
    close: close,
    getState: getState,
    setState: setState,
    setPresets: setPresets,
    setRateLimitError: setRateLimitError,
    setApiMissing: setApiMissing
  };
};
