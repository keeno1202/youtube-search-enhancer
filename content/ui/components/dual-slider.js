window.YTSE = window.YTSE || {};
window.YTSE.ui = window.YTSE.ui || {};

/**
 * 2-handle range slider with synced number inputs.
 * config: { label, min, max, step, unit, scale, onChange }
 * scale: "linear" (default) or "log"
 */
window.YTSE.ui.createDualSlider = function createDualSlider(config) {
  var lo = config.min || 0;
  var hi = config.max || 100;
  var step = config.step || 1;
  var unit = config.unit || "";
  var useLog = config.scale === "log";
  var LOG_BASE = 1000;

  var curMin = lo;
  var curMax = hi;

  // --- Scale conversion ---
  function valToPos(v) {
    if (hi <= lo) return 0;
    if (useLog) {
      var norm = (v - lo) / (hi - lo);
      if (norm <= 0) return 0;
      if (norm >= 1) return 100;
      return (Math.log(1 + norm * (LOG_BASE - 1)) / Math.log(LOG_BASE)) * 100;
    }
    return ((v - lo) / (hi - lo)) * 100;
  }

  function posToVal(pct) {
    var ratio = pct / 100;
    if (ratio <= 0) return lo;
    if (ratio >= 1) return hi;
    if (useLog) {
      var norm = (Math.pow(LOG_BASE, ratio) - 1) / (LOG_BASE - 1);
      return lo + norm * (hi - lo);
    }
    return lo + ratio * (hi - lo);
  }

  function snapValue(v) {
    if (useLog) {
      if (v <= 0) return 0;
      if (v < 100) return Math.round(v / 10) * 10;
      var mag = Math.pow(10, Math.floor(Math.log10(v)));
      var base = Math.max(1, mag / 10);
      return Math.round(v / base) * base;
    }
    return Math.round(v / step) * step;
  }

  // --- Root ---
  var root = document.createElement("div");
  root.className = "ytse-dual-slider";

  // --- Track ---
  var track = document.createElement("div");
  track.className = "ytse-ds-track";

  var fill = document.createElement("div");
  fill.className = "ytse-ds-fill";
  track.appendChild(fill);

  var thumbMin = document.createElement("div");
  thumbMin.className = "ytse-ds-thumb";
  thumbMin.setAttribute("role", "slider");
  thumbMin.setAttribute("tabindex", "0");
  thumbMin.setAttribute("aria-label", (config.label || "") + " \u6700\u5C0F\u5024");
  thumbMin.setAttribute("aria-valuemin", lo);
  thumbMin.setAttribute("aria-valuemax", hi);
  track.appendChild(thumbMin);

  var thumbMax = document.createElement("div");
  thumbMax.className = "ytse-ds-thumb";
  thumbMax.setAttribute("role", "slider");
  thumbMax.setAttribute("tabindex", "0");
  thumbMax.setAttribute("aria-label", (config.label || "") + " \u6700\u5927\u5024");
  thumbMax.setAttribute("aria-valuemin", lo);
  thumbMax.setAttribute("aria-valuemax", hi);
  track.appendChild(thumbMax);

  var tooltipMin = document.createElement("div");
  tooltipMin.className = "ytse-ds-tooltip";
  track.appendChild(tooltipMin);

  var tooltipMax = document.createElement("div");
  tooltipMax.className = "ytse-ds-tooltip";
  track.appendChild(tooltipMax);

  root.appendChild(track);

  // --- Inputs Row ---
  var inputRow = document.createElement("div");
  inputRow.className = "ytse-ds-inputs";

  var minInput = document.createElement("input");
  minInput.type = "text";
  minInput.inputMode = "numeric";
  minInput.pattern = "[0-9]*";
  minInput.placeholder = "\u6700\u5C0F";
  minInput.setAttribute("aria-label", (config.label || "") + " \u6700\u5C0F\u5024");

  var minUnitSpan = document.createElement("span");
  minUnitSpan.className = "ytse-range-unit";
  minUnitSpan.textContent = unit;

  var sep = document.createElement("span");
  sep.className = "ytse-range-sep";
  sep.textContent = "\u301C";

  var maxInput = document.createElement("input");
  maxInput.type = "text";
  maxInput.inputMode = "numeric";
  maxInput.pattern = "[0-9]*";
  maxInput.placeholder = "\u6700\u5927";
  maxInput.setAttribute("aria-label", (config.label || "") + " \u6700\u5927\u5024");

  var maxUnitSpan = document.createElement("span");
  maxUnitSpan.className = "ytse-range-unit";
  maxUnitSpan.textContent = unit;

  inputRow.appendChild(minInput);
  if (unit) inputRow.appendChild(minUnitSpan);
  inputRow.appendChild(sep);
  inputRow.appendChild(maxInput);
  if (unit) inputRow.appendChild(maxUnitSpan);

  root.appendChild(inputRow);

  // --- Format ---
  function fmt(v) {
    return Number(v).toLocaleString();
  }

  function parseRaw(s) {
    var cleaned = String(s || "").replace(/[,\s]/g, "");
    var n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  // --- Render ---
  function render() {
    var pMin = valToPos(curMin);
    var pMax = valToPos(curMax);
    fill.style.left = pMin + "%";
    fill.style.width = (pMax - pMin) + "%";
    thumbMin.style.left = pMin + "%";
    thumbMax.style.left = pMax + "%";
    thumbMin.setAttribute("aria-valuenow", curMin);
    thumbMax.setAttribute("aria-valuenow", curMax);
    tooltipMin.style.left = pMin + "%";
    tooltipMin.textContent = fmt(curMin) + (unit ? " " + unit : "");
    tooltipMax.style.left = pMax + "%";
    tooltipMax.textContent = fmt(curMax) + (unit ? " " + unit : "");
  }

  function syncInputs() {
    minInput.value = curMin > lo ? fmt(curMin) : "";
    maxInput.value = curMax < hi ? fmt(curMax) : "";
  }

  function fireChange() {
    if (config.onChange) {
      config.onChange({
        min: curMin > lo ? String(curMin) : "",
        max: curMax < hi ? String(curMax) : ""
      });
    }
  }

  // --- Drag ---
  function startDrag(thumb, isMax) {
    var tooltip = isMax ? tooltipMax : tooltipMin;
    return function (e) {
      e.preventDefault();
      var rect = track.getBoundingClientRect();
      thumb.classList.add("ytse-ds-active");
      tooltip.classList.add("ytse-ds-tooltip-visible");

      function move(ev) {
        var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
        var ratio = (clientX - rect.left) / rect.width;
        var pct = clamp(ratio * 100, 0, 100);
        var raw = posToVal(pct);
        var snapped = snapValue(raw);

        if (isMax) {
          curMax = clamp(snapped, curMin, hi);
        } else {
          curMin = clamp(snapped, lo, curMax);
        }
        render();
        syncInputs();
      }

      function up() {
        thumb.classList.remove("ytse-ds-active");
        tooltip.classList.remove("ytse-ds-tooltip-visible");
        document.removeEventListener("mousemove", move);
        document.removeEventListener("mouseup", up);
        document.removeEventListener("touchmove", move);
        document.removeEventListener("touchend", up);
        fireChange();
      }

      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
      document.addEventListener("touchmove", move, { passive: false });
      document.addEventListener("touchend", up);
    };
  }

  thumbMin.addEventListener("mousedown", startDrag(thumbMin, false));
  thumbMin.addEventListener("touchstart", startDrag(thumbMin, false), { passive: false });
  thumbMax.addEventListener("mousedown", startDrag(thumbMax, true));
  thumbMax.addEventListener("touchstart", startDrag(thumbMax, true), { passive: false });

  // --- Track click ---
  track.addEventListener("click", function (e) {
    if (e.target === thumbMin || e.target === thumbMax) return;
    var rect = track.getBoundingClientRect();
    var ratio = (e.clientX - rect.left) / rect.width;
    var pct = clamp(ratio * 100, 0, 100);
    var raw = posToVal(pct);
    var snapped = snapValue(raw);
    var distMin = Math.abs(snapped - curMin);
    var distMax = Math.abs(snapped - curMax);
    if (distMin <= distMax) {
      curMin = clamp(snapped, lo, curMax);
    } else {
      curMax = clamp(snapped, curMin, hi);
    }
    render();
    syncInputs();
    fireChange();
  });

  // --- Keyboard ---
  function keyHandler(isMax) {
    return function (e) {
      var posStep = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") posStep = 1;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") posStep = -1;
      else if (e.key === "PageUp") posStep = 5;
      else if (e.key === "PageDown") posStep = -5;
      else return;

      e.preventDefault();
      var curVal = isMax ? curMax : curMin;
      var curPos = valToPos(curVal);
      var newPos = clamp(curPos + posStep, 0, 100);
      var newVal = snapValue(posToVal(newPos));

      if (isMax) {
        curMax = clamp(newVal, curMin, hi);
      } else {
        curMin = clamp(newVal, lo, curMax);
      }
      render();
      syncInputs();
      fireChange();
    };
  }

  thumbMin.addEventListener("keydown", keyHandler(false));
  thumbMax.addEventListener("keydown", keyHandler(true));

  // --- Input sync ---
  function onMinBlur() {
    var v = parseRaw(minInput.value);
    if (v === null || v < lo) {
      curMin = lo;
    } else {
      curMin = clamp(snapValue(v), lo, curMax);
    }
    render();
    syncInputs();
    fireChange();
  }

  function onMaxBlur() {
    var v = parseRaw(maxInput.value);
    if (v === null || v > hi || v < lo) {
      curMax = hi;
    } else {
      curMax = clamp(snapValue(v), curMin, hi);
    }
    render();
    syncInputs();
    fireChange();
  }

  minInput.addEventListener("blur", onMinBlur);
  minInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { onMinBlur(); minInput.blur(); } });
  maxInput.addEventListener("blur", onMaxBlur);
  maxInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { onMaxBlur(); maxInput.blur(); } });

  // --- API ---
  function getValue() {
    return {
      min: curMin > lo ? String(curMin) : "",
      max: curMax < hi ? String(curMax) : ""
    };
  }

  function setValue(v) {
    var newMin = parseRaw(v && v.min);
    var newMax = parseRaw(v && v.max);
    curMin = (newMin !== null && newMin >= lo) ? clamp(newMin, lo, hi) : lo;
    curMax = (newMax !== null && newMax >= lo) ? clamp(newMax, lo, hi) : hi;
    if (curMin > curMax) curMin = curMax;
    render();
    syncInputs();
  }

  // Initial render
  render();
  syncInputs();

  return { root: root, getValue: getValue, setValue: setValue };
};
