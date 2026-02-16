window.YTSE = window.YTSE || {};
window.YTSE.ui = window.YTSE.ui || {};

window.YTSE.ui.createRangeInput = function createRangeInput(config) {
  const root = document.createElement("div");
  root.className = "ytse-field";

  const label = document.createElement("label");
  label.className = "ytse-label";
  label.textContent = config.label || "";
  root.appendChild(label);

  const row = document.createElement("div");
  row.className = "ytse-range-row";

  const minInput = document.createElement("input");
  minInput.type = "text";
  minInput.inputMode = "numeric";
  minInput.pattern = "[0-9]*";
  minInput.placeholder = config.minPlaceholder || "最小";

  const maxInput = document.createElement("input");
  maxInput.type = "text";
  maxInput.inputMode = "numeric";
  maxInput.pattern = "[0-9]*";
  maxInput.placeholder = config.maxPlaceholder || "最大";

  const sep = document.createElement("span");
  sep.className = "ytse-range-sep";
  sep.textContent = "\u301C";

  row.appendChild(minInput);

  let minUnit = null;
  let maxUnit = null;

  if (Array.isArray(config.units) && config.units.length) {
    minUnit = document.createElement("select");
    maxUnit = document.createElement("select");
    config.units.forEach((u) => {
      const o1 = document.createElement("option");
      o1.value = u.value;
      o1.textContent = u.label;
      const o2 = document.createElement("option");
      o2.value = u.value;
      o2.textContent = u.label;
      minUnit.appendChild(o1);
      maxUnit.appendChild(o2);
    });
    row.appendChild(minUnit);
  }

  row.appendChild(sep);
  row.appendChild(maxInput);
  if (maxUnit) row.appendChild(maxUnit);

  root.appendChild(row);

  function getValue() {
    return {
      min: minInput.value.trim(),
      max: maxInput.value.trim(),
      minUnit: minUnit ? minUnit.value : null,
      maxUnit: maxUnit ? maxUnit.value : null
    };
  }

  function setValue(v) {
    minInput.value = (v && v.min) || "";
    maxInput.value = (v && v.max) || "";
    if (minUnit && v && v.minUnit) minUnit.value = v.minUnit;
    if (maxUnit && v && v.maxUnit) maxUnit.value = v.maxUnit;
  }

  return { root, getValue, setValue, minInput, maxInput };
};
