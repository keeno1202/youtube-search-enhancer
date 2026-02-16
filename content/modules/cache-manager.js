window.YTSE = window.YTSE || {};

window.YTSE.cacheManager = (() => {
  const TTL = 5 * 60 * 1000;
  const MAX_ENTRIES = 50;
  const sessions = new Map();

  function clearExpired() {
    const now = Date.now();
    for (const [k, v] of sessions.entries()) {
      if (now - v.ts > TTL) sessions.delete(k);
    }
    if (sessions.size > MAX_ENTRIES) {
      const sorted = Array.from(sessions.entries()).sort((a, b) => a[1].ts - b[1].ts);
      const excess = sorted.slice(0, sorted.length - MAX_ENTRIES);
      excess.forEach(([k]) => sessions.delete(k));
    }
  }

  function makeKey(query, apiOrder, lang) {
    return `${query}::${apiOrder}::${lang || ""}`;
  }

  function getSession(key) {
    clearExpired();
    return sessions.get(key) || null;
  }

  function startSession(key, items, nextPageToken) {
    clearExpired();
    sessions.set(key, {
      ts: Date.now(),
      items: Array.isArray(items) ? items.slice() : [],
      nextPageToken: nextPageToken || null
    });
  }

  function appendPage(key, items, nextPageToken) {
    const s = getSession(key);
    if (!s) return;
    const map = new Map();
    s.items.forEach((it) => map.set(it.videoId, it));
    (items || []).forEach((it) => {
      if (it && it.videoId) map.set(it.videoId, it);
    });
    s.items = Array.from(map.values());
    s.nextPageToken = nextPageToken || null;
    s.ts = Date.now();
    sessions.set(key, s);
  }

  function clear() {
    sessions.clear();
  }

  return {
    makeKey,
    getSession,
    startSession,
    appendPage,
    clear
  };
})();
