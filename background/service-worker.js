const STORAGE_KEYS = {
  API_KEY: "ytse_api_key",
  QUOTA: "ytse_quota_state",
  CACHE: "ytse_api_cache_v1",
  ENABLED: "ytse_enabled"
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const DAILY_LIMIT = 10000;
const API_BASE = "https://www.googleapis.com/youtube/v3";

function storageGet(area, keys) {
  return new Promise((resolve) => {
    chrome.storage[area].get(keys, (result) => {
      if (chrome.runtime.lastError) {
        console.warn("[YTSE] storageGet error:", chrome.runtime.lastError.message);
        resolve({});
        return;
      }
      resolve(result);
    });
  });
}

function storageSet(area, obj) {
  return new Promise((resolve, reject) => {
    chrome.storage[area].set(obj, () => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve();
    });
  });
}

// Mutex for serializing storage read-modify-write operations
let _storageLock = Promise.resolve();
function withStorageLock(fn) {
  const next = _storageLock.then(fn, fn);
  _storageLock = next.catch(() => {});
  return next;
}

function getPacificDayKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

async function getQuotaState() {
  const dayKey = getPacificDayKey();
  const data = (await storageGet("local", STORAGE_KEYS.QUOTA))[STORAGE_KEYS.QUOTA];
  if (!data || data.dayKey !== dayKey) {
    const reset = { dayKey, used: 0 };
    await storageSet("local", { [STORAGE_KEYS.QUOTA]: reset });
    return reset;
  }
  return { dayKey, used: Number(data.used || 0) };
}

function addQuota(units) {
  return withStorageLock(async () => {
    const quota = await getQuotaState();
    const next = { dayKey: quota.dayKey, used: quota.used + units };
    await storageSet("local", { [STORAGE_KEYS.QUOTA]: next });
    return next;
  });
}

async function getApiKey() {
  const v = (await storageGet("local", STORAGE_KEYS.API_KEY))[STORAGE_KEYS.API_KEY];
  return typeof v === "string" ? v.trim() : "";
}

const FETCH_TIMEOUT_MS = 15000;

async function ytFetch(resource, params, apiKey) {
  const url = new URL(`${API_BASE}/${resource}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  });
  url.searchParams.set("key", apiKey);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      let rawMsg = `HTTP ${res.status}`;
      try {
        const json = await res.json();
        if (json && json.error && json.error.message) rawMsg = json.error.message;
      } catch (_) {}
      // Provide user-friendly messages for common errors
      let msg = rawMsg;
      if (res.status === 403 || /quota/i.test(rawMsg)) {
        msg = "API\u306E\u5229\u7528\u4E0A\u9650\u306B\u9054\u3057\u307E\u3057\u305F\u3002\u3057\u3070\u3089\u304F\u3057\u3066\u304B\u3089\u518D\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002";
      } else if (res.status === 400) {
        msg = "API\u30EA\u30AF\u30A8\u30B9\u30C8\u304C\u7121\u52B9\u3067\u3059\u3002API\u30AD\u30FC\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
      } else if (res.status === 401) {
        msg = "API\u30AD\u30FC\u304C\u7121\u52B9\u3067\u3059\u3002\u8A2D\u5B9A\u753B\u9762\u3067\u30AD\u30FC\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
      } else if (res.status >= 500) {
        msg = "YouTube API\u30B5\u30FC\u30D0\u30FC\u30A8\u30E9\u30FC\u3067\u3059\u3002\u3057\u3070\u3089\u304F\u3057\u3066\u304B\u3089\u518D\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002";
      }
      throw new Error(msg);
    }
    return await res.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

function parseDurationToSeconds(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  return h * 3600 + min * 60 + sec;
}

function normalizeVideoItem(searchItem, detail, channelStats) {
  const id = (searchItem.id && searchItem.id.videoId) || detail.id;
  const snippet = detail.snippet || searchItem.snippet || {};
  const stats = detail.statistics || {};
  const thumbs = snippet.thumbnails || {};
  const thumb = thumbs.maxres || thumbs.standard || thumbs.high || thumbs.medium || thumbs.default || {};
  const durationISO = (detail.contentDetails && detail.contentDetails.duration) || "PT0S";
  const durationSec = parseDurationToSeconds(durationISO);
  const isShort = durationSec > 0 && durationSec <= 60;
  const url = isShort
    ? `https://www.youtube.com/shorts/${id}`
    : `https://www.youtube.com/watch?v=${id}`;

  const chId = snippet.channelId || "";
  const chStats = (channelStats && chId) ? channelStats.get(chId) : null;

  const viewCount = Number(stats.viewCount || 0);
  const likeCount = Number(stats.likeCount || 0);
  const commentCount = Number(stats.commentCount || 0);
  const subscriberCount = chStats ? Number(chStats.subscriberCount || 0) : -1;

  const engagementRate = viewCount > 0 ? (likeCount + commentCount) / viewCount : 0;
  const viewSubRatio = subscriberCount > 0 ? viewCount / subscriberCount : -1;

  return {
    videoId: id,
    title: snippet.title || "",
    description: snippet.description || "",
    channelId: chId,
    channelTitle: snippet.channelTitle || "",
    publishedAt: snippet.publishedAt || "",
    thumbnailUrl: thumb.url || "",
    viewCount,
    likeCount,
    commentCount,
    subscriberCount,
    hiddenSubscriberCount: chStats ? !!chStats.hiddenSubscriberCount : false,
    engagementRate,
    viewSubRatio,
    durationISO,
    durationSec,
    url,
    isShort
  };
}

function resolveApiOrder(sort) {
  if (!sort) return "relevance";
  var datePri = sort.sortPriority === "date";
  if (datePri) {
    if (sort.dateOrder === "new") return "date";
    if (sort.viewOrder === "high") return "viewCount";
  } else {
    if (sort.viewOrder === "high") return "viewCount";
    if (sort.dateOrder === "new") return "date";
  }
  return "relevance";
}

async function loadCache() {
  const raw = (await storageGet("local", STORAGE_KEYS.CACHE))[STORAGE_KEYS.CACHE] || {};
  const now = Date.now();
  const pruned = {};
  Object.entries(raw).forEach(([k, v]) => {
    if (v && typeof v.ts === "number" && now - v.ts <= CACHE_TTL_MS) pruned[k] = v;
  });
  if (Object.keys(pruned).length !== Object.keys(raw).length) {
    await storageSet("local", { [STORAGE_KEYS.CACHE]: pruned });
  }
  return pruned;
}

async function getCacheEntry(cacheKey) {
  const cache = await loadCache();
  return cache[cacheKey] || null;
}

const MAX_CACHE_ENTRIES = 30;

function setCacheEntry(cacheKey, data) {
  return withStorageLock(async () => {
    const cache = await loadCache();
    cache[cacheKey] = { ts: Date.now(), data };
    // Enforce max entries by evicting oldest
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      const sorted = keys.sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0));
      while (Object.keys(cache).length > MAX_CACHE_ENTRIES && sorted.length > 0) {
        delete cache[sorted.shift()];
      }
    }
    await storageSet("local", { [STORAGE_KEYS.CACHE]: cache });
  });
}

async function fetchSearchPage(payload, apiKey) {
  const order = payload.apiOrder || resolveApiOrder(payload.sort || {});
  const searchData = await ytFetch(
    "search",
    {
      part: "snippet",
      type: "video",
      q: payload.query,
      maxResults: 50,
      order,
      pageToken: payload.pageToken || "",
      relevanceLanguage: payload.relevanceLanguage || ""
    },
    apiKey
  );
  await addQuota(100);

  const ids = (searchData.items || [])
    .map((it) => it && it.id && it.id.videoId)
    .filter(Boolean);

  if (!ids.length) {
    return { items: [], nextPageToken: searchData.nextPageToken || null };
  }

  const videosData = await ytFetch(
    "videos",
    {
      part: "snippet,contentDetails,statistics",
      id: ids.join(","),
      maxResults: 50
    },
    apiKey
  );
  await addQuota(1);

  const detailMap = new Map();
  (videosData.items || []).forEach((v) => detailMap.set(v.id, v));

  const channelIds = new Set();
  (videosData.items || []).forEach((v) => {
    if (v.snippet && v.snippet.channelId) channelIds.add(v.snippet.channelId);
  });

  const channelStatsMap = new Map();
  if (channelIds.size > 0) {
    const channelsData = await ytFetch(
      "channels",
      { part: "statistics", id: Array.from(channelIds).join(","), maxResults: 50 },
      apiKey
    );
    await addQuota(1);
    (channelsData.items || []).forEach((ch) => {
      channelStatsMap.set(ch.id, ch.statistics || {});
    });
  }

  const items = [];
  (searchData.items || []).forEach((s) => {
    const id = s && s.id && s.id.videoId;
    if (!id || !detailMap.has(id)) return;
    items.push(normalizeVideoItem(s, detailMap.get(id), channelStatsMap));
  });

  return { items, nextPageToken: searchData.nextPageToken || null };
}

chrome.runtime.onInstalled.addListener(async () => {
  const d = await storageGet("local", STORAGE_KEYS.ENABLED);
  if (typeof d[STORAGE_KEYS.ENABLED] !== "boolean") {
    await storageSet("local", { [STORAGE_KEYS.ENABLED]: true });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (!msg || !msg.type) {
        sendResponse({ ok: false, error: "INVALID_MESSAGE" });
        return;
      }

      // Validate sender is from this extension
      if (sender.id !== chrome.runtime.id) {
        sendResponse({ ok: false, error: "UNAUTHORIZED" });
        return;
      }

      if (msg.type === "ytse:openOptions") {
        chrome.runtime.openOptionsPage();
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "ytse:getApiKeyStatus") {
        const apiKey = await getApiKey();
        sendResponse({ ok: true, configured: !!apiKey });
        return;
      }

      if (msg.type === "ytse:getQuota") {
        const q = await getQuotaState();
        sendResponse({ ok: true, used: q.used, limit: DAILY_LIMIT });
        return;
      }

      if (msg.type === "ytse:testApiKey") {
        // Only allow from options page
        const extOrigin = chrome.runtime.getURL("");
        if (!sender.url || !sender.url.startsWith(extOrigin)) {
          sendResponse({ ok: false, error: "UNAUTHORIZED" });
          return;
        }
        const key = (msg.payload && msg.payload.apiKey ? msg.payload.apiKey : await getApiKey()).trim();
        if (!key) {
          sendResponse({ ok: false, error: "APIキーが未入力です。" });
          return;
        }
        await ytFetch("videos", { part: "snippet", id: "dQw4w9WgXcQ" }, key);
        await addQuota(1);
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "ytse:search") {
        // Quota pre-check
        const preQuota = await getQuotaState();
        if (preQuota.used >= DAILY_LIMIT) {
          sendResponse({ ok: false, error: "quotaExceeded: 1日のAPI使用量上限に達しました。" });
          return;
        }
        const payload = msg.payload || {};
        if (!payload.query) {
          sendResponse({ ok: true, data: { items: [], nextPageToken: null } });
          return;
        }

        const apiKey = await getApiKey();
        if (!apiKey) {
          sendResponse({ ok: false, error: "NO_API_KEY" });
          return;
        }

        const apiOrder = payload.apiOrder || resolveApiOrder(payload.sort || {});
        const cacheKey = JSON.stringify({
          q: payload.query,
          order: apiOrder,
          pageToken: payload.pageToken || "",
          lang: payload.relevanceLanguage || ""
        });

        const cached = await getCacheEntry(cacheKey);
        if (cached) {
          const quota = await getQuotaState();
          sendResponse({ ok: true, data: cached.data, quota: quota.used, fromCache: true });
          return;
        }

        const data = await fetchSearchPage(
          {
            query: payload.query,
            apiOrder,
            sort: payload.sort || {},
            pageToken: payload.pageToken || "",
            relevanceLanguage: payload.relevanceLanguage || ""
          },
          apiKey
        );
        await setCacheEntry(cacheKey, data);
        const quota = await getQuotaState();
        sendResponse({ ok: true, data, quota: quota.used, fromCache: false });
        return;
      }

      sendResponse({ ok: false, error: "UNSUPPORTED_MESSAGE" });
    } catch (err) {
      let errMsg = String(err && err.message ? err.message : err);
      if (/Failed to fetch|NetworkError|AbortError|network/i.test(errMsg)) {
        errMsg = "\u30CD\u30C3\u30C8\u30EF\u30FC\u30AF\u30A8\u30E9\u30FC\u3067\u3059\u3002\u30A4\u30F3\u30BF\u30FC\u30CD\u30C3\u30C8\u63A5\u7D9A\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
      }
      sendResponse({ ok: false, error: errMsg });
    }
  })();

  return true;
});
