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
  return new Promise((resolve) => chrome.storage[area].get(keys, resolve));
}

function storageSet(area, obj) {
  return new Promise((resolve, reject) => {
    chrome.storage[area].set(obj, () => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve();
    });
  });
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

async function addQuota(units) {
  const quota = await getQuotaState();
  const next = { dayKey: quota.dayKey, used: quota.used + units };
  await storageSet("local", { [STORAGE_KEYS.QUOTA]: next });
  return next;
}

async function getApiKey() {
  const v = (await storageGet("local", STORAGE_KEYS.API_KEY))[STORAGE_KEYS.API_KEY];
  return typeof v === "string" ? v.trim() : "";
}

async function ytFetch(resource, params, apiKey) {
  const url = new URL(`${API_BASE}/${resource}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  });
  url.searchParams.set("key", apiKey);
  const res = await fetch(url.toString());
  const json = await res.json();
  if (!res.ok) {
    const msg = json && json.error && json.error.message ? json.error.message : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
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
  const verticalThumb = Number(thumb.height || 0) > Number(thumb.width || 0);
  const isShort = durationSec <= 60 && verticalThumb;
  const url = isShort
    ? `https://www.youtube.com/shorts/${id}`
    : `https://www.youtube.com/watch?v=${id}`;

  const chId = snippet.channelId || "";
  const chStats = (channelStats && chId) ? channelStats.get(chId) : null;

  return {
    videoId: id,
    title: snippet.title || "",
    description: snippet.description || "",
    channelId: chId,
    channelTitle: snippet.channelTitle || "",
    publishedAt: snippet.publishedAt || "",
    thumbnailUrl: thumb.url || "",
    viewCount: Number(stats.viewCount || 0),
    subscriberCount: chStats ? Number(chStats.subscriberCount || 0) : -1,
    hiddenSubscriberCount: chStats ? !!chStats.hiddenSubscriberCount : false,
    durationISO,
    durationSec,
    url,
    isShort
  };
}

function resolveApiOrder(sort) {
  if (sort && sort.viewOrder === "high") return "viewCount";
  if (sort && sort.dateOrder === "new") return "date";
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

async function setCacheEntry(cacheKey, data) {
  const cache = await loadCache();
  cache[cacheKey] = { ts: Date.now(), data };
  await storageSet("local", { [STORAGE_KEYS.CACHE]: cache });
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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (!msg || !msg.type) {
        sendResponse({ ok: false, error: "INVALID_MESSAGE" });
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
      sendResponse({ ok: false, error: String(err && err.message ? err.message : err) });
    }
  })();

  return true;
});
