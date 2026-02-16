(() => {
  window.YTSE = window.YTSE || {};
  if (window.__YTSE_LOADED__) return;
  window.__YTSE_LOADED__ = true;

  const ns = window.YTSE;

  const state = {
    enabled: true,
    autoApply: false,
    apiKeyConfigured: false,
    query: "",
    sort: Object.assign({}, ns.sortManager.DEFAULT_SORT),
    filters: Object.assign({}, ns.filterManager.DEFAULT_FILTERS),
    rawItems: [],
    visibleItems: [],
    totalCount: 0,
    nextPageToken: null,
    currentApiOrder: null,
    currentLang: "",
    blockedSet: new Set(),
    loading: false,
    hideHomeShorts: false
  };

  let dialog = null;
  let filterButton = null;
  let filterBadge = null;
  let routeReady = false;
  let contextInvalidated = false;
  let observer = null;
  let mutationTimer = null;
  let lastSearchTime = 0;
  const SEARCH_COOLDOWN = 1000;

  function isContextValid() {
    try {
      return !contextInvalidated && !!chrome.runtime && !!chrome.runtime.id;
    } catch (_) {
      contextInvalidated = true;
      cleanupOnInvalidation();
      return false;
    }
  }

  function cleanupOnInvalidation() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (mutationTimer) {
      clearTimeout(mutationTimer);
      mutationTimer = null;
    }
  }

  function storageGetLocal(keys) {
    if (!isContextValid()) return Promise.resolve({});
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(keys, resolve);
      } catch (_) {
        contextInvalidated = true;
        cleanupOnInvalidation();
        resolve({});
      }
    });
  }

  function storageSetLocal(obj) {
    if (!isContextValid()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.set(obj, () => {
          if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
          else resolve();
        });
      } catch (_) {
        contextInvalidated = true;
        cleanupOnInvalidation();
        resolve();
      }
    });
  }

  function sendMessage(type, payload) {
    if (!isContextValid()) return Promise.resolve({ ok: false, error: "CONTEXT_INVALIDATED" });
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type, payload }, (res) => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || "";
            if (msg.includes("Extension context invalidated")) {
              contextInvalidated = true;
              cleanupOnInvalidation();
            }
            resolve({ ok: false, error: msg });
            return;
          }
          resolve(res || { ok: false, error: "NO_RESPONSE" });
        });
      } catch (e) {
        contextInvalidated = true;
        cleanupOnInvalidation();
        resolve({ ok: false, error: "CONTEXT_INVALIDATED" });
      }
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

  function showRateLimitError(flag) {
    if (dialog) dialog.setRateLimitError(!!flag);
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
        autoApply: state.autoApply,
        sort: state.sort,
        filters: state.filters,
        hideHomeShorts: state.hideHomeShorts
      });
      dialog.setApiMissing(!state.apiKeyConfigured);
      dialog.open();
    });

    mount.appendChild(filterButton);
    updateBadge();
  }

  function applyClientSide() {
    const filtered = ns.filterManager.applyFilters(state.rawItems, state.filters, state.blockedSet);
    const sorted = ns.sortManager.applySort(filtered, state.sort);
    state.visibleItems = sorted;
    state.totalCount = state.rawItems.length;
  }

  async function renderResults() {
    applyClientSide();
    ns.resultRenderer.render({
      items: state.visibleItems,
      totalCount: state.totalCount,
      blockedSet: state.blockedSet,
      onToggleBlock: handleToggleBlock,
      onLoadMore: handleLoadMore,
      hasMore: !!state.nextPageToken
    });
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
        ns.resultRenderer.renderGuide("API\u30AD\u30FC\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002", () => sendMessage("ytse:openOptions"));
        return false;
      }
      var errMsg = res && res.error ? res.error : "";
      if (/quota|rateLimitExceeded/i.test(errMsg)) {
        showRateLimitError(true);
        ns.resultRenderer.restoreNative();
        return false;
      }
      throw new Error(errMsg || "\u691C\u7D22\u5931\u6557");
    }
    showRateLimitError(false);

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
    if (!isContextValid()) return;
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

    // Rate limiting
    const now = Date.now();
    if (!forceFetch && now - lastSearchTime < SEARCH_COOLDOWN) return;
    lastSearchTime = now;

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
          () => sendMessage("ytse:openOptions")
        );
      } catch (_e) {
        ns.resultRenderer.restoreNative();
      }
      return;
    }

    // Show loading indicator
    ns.resultRenderer.renderLoading();

    const ok = await requestFirstPageIfNeeded(forceFetch);
    if (!ok) return;

    await renderResults();
    await ensureMinimumResults();
  }

  function applyDialogState(next) {
    const prevApiOrder = ns.sortManager.resolveApiOrder(state.sort);
    const prevLang = state.filters.japaneseOnly ? "ja" : "";

    state.enabled = !!next.enabled;
    state.autoApply = !!next.autoApply;
    state.sort = Object.assign({}, next.sort);
    state.filters = Object.assign({}, next.filters);
    state.hideHomeShorts = !!next.hideHomeShorts;

    const nextApiOrder = ns.sortManager.resolveApiOrder(state.sort);
    const nextLang = state.filters.japaneseOnly ? "ja" : "";

    updateBadge();

    const storageData = {
      ytse_enabled: state.enabled,
      ytse_auto_apply: state.autoApply,
      ytse_hide_home_shorts: state.hideHomeShorts
    };

    if (state.autoApply) {
      storageData.ytse_saved_settings = {
        sort: state.sort,
        filters: state.filters,
        hideHomeShorts: state.hideHomeShorts
      };
    }

    return storageSetLocal(storageData).then(async () => {
      if (!state.enabled) {
        ns.resultRenderer.restoreNative();
        return;
      }
      const force = prevApiOrder !== nextApiOrder || prevLang !== nextLang || !state.rawItems.length;
      await runSearch(force);
      applyHomeVisibility();
    });
  }

  function getChannelInfoFromCard(card) {
    const browseId = card.getAttribute("data-ytse-browse-id");
    if (browseId) {
      const link = card.querySelector("yt-content-metadata-view-model a, ytd-channel-name a");
      const title = link ? link.textContent.trim() : "";
      return { channelId: browseId, channelTitle: title };
    }
    return null;
  }

  function applyHomeVisibility() {
    document.querySelectorAll("ytd-rich-item-renderer[data-ytse-annotated]").forEach((card) => {
      const browseId = card.getAttribute("data-ytse-browse-id");
      const contentType = card.getAttribute("data-ytse-content-type");
      const isBlocked = browseId && state.blockedSet.has(browseId);
      const isHiddenShorts = state.hideHomeShorts && contentType === "shorts";
      card.style.display = (isBlocked || isHiddenShorts) ? "none" : "";
    });
  }

  async function injectHomeBlockButtons() {
    if (!isContextValid()) return;
    const cards = document.querySelectorAll("ytd-rich-item-renderer:not([ytse-block-done])");
    if (!cards.length) return;

    state.blockedSet = await ns.blockManager.getBlockedSet();

    cards.forEach((card) => {
      if (card.querySelector("ytd-ad-slot-renderer")) {
        card.setAttribute("ytse-block-done", "1");
        return;
      }

      const info = getChannelInfoFromCard(card);
      if (!info) {
        if (card.hasAttribute("data-ytse-annotated")) {
          card.setAttribute("ytse-block-done", "1");
        }
        return;
      }
      card.setAttribute("ytse-block-done", "1");

      const metaRow = card.querySelector("yt-content-metadata-view-model .yt-content-metadata-view-model__metadata-row");
      const channelNameEl = metaRow || card.querySelector("ytd-channel-name");
      if (!channelNameEl) return;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ytse-home-block-btn";
      btn.textContent = state.blockedSet.has(info.channelId) ? "\u89E3\u9664" : "\u30D6\u30ED\u30C3\u30AF";
      btn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await ns.blockManager.toggle(info.channelId, info.channelTitle);
          state.blockedSet = await ns.blockManager.getBlockedSet();
          const blocked = state.blockedSet.has(info.channelId);
          btn.textContent = blocked ? "\u89E3\u9664" : "\u30D6\u30ED\u30C3\u30AF";
          if (ns.searchInterceptor.isSearchResults()) {
            await renderResults();
          } else {
            applyHomeVisibility();
          }
        } catch (_) {
          if (!isContextValid()) return;
        }
      });

      channelNameEl.appendChild(btn);
    });

    applyHomeVisibility();
  }

  async function refreshChannelBlockButton() {
    if (!isContextValid()) return;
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
      onOpenOptions: () => sendMessage("ytse:openOptions"),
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
          autoApply: state.autoApply,
          sort: Object.assign({}, preset.state.sort || ns.sortManager.DEFAULT_SORT),
          filters: Object.assign({}, preset.state.filters || ns.filterManager.DEFAULT_FILTERS),
          hideHomeShorts: preset.state.hideHomeShorts || false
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
    if (!isContextValid()) return;

    ensureFilterButton();

    try {
      await refreshChannelBlockButton();
    } catch (_) {
      if (!isContextValid()) return;
    }

    try {
      await injectHomeBlockButtons();
    } catch (_) {
      if (!isContextValid()) return;
    }

    if (!routeReady) {
      routeReady = true;
    }

    try {
      await runSearch(false);
    } catch (e) {
      if (!isContextValid()) return;
      console.error("[YTSE] fallback to native due to error:", e);
      ns.resultRenderer.restoreNative();
    }
  }

  async function init() {
    try {
      const stored = await storageGetLocal([
        "ytse_enabled", "ytse_hide_home_shorts", "ytse_auto_apply", "ytse_saved_settings"
      ]);
      state.enabled = stored.ytse_enabled !== false;
      state.hideHomeShorts = !!stored.ytse_hide_home_shorts;
      state.autoApply = !!stored.ytse_auto_apply;

      if (state.autoApply && stored.ytse_saved_settings) {
        const saved = stored.ytse_saved_settings;
        if (saved.sort) state.sort = Object.assign({}, saved.sort);
        if (saved.filters) state.filters = Object.assign({}, ns.filterManager.DEFAULT_FILTERS, saved.filters);
        if (saved.hideHomeShorts !== undefined) state.hideHomeShorts = !!saved.hideHomeShorts;
      }
      state.blockedSet = await ns.blockManager.getBlockedSet();

      setupDialog();
      ensureFilterButton();

      ns.searchInterceptor.onNavigate(onRouteChange);

      observer = new MutationObserver(() => {
        if (contextInvalidated) {
          cleanupOnInvalidation();
          return;
        }
        if (mutationTimer) return;
        mutationTimer = setTimeout(() => {
          mutationTimer = null;
          if (!isContextValid()) return;
          ensureFilterButton();
          injectHomeBlockButtons().catch(() => {});
        }, 300);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      console.error("[YTSE] init failed:", e);
    }
  }

  init();
})();
