window.YTSE = window.YTSE || {};

window.YTSE.blockManager = (() => {
  const SYNC_KEY = "ytse_blocked_channels_sync";
  const LOCAL_KEY = "ytse_blocked_channels_local";
  const MODE_KEY = "ytse_blocked_channels_mode";
  const SYNC_SOFT_LIMIT = 95 * 1024;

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

  function estimateBytes(obj) {
    return new Blob([JSON.stringify(obj)]).size;
  }

  function normalizeList(list) {
    const map = new Map();
    (list || []).forEach((x) => {
      if (!x || !x.channelId) return;
      map.set(x.channelId, {
        channelId: String(x.channelId),
        channelTitle: String(x.channelTitle || ""),
        blockedAt: x.blockedAt || Date.now()
      });
    });
    return Array.from(map.values());
  }

  async function getMode() {
    const d = await storageGet("local", MODE_KEY);
    return d[MODE_KEY] === "local" ? "local" : "sync";
  }

  async function setMode(mode) {
    await storageSet("local", { [MODE_KEY]: mode === "local" ? "local" : "sync" });
  }

  async function readList() {
    const mode = await getMode();
    if (mode === "local") {
      const d = await storageGet("local", LOCAL_KEY);
      return normalizeList(d[LOCAL_KEY] || []);
    }
    const d = await storageGet("sync", SYNC_KEY);
    return normalizeList(d[SYNC_KEY] || []);
  }

  async function persist(list) {
    const normalized = normalizeList(list);
    if (estimateBytes(normalized) >= SYNC_SOFT_LIMIT) {
      await storageSet("local", { [LOCAL_KEY]: normalized });
      await setMode("local");
      return "local";
    }
    try {
      await storageSet("sync", { [SYNC_KEY]: normalized });
      await setMode("sync");
      return "sync";
    } catch (_e) {
      await storageSet("local", { [LOCAL_KEY]: normalized });
      await setMode("local");
      return "local";
    }
  }

  async function getBlockedList() {
    return readList();
  }

  async function getBlockedSet() {
    const list = await readList();
    return new Set(list.map((x) => x.channelId));
  }

  async function upsert(channelId, channelTitle) {
    const list = await readList();
    const map = new Map(list.map((x) => [x.channelId, x]));
    map.set(channelId, {
      channelId,
      channelTitle: String(channelTitle || ""),
      blockedAt: Date.now()
    });
    await persist(Array.from(map.values()));
    return true;
  }

  async function remove(channelId) {
    const list = await readList();
    const next = list.filter((x) => x.channelId !== channelId);
    await persist(next);
    return true;
  }

  async function toggle(channelId, channelTitle) {
    const set = await getBlockedSet();
    if (set.has(channelId)) {
      await remove(channelId);
      return { blocked: false };
    }
    await upsert(channelId, channelTitle);
    return { blocked: true };
  }

  return {
    getBlockedList,
    getBlockedSet,
    toggle,
    remove
  };
})();
