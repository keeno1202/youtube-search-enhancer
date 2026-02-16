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
      empty.textContent = "保存済みプリセットはありません。";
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
      applyBtn.textContent = "適用";
      applyBtn.addEventListener("click", () => onApply && onApply(p));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.textContent = "削除";
      delBtn.addEventListener("click", () => onDelete && onDelete(p));

      row.appendChild(name);
      row.appendChild(applyBtn);
      row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  return { root, setPresets };
};
