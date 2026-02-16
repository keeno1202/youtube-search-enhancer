window.YTSE = window.YTSE || {};
window.YTSE.ui = window.YTSE.ui || {};

window.YTSE.ui.createPresetList = function createPresetList({ onApply, onDelete }) {
  const root = document.createElement("div");
  root.className = "ytse-preset-list";

  const list = document.createElement("div");
  list.className = "ytse-preset-items";
  root.appendChild(list);

  function clear() {
    while (list.firstChild) list.removeChild(list.firstChild);
  }

  function setPresets(presets) {
    clear();
    if (!presets || !presets.length) {
      const empty = document.createElement("p");
      empty.className = "ytse-muted";
      empty.textContent = "\u4FDD\u5B58\u6E08\u307F\u30D7\u30EA\u30BB\u30C3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093\u3002";
      list.appendChild(empty);
      return;
    }

    presets.forEach((p) => {
      const row = document.createElement("div");
      row.className = "ytse-preset-row";

      const name = document.createElement("span");
      name.className = "ytse-preset-name";
      name.textContent = p.name;

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.textContent = "\u9069\u7528";
      applyBtn.addEventListener("click", () => onApply && onApply(p));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.textContent = "\u524A\u9664";
      delBtn.addEventListener("click", () => {
        if (!confirm(`\u30D7\u30EA\u30BB\u30C3\u30C8\u300C${p.name}\u300D\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F`)) return;
        if (onDelete) onDelete(p);
      });

      row.appendChild(name);
      row.appendChild(applyBtn);
      row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  return { root, setPresets };
};
