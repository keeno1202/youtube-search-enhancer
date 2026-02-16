window.YTSE = window.YTSE || {};
window.YTSE.ui = window.YTSE.ui || {};

window.YTSE.ui.createToggleSwitch = function createToggleSwitch(labelText) {
  const root = document.createElement("label");
  root.className = "ytse-toggle";

  const input = document.createElement("input");
  input.type = "checkbox";

  const slider = document.createElement("span");
  slider.className = "ytse-toggle-slider";

  const text = document.createElement("span");
  text.className = "ytse-toggle-label";
  text.textContent = labelText || "";

  root.appendChild(input);
  root.appendChild(slider);
  root.appendChild(text);

  return {
    root,
    input,
    getValue: () => !!input.checked,
    setValue: (v) => {
      input.checked = !!v;
    }
  };
};
