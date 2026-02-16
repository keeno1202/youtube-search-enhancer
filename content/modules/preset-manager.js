window.YTSE = window.YTSE || {};

window.YTSE.presetManager = (() => {
  const KEY = "ytse_presets";
  const MAX = 20;

  function storageGet(area, keys) {
    return new Promise((resolve) => {
      try {
        chrome.storage[area].get(keys, resolve);
      } catch (_) {
        resolve({});
      }
    });
  }

  function storageSet(area, obj) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage[area].set(obj, () => {
          try {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve();
          } catch (_) {
            resolve();
          }
        });
      } catch (_) {
        resolve();
      }
    });
  }

  async function listPresets() {
    const d = await storageGet("sync", KEY);
    const list = Array.isArray(d[KEY]) ? d[KEY] : [];
    return list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  }

  async function savePreset(name, state) {
    const trimmed = String(name || "").trim();
    if (!trimmed) throw new Error("プリセット名を入力してください。");

    const list = await listPresets();
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: trimmed,
      state: {
        sort: state.sort,
        filters: state.filters
      },
      createdAt: Date.now()
    };

    const next = [entry, ...list].slice(0, MAX);
    await storageSet("sync", { [KEY]: next });
    return next;
  }

  async function deletePreset(id) {
    const list = await listPresets();
    const next = list.filter((x) => x.id !== id);
    await storageSet("sync", { [KEY]: next });
    return next;
  }

  return {
    listPresets,
    savePreset,
    deletePreset
  };
})();
