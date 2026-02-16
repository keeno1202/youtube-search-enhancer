window.YTSE = window.YTSE || {};

window.YTSE.createDialog = function createDialog(handlers) {
  const DIALOG_ID = "ytse-dialog-overlay";

  // Prevent duplicate dialogs on extension reload
  const existing = document.getElementById(DIALOG_ID);
  if (existing) existing.remove();

  const defaults = {
    enabled: true,
    sort: { dateOrder: "none", viewOrder: "none" },
    filters: Object.assign({}, window.YTSE.filterManager.DEFAULT_FILTERS)
  };

  const overlay = document.createElement("div");
  overlay.id = DIALOG_ID;
  overlay.className = "ytse-dialog-overlay";
  overlay.style.display = "none";

  const panel = document.createElement("section");
  panel.className = "ytse-dialog-panel";
  overlay.appendChild(panel);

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

  const errorBox = document.createElement("p");
  errorBox.className = "ytse-error";
  panel.appendChild(errorBox);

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

  const body = document.createElement("div");
  body.className = "ytse-dialog-body";
  panel.appendChild(body);

  function makeSelect(labelText, options) {
    const field = document.createElement("div");
    field.className = "ytse-field";
    const label = document.createElement("label");
    label.className = "ytse-label";
    label.textContent = labelText;
    const select = document.createElement("select");
    options.forEach((o) => {
      const op = document.createElement("option");
      op.value = o.value;
      op.textContent = o.label;
      select.appendChild(op);
    });
    field.appendChild(label);
    field.appendChild(select);
    return { field, select };
  }

  const enabledToggle = window.YTSE.ui.createToggleSwitch("\u62E1\u5F35\u6A5F\u80FD\u3092\u6709\u52B9\u5316");
  body.appendChild(enabledToggle.root);

  const dateSort = makeSelect("\u6295\u7A3F\u65E5\u30BD\u30FC\u30C8", [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057" },
    { value: "new", label: "\u65B0\u3057\u3044\u9806" },
    { value: "old", label: "\u53E4\u3044\u9806" }
  ]);
  body.appendChild(dateSort.field);

  const viewSort = makeSelect("\u518D\u751F\u6570\u30BD\u30FC\u30C8", [
    { value: "none", label: "\u6307\u5B9A\u306A\u3057" },
    { value: "high", label: "\u591A\u3044\u9806" },
    { value: "low", label: "\u5C11\u306A\u3044\u9806" }
  ]);
  body.appendChild(viewSort.field);

  const viewsRange = window.YTSE.ui.createRangeInput({
    label: "\u518D\u751F\u6570\u30D5\u30A3\u30EB\u30BF\u30FC",
    minPlaceholder: "\u6700\u5C0F",
    maxPlaceholder: "\u6700\u5927",
    units: [
      { value: "count", label: "\u56DE" },
      { value: "man", label: "\u4E07" },
      { value: "oku", label: "\u5104" }
    ]
  });
  body.appendChild(viewsRange.root);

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
    { value: "within1y", label: "1\u5E74\u4EE5\u5185" }
  ]);
  body.appendChild(uploadDate.field);

  const videoType = makeSelect("\u52D5\u753B\u30BF\u30A4\u30D7", [
    { value: "all", label: "\u3059\u3079\u3066" },
    { value: "shorts", label: "\u30B7\u30E7\u30FC\u30C8\u52D5\u753B" },
    { value: "regular", label: "\u6A2A\u52D5\u753B\uFF08\u901A\u5E38\u52D5\u753B\uFF09" }
  ]);
  body.appendChild(videoType.field);

  const durationField = document.createElement("div");
  durationField.className = "ytse-field";
  const durationLabel = document.createElement("label");
  durationLabel.className = "ytse-label";
  durationLabel.textContent = "\u52D5\u753B\u306E\u9577\u3055\uFF08\u5206\uFF09";
  const durationRow = document.createElement("div");
  durationRow.className = "ytse-range-row";
  const durationMin = document.createElement("input");
  durationMin.type = "text";
  durationMin.inputMode = "numeric";
  durationMin.pattern = "[0-9]*";
  durationMin.placeholder = "\u6700\u5C0F";
  const durationSep = document.createElement("span");
  durationSep.className = "ytse-range-sep";
  durationSep.textContent = "\u301C";
  const durationMax = document.createElement("input");
  durationMax.type = "text";
  durationMax.inputMode = "numeric";
  durationMax.pattern = "[0-9]*";
  durationMax.placeholder = "\u6700\u5927";
  durationRow.appendChild(durationMin);
  durationRow.appendChild(durationSep);
  durationRow.appendChild(durationMax);
  durationField.appendChild(durationLabel);
  durationField.appendChild(durationRow);
  body.appendChild(durationField);

  const jpToggle = window.YTSE.ui.createToggleSwitch("\u65E5\u672C\u8A9E\u306E\u307F");
  body.appendChild(jpToggle.root);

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
  body.appendChild(excludeField);

  // --- Home screen settings ---
  const homeSection = document.createElement("section");
  homeSection.className = "ytse-preset-section";
  const homeTitle = document.createElement("h3");
  homeTitle.textContent = "\u30DB\u30FC\u30E0\u753B\u9762\u8A2D\u5B9A";
  homeSection.appendChild(homeTitle);

  const hideShortsToggle = window.YTSE.ui.createToggleSwitch("\u30DB\u30FC\u30E0\u3067\u30B7\u30E7\u30FC\u30C8\u3092\u975E\u8868\u793A");
  homeSection.appendChild(hideShortsToggle.root);
  body.appendChild(homeSection);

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
    onApply: (p) => handlers.onApplyPreset && handlers.onApplyPreset(p),
    onDelete: (p) => handlers.onDeletePreset && handlers.onDeletePreset(p)
  });

  presetSection.appendChild(presetTitle);
  presetSection.appendChild(presetRow);
  presetSection.appendChild(presetList.root);
  body.appendChild(presetSection);

  const footer = document.createElement("footer");
  footer.className = "ytse-dialog-footer";

  const quotaText = document.createElement("span");
  quotaText.textContent = "\u672C\u65E5\u306E\u4F7F\u7528\u91CF: 0 / 10,000";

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

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  function getState() {
    const vr = viewsRange.getValue();
    return {
      enabled: enabledToggle.getValue(),
      sort: {
        dateOrder: dateSort.select.value,
        viewOrder: viewSort.select.value
      },
      filters: {
        viewsMin: vr.min,
        viewsMinUnit: vr.minUnit || "count",
        viewsMax: vr.max,
        viewsMaxUnit: vr.maxUnit || "count",
        uploadDate: uploadDate.select.value,
        videoType: videoType.select.value,
        durationMin: durationMin.value.trim(),
        durationMax: durationMax.value.trim(),
        japaneseOnly: jpToggle.getValue(),
        excludeKeywords: excludeInput.value.trim()
      },
      hideHomeShorts: hideShortsToggle.getValue()
    };
  }

  function setState(state) {
    const s = Object.assign({}, defaults, state || {});
    enabledToggle.setValue(!!s.enabled);
    dateSort.select.value = s.sort.dateOrder || "none";
    viewSort.select.value = s.sort.viewOrder || "none";

    viewsRange.setValue({
      min: s.filters.viewsMin || "",
      max: s.filters.viewsMax || "",
      minUnit: s.filters.viewsMinUnit || "count",
      maxUnit: s.filters.viewsMaxUnit || "count"
    });

    uploadDate.select.value = s.filters.uploadDate || "none";
    videoType.select.value = s.filters.videoType || "all";
    durationMin.value = s.filters.durationMin || "";
    durationMax.value = s.filters.durationMax || "";
    jpToggle.setValue(!!s.filters.japaneseOnly);
    excludeInput.value = s.filters.excludeKeywords || "";
    hideShortsToggle.setValue(!!s.hideHomeShorts);
    errorBox.textContent = "";
  }

  function setPresets(presets) {
    presetList.setPresets(presets || []);
  }

  function setQuota(text) {
    quotaText.textContent = text;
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

  presetSave.addEventListener("click", () => {
    const name = presetName.value.trim();
    if (!name) {
      errorBox.textContent = "\u30D7\u30EA\u30BB\u30C3\u30C8\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
      return;
    }
    errorBox.textContent = "";
    if (handlers.onSavePreset) handlers.onSavePreset(name, getState());
    presetName.value = "";
  });

  resetBtn.addEventListener("click", () => {
    setState(defaults);
    if (handlers.onReset) handlers.onReset(getState());
  });

  applyBtn.addEventListener("click", () => {
    const state = getState();
    const errors = window.YTSE.filterManager.validate(state.filters);
    if (errors.length) {
      errorBox.textContent = errors[0];
      return;
    }
    errorBox.textContent = "";
    if (handlers.onApply) handlers.onApply(state);
    close();
  });

  return {
    open,
    close,
    getState,
    setState,
    setPresets,
    setQuota,
    setApiMissing
  };
};
