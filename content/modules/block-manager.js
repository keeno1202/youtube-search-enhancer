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

  let _cachedSet = null;
  let _toggleLock = Promise.resolve();

  // Invalidate cache when storage changes
  try {
    chrome.storage.onChanged.addListener((changes) => {
      if (changes[SYNC_KEY] || changes[LOCAL_KEY]) _cachedSet = null;
    });
  } catch (_) {}

  async function getBlockedSet() {
    if (_cachedSet) return _cachedSet;
    const list = await readList();
    _cachedSet = new Set(list.map((x) => x.channelId));
    return _cachedSet;
  }

  async function upsert(channelId, channelTitle) {
    _cachedSet = null;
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
    _cachedSet = null;
    const list = await readList();
    const next = list.filter((x) => x.channelId !== channelId);
    await persist(next);
    return true;
  }

  async function toggle(channelId, channelTitle) {
    // Serialize toggle operations to prevent race conditions
    // Use .then().catch() that does NOT re-throw, so the chain stays healthy
    let resolve, reject;
    const result = new Promise((res, rej) => { resolve = res; reject = rej; });
    _toggleLock = _toggleLock.then(async () => {
      _cachedSet = null;
      const list = await readList();
      const map = new Map(list.map((x) => [x.channelId, x]));
      if (map.has(channelId)) {
        map.delete(channelId);
        await persist(Array.from(map.values()));
        resolve({ blocked: false });
      } else {
        map.set(channelId, {
          channelId,
          channelTitle: String(channelTitle || ""),
          blockedAt: Date.now()
        });
        await persist(Array.from(map.values()));
        resolve({ blocked: true });
      }
    }).catch((err) => {
      _cachedSet = null;
      reject(err);
    });
    return result;
  }

  return {
    getBlockedList,
    getBlockedSet,
    toggle,
    remove
  };
})();
