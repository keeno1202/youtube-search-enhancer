(() => {
  window.YTSE = window.YTSE || {};
  if (window.__YTSE_LOADED__) return;
  window.__YTSE_LOADED__ = true;

  const ns = window.YTSE;

  const state = {
    enabled: true,
    apiKeyConfigured: false,
    query: "",
    sort: Object.assign({}, ns.sortManager.DEFAULT_SORT),
    filters: Object.assign({}, ns.filterManager.DEFAULT_FILTERS),
    rawItems: [],
    visibleItems: [],
    nextPageToken: null,
    currentApiOrder: null,
    currentLang: "",
    blockedSet: new Set(),
    loading: false
  };

  let dialog = null;
  let filterButton = null;
  let filterBadge = null;
  let routeReady = false;

  function storageGetLocal(keys) {
    return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
  }

  function storageSetLocal(obj) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(obj, () => {
        if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
        else resolve();
      });
    });
  }

  function sendMessage(type, payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type, payload }, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: "NO_RESPONSE" });
      });
    });
  }

  function firstMatch(selectors) {
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el) return el;
    }
    return null;
  }

  function dedupe(items) {
    const map = new Map();
    (items || []).forEach((it) => {
      if (it && it.videoId) map.set(it.videoId, it);
    });
    return Array.from(map.values());
  }

  async function refreshQuotaText() {
    if (!dialog) return;
    const q = await ns.quotaTracker.fetchQuota();
    dialog.setQuota(ns.quotaTracker.format(q));
  }

  function updateBadge() {
    if (!filterButton || !filterBadge) return;
    const active = ns.filterManager.hasActiveFilters(state.filters);
    filterBadge.style.display = active ? "inline-block" : "none";
  }

  async function refreshApiKeyStatus() {
    const res = await sendMessage("ytse:getApiKeyStatus");
    state.apiKeyConfigured = !!(res && res.ok && res.configured);
  }

  function ensureFilterButton() {
    const mount = firstMatch(ns.selectors.filterButtonMountCandidates || []);
    if (!mount) return;

    if (filterButton && filterButton.isConnected) return;

    filterButton = document.createElement("button");
    filterButton.type = "button";
    filterButton.className = "ytse-filter-button";
    filterButton.textContent = "Enhancer";

    filterBadge = document.createElement("span");
    filterBadge.className = "ytse-filter-badge";
    filterBadge.style.display = "none";
    filterButton.appendChild(filterBadge);

    filterButton.addEventListener("click", async () => {
      await refreshApiKeyStatus();
      const presets = await ns.presetManager.listPresets();
      dialog.setPresets(presets);
      dialog.setState({
        enabled: state.enabled,
        sort: state.sort,
        filters: state.filters
      });
      dialog.setApiMissing(!state.apiKeyConfigured);
      await refreshQuotaText();
      dialog.open();
    });

    mount.appendChild(filterButton);
    updateBadge();
  }

  function applyClientSide() {
    const filtered = ns.filterManager.applyFilters(state.rawItems, state.filters, state.blockedSet);
    const sorted = ns.sortManager.applySort(filtered, state.sort);
    state.visibleItems = sorted;
  }

  async function renderResults() {
    applyClientSide();
    ns.resultRenderer.render({
      items: state.visibleItems,
      blockedSet: state.blockedSet,
      onToggleBlock: handleToggleBlock,
      onLoadMore: handleLoadMore,
      hasMore: !!state.nextPageToken
    });
    await refreshQuotaText();
    updateBadge();
  }

  async function handleToggleBlock(channelId, channelTitle) {
    await ns.blockManager.toggle(channelId, channelTitle);
    state.blockedSet = await ns.blockManager.getBlockedSet();
    await renderResults();
    await refreshChannelBlockButton();
  }

  async function requestFirstPageIfNeeded(force) {
    const apiOrder = ns.sortManager.resolveApiOrder(state.sort);
    const lang = state.filters.japaneseOnly ? "ja" : "";
    const sessionKey = ns.cacheManager.makeKey(state.query, apiOrder, lang);

    if (!force) {
      const cached = ns.cacheManager.getSession(sessionKey);
      if (cached) {
        state.rawItems = cached.items.slice();
        state.nextPageToken = cached.nextPageToken;
        state.currentApiOrder = apiOrder;
        state.currentLang = lang;
        return true;
      }
    }

    const needsFetch =
      force ||
      !state.rawItems.length ||
      state.currentApiOrder !== apiOrder ||
      state.currentLang !== lang;

    if (!needsFetch) return true;

    const res = await sendMessage("ytse:search", {
      query: state.query,
      sort: state.sort,
      apiOrder,
      pageToken: "",
      relevanceLanguage: lang
    });

    if (!res || !res.ok) {
      if (res && res.error === "NO_API_KEY") {
        ns.resultRenderer.renderGuide("API\u30AD\u30FC\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002", () => chrome.runtime.openOptionsPage());
        return false;
      }
      throw new Error(res && res.error ? res.error : "\u691C\u7D22\u5931\u6557");
    }

    state.rawItems = dedupe(res.data.items || []);
    state.nextPageToken = res.data.nextPageToken || null;
    state.currentApiOrder = apiOrder;
    state.currentLang = lang;
    ns.cacheManager.startSession(sessionKey, state.rawItems, state.nextPageToken);
    return true;
  }

  async function fetchNextPage() {
    if (!state.nextPageToken || state.loading) return false;
    state.loading = true;
    try {
      const apiOrder = ns.sortManager.resolveApiOrder(state.sort);
      const lang = state.filters.japaneseOnly ? "ja" : "";
      const res = await sendMessage("ytse:search", {
        query: state.query,
        sort: state.sort,
        apiOrder,
        pageToken: state.nextPageToken,
        relevanceLanguage: lang
      });

      if (!res || !res.ok) return false;

      state.rawItems = dedupe([...(state.rawItems || []), ...(res.data.items || [])]);
      state.nextPageToken = res.data.nextPageToken || null;

      const key = ns.cacheManager.makeKey(state.query, apiOrder, lang);
      ns.cacheManager.appendPage(key, res.data.items || [], state.nextPageToken);
      return true;
    } finally {
      state.loading = false;
    }
  }

  async function ensureMinimumResults() {
    let guard = 0;
    while (state.visibleItems.length < 10 && state.nextPageToken && guard < 4) {
      const ok = await fetchNextPage();
      if (!ok) break;
      applyClientSide();
      guard += 1;
    }
    if (guard > 0) await renderResults();
  }

  async function handleLoadMore() {
    const ok = await fetchNextPage();
    if (!ok) return;
    await renderResults();
  }

  async function runSearch(forceFetch = false) {
    if (!state.enabled) {
      ns.resultRenderer.restoreNative();
      return;
    }
    if (!ns.searchInterceptor.isSearchResults()) {
      ns.resultRenderer.restoreNative();
      return;
    }
    const query = ns.searchInterceptor.getQuery();
    if (!query) {
      ns.resultRenderer.restoreNative();
      return;
    }

    if (state.query !== query) {
      state.query = query;
      state.rawItems = [];
      state.visibleItems = [];
      state.nextPageToken = null;
      state.currentApiOrder = null;
      state.currentLang = "";
    }

    await refreshApiKeyStatus();
    if (!state.apiKeyConfigured) {
      try {
        ns.resultRenderer.renderGuide(
          "API\u30AD\u30FC\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u8A2D\u5B9A\u753B\u9762\u304B\u3089API\u30AD\u30FC\u3092\u5165\u529B\u3059\u308B\u3068\u3001\u62E1\u5F35\u691C\u7D22\u304C\u4F7F\u3048\u308B\u3088\u3046\u306B\u306A\u308A\u307E\u3059\u3002",
          () => chrome.runtime.openOptionsPage()
        );
      } catch (_e) {
        ns.resultRenderer.restoreNative();
      }
      return;
    }

    const ok = await requestFirstPageIfNeeded(forceFetch);
    if (!ok) return;

    await renderResults();
    await ensureMinimumResults();
  }

  function applyDialogState(next) {
    const prevApiOrder = ns.sortManager.resolveApiOrder(state.sort);
    const prevLang = state.filters.japaneseOnly ? "ja" : "";

    state.enabled = !!next.enabled;
    state.sort = Object.assign({}, next.sort);
    state.filters = Object.assign({}, next.filters);

    const nextApiOrder = ns.sortManager.resolveApiOrder(state.sort);
    const nextLang = state.filters.japaneseOnly ? "ja" : "";

    updateBadge();

    return storageSetLocal({ ytse_enabled: state.enabled }).then(async () => {
      if (!state.enabled) {
        ns.resultRenderer.restoreNative();
        return;
      }
      const force = prevApiOrder !== nextApiOrder || prevLang !== nextLang || !state.rawItems.length;
      await runSearch(force);
    });
  }

  async function refreshChannelBlockButton() {
    if (!ns.searchInterceptor.isChannelPage()) return;

    const container = firstMatch(ns.selectors.channelActionCandidates || []);
    if (!container) return;

    const channelIdMeta = document.querySelector('meta[itemprop="channelId"]');
    let channelId = channelIdMeta ? channelIdMeta.getAttribute("content") : "";
    if (!channelId) {
      const m = location.pathname.match(/\/channel\/([^/]+)/);
      channelId = m ? m[1] : "";
    }
    if (!channelId) return;

    const nameNode = document.querySelector("ytd-channel-name #text");
    const channelTitle = nameNode ? nameNode.textContent.trim() : "";

    let btn = document.getElementById("ytse-channel-block-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "ytse-channel-block-btn";
      btn.className = "ytse-channel-block-btn";
      btn.type = "button";
      container.appendChild(btn);
    }

    state.blockedSet = await ns.blockManager.getBlockedSet();
    btn.textContent = state.blockedSet.has(channelId) ? "\u30C1\u30E3\u30F3\u30CD\u30EB\u30D6\u30ED\u30C3\u30AF\u89E3\u9664" : "\u30C1\u30E3\u30F3\u30CD\u30EB\u3092\u30D6\u30ED\u30C3\u30AF";
    btn.onclick = async () => {
      await ns.blockManager.toggle(channelId, channelTitle);
      state.blockedSet = await ns.blockManager.getBlockedSet();
      await refreshChannelBlockButton();
      if (ns.searchInterceptor.isSearchResults()) await renderResults();
    };
  }

  function setupDialog() {
    dialog = ns.createDialog({
      onOpenOptions: () => chrome.runtime.openOptionsPage(),
      onApply: async (next) => {
        try {
          await applyDialogState(next);
        } catch (e) {
          console.error("[YTSE] apply failed:", e);
        }
      },
      onReset: async (next) => {
        try {
          await applyDialogState(next);
        } catch (e) {
          console.error("[YTSE] reset failed:", e);
        }
      },
      onSavePreset: async (name, currentState) => {
        await ns.presetManager.savePreset(name, currentState);
        dialog.setPresets(await ns.presetManager.listPresets());
      },
      onApplyPreset: async (preset) => {
        if (!preset || !preset.state) return;
        const next = {
          enabled: state.enabled,
          sort: Object.assign({}, preset.state.sort || ns.sortManager.DEFAULT_SORT),
          filters: Object.assign({}, preset.state.filters || ns.filterManager.DEFAULT_FILTERS)
        };
        dialog.setState(next);
        await applyDialogState(next);
      },
      onDeletePreset: async (preset) => {
        await ns.presetManager.deletePreset(preset.id);
        dialog.setPresets(await ns.presetManager.listPresets());
      }
    });
  }

  async function onRouteChange() {
    ensureFilterButton();
    await refreshChannelBlockButton();

    if (!routeReady) {
      routeReady = true;
    }

    try {
      await runSearch(false);
    } catch (e) {
      console.error("[YTSE] fallback to native due to error:", e);
      ns.resultRenderer.restoreNative();
    }
  }

  async function init() {
    try {
      const enabledData = await storageGetLocal("ytse_enabled");
      state.enabled = enabledData.ytse_enabled !== false;
      state.blockedSet = await ns.blockManager.getBlockedSet();

      setupDialog();
      ensureFilterButton();

      ns.searchInterceptor.onNavigate(onRouteChange);

      let mutationTimer = null;
      const observer = new MutationObserver(() => {
        if (mutationTimer) return;
        mutationTimer = setTimeout(() => {
          mutationTimer = null;
          ensureFilterButton();
        }, 300);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      console.error("[YTSE] init failed:", e);
    }
  }

  init();
})();
