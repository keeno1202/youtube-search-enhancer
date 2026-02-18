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
  let searchGeneration = 0;

  function isContextValid() {
    try {
      return !contextInvalidated && !!chrome.runtime && !!chrome.runtime.id;
    } catch (_) {
      contextInvalidated = true;
      cleanupOnInvalidation();
      return false;
    }
  }

  function showInvalidatedBanner() {
    if (document.getElementById("ytse-invalidated-banner")) return;
    var banner = document.createElement("div");
    banner.id = "ytse-invalidated-banner";
    banner.className = "ytse-invalidated-banner";
    var text = document.createElement("span");
    text.textContent = "\u62E1\u5F35\u6A5F\u80FD\u304C\u66F4\u65B0\u3055\u308C\u307E\u3057\u305F\u3002\u30DA\u30FC\u30B8\u3092\u518D\u8AAD\u307F\u8FBC\u307F\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
    var reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.textContent = "\u518D\u8AAD\u307F\u8FBC\u307F";
    reloadBtn.addEventListener("click", function () { location.reload(); });
    var dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.textContent = "\u2715";
    dismissBtn.addEventListener("click", function () { banner.remove(); });
    banner.appendChild(text);
    banner.appendChild(reloadBtn);
    banner.appendChild(dismissBtn);
    document.body.appendChild(banner);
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
    showInvalidatedBanner();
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

  function fmtChipCount(n) {
    var v = Number(n);
    if (v >= 100000000) return (v / 100000000).toFixed(1).replace(/\.0$/, "") + "\u5104";
    if (v >= 10000) return (v / 10000).toFixed(1).replace(/\.0$/, "") + "\u4E07";
    return v.toLocaleString();
  }

  function buildChipLabels() {
    var labels = [];
    if (state.sort.viewOrder === "high") labels.push("\u518D\u751F\u6570: \u591A\u3044\u9806");
    else if (state.sort.viewOrder === "low") labels.push("\u518D\u751F\u6570: \u5C11\u306A\u3044\u9806");
    if (state.sort.dateOrder === "new") labels.push("\u6295\u7A3F\u65E5: \u65B0\u3057\u3044\u9806");
    else if (state.sort.dateOrder === "old") labels.push("\u6295\u7A3F\u65E5: \u53E4\u3044\u9806");
    if (state.sort.engagementOrder === "high") labels.push("\u30A8\u30F3\u30B2\u30FC\u30B8\u30E1\u30F3\u30C8: \u9AD8\u3044\u9806");
    else if (state.sort.engagementOrder === "low") labels.push("\u30A8\u30F3\u30B2\u30FC\u30B8\u30E1\u30F3\u30C8: \u4F4E\u3044\u9806");
    if (state.sort.viewSubOrder === "high") labels.push("\u518D\u751F/\u767B\u9332\u8005\u6BD4: \u9AD8\u3044\u9806");
    else if (state.sort.viewSubOrder === "low") labels.push("\u518D\u751F/\u767B\u9332\u8005\u6BD4: \u4F4E\u3044\u9806");
    var f = state.filters;
    if (f.viewsMin || f.viewsMax) {
      var vMin = f.viewsMin ? fmtChipCount(f.viewsMin) : "";
      var vMax = f.viewsMax ? fmtChipCount(f.viewsMax) : "";
      if (vMin && vMax) labels.push("\u518D\u751F\u6570: " + vMin + "\u301C" + vMax + "\u56DE");
      else if (vMin) labels.push("\u518D\u751F\u6570: " + vMin + "\u56DE\u4EE5\u4E0A");
      else if (vMax) labels.push("\u518D\u751F\u6570: " + vMax + "\u56DE\u4EE5\u4E0B");
    }
    if (f.uploadDate && f.uploadDate !== "none") {
      var dl = { today: "\u4ECA\u65E5", thisWeek: "\u4ECA\u9031", thisMonth: "\u4ECA\u6708", thisYear: "\u4ECA\u5E74",
        within1w: "1\u9031\u9593\u4EE5\u5185", within1m: "1\u30F6\u6708\u4EE5\u5185", within3m: "3\u30F6\u6708\u4EE5\u5185",
        within6m: "\u534A\u5E74\u4EE5\u5185", within1y: "1\u5E74\u4EE5\u5185", custom: "\u30AB\u30B9\u30BF\u30E0\u671F\u9593" };
      labels.push("\u6295\u7A3F\u65E5: " + (dl[f.uploadDate] || f.uploadDate));
    }
    if (f.videoType && f.videoType !== "all") {
      labels.push(f.videoType === "shorts" ? "\u30B7\u30E7\u30FC\u30C8\u52D5\u753B" : "\u6A2A\u52D5\u753B");
    }
    if (f.durationMin || f.durationMax) {
      if (f.durationMin && f.durationMax) labels.push("\u9577\u3055: " + f.durationMin + "\u301C" + f.durationMax + "\u5206");
      else if (f.durationMin) labels.push("\u9577\u3055: " + f.durationMin + "\u5206\u4EE5\u4E0A");
      else if (f.durationMax) labels.push("\u9577\u3055: " + f.durationMax + "\u5206\u4EE5\u4E0B");
    }
    if (f.subscriberMin || f.subscriberMax) {
      var sMin = f.subscriberMin ? fmtChipCount(f.subscriberMin) : "";
      var sMax = f.subscriberMax ? fmtChipCount(f.subscriberMax) : "";
      if (sMin && sMax) labels.push("\u767B\u9332\u8005: " + sMin + "\u301C" + sMax + "\u4EBA");
      else if (sMin) labels.push("\u767B\u9332\u8005: " + sMin + "\u4EBA\u4EE5\u4E0A");
      else if (sMax) labels.push("\u767B\u9332\u8005: " + sMax + "\u4EBA\u4EE5\u4E0B");
    }
    if (f.japaneseOnly) labels.push("\u65E5\u672C\u8A9E\u306E\u307F");
    if (f.excludeKeywords) labels.push("\u9664\u5916: " + f.excludeKeywords);
    if (f.onlyHighEngagement) labels.push("\u9AD8\u30A8\u30F3\u30B2\u30FC\u30B8\u30E1\u30F3\u30C8");
    if (f.onlyHighViewSub) labels.push("\u9AD8\u518D\u751F/\u767B\u9332\u8005\u6BD4");
    return labels;
  }

  async function refreshApiKeyStatus() {
    const res = await sendMessage("ytse:getApiKeyStatus");
    state.apiKeyConfigured = !!(res && res.ok && res.configured);
  }

  async function openFilterDialog() {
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
  }

  function ensureFilterButton() {
    const refEl = document.querySelector(ns.selectors.filterButtonMountRef || "#voice-search-button");
    const correctParent = refEl ? refEl.parentElement : null;
    const isInCorrectPlace = filterButton && filterButton.isConnected
      && correctParent && filterButton.parentElement === correctParent;

    if (isInCorrectPlace) return;

    // Remove old button if it exists in the wrong place
    if (filterButton && filterButton.isConnected) {
      filterButton.remove();
    }

    filterButton = document.createElement("button");
    filterButton.type = "button";
    filterButton.className = "ytse-filter-button";
    filterButton.textContent = "\u691C\u7D22\u30AA\u30D7\u30B7\u30E7\u30F3";

    filterBadge = document.createElement("span");
    filterBadge.className = "ytse-filter-badge";
    filterBadge.style.display = "none";
    filterButton.appendChild(filterBadge);

    filterButton.addEventListener("click", openFilterDialog);

    if (refEl && correctParent) {
      correctParent.insertBefore(filterButton, refEl.nextSibling);
    } else {
      const fallback = document.querySelector(ns.selectors.filterButtonMountFallback || "ytd-masthead #center");
      if (fallback) {
        fallback.appendChild(filterButton);
      } else {
        filterButton.classList.add("ytse-floating-btn");
        document.body.appendChild(filterButton);
      }
    }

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
    ns.resultRenderer.setChips(buildChipLabels());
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

      if (!res || !res.ok) {
        if (res && /quota|rateLimitExceeded/i.test(res.error || "")) {
          showRateLimitError(true);
        }
        return false;
      }

      const MAX_RAW_ITEMS = 500;
      state.rawItems = dedupe([...(state.rawItems || []), ...(res.data.items || [])]);
      if (state.rawItems.length > MAX_RAW_ITEMS) {
        state.rawItems = state.rawItems.slice(0, MAX_RAW_ITEMS);
        state.nextPageToken = null;
      } else {
        state.nextPageToken = res.data.nextPageToken || null;
      }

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

    // Generation counter: cancel stale searches
    const gen = ++searchGeneration;

    if (state.query !== query) {
      state.query = query;
      state.rawItems = [];
      state.visibleItems = [];
      state.nextPageToken = null;
      state.currentApiOrder = null;
      state.currentLang = "";
    }

    await refreshApiKeyStatus();
    if (gen !== searchGeneration) return;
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
    if (gen !== searchGeneration) return;
    if (!ok) return;

    await renderResults();
    if (gen !== searchGeneration) return;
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
      if (force) {
        await runSearch(true);
      } else if (state.rawItems.length) {
        await renderResults();
        await ensureMinimumResults();
      }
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
        // Don't mark as done - card-annotator may re-annotate with browseId later
        // after YouTube's Polymer data finishes hydrating (SPA navigation timing)
        return;
      }

      const metaRow = card.querySelector("yt-content-metadata-view-model .yt-content-metadata-view-model__metadata-row");
      const channelNameEl = metaRow || card.querySelector("ytd-channel-name");
      if (!channelNameEl) return; // Don't mark done - parent may appear after YouTube finishes rendering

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
      // Mark done only AFTER button is successfully appended
      card.setAttribute("ytse-block-done", "1");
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
          try { ns.resultRenderer.restoreNative(); } catch (_) {}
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

  function resetHomeBlockButtons() {
    document.querySelectorAll("ytd-rich-item-renderer[ytse-block-done]").forEach((card) => {
      card.removeAttribute("ytse-block-done");
      var oldBtn = card.querySelector(".ytse-home-block-btn");
      if (oldBtn) oldBtn.remove();
    });
  }

  async function onRouteChange() {
    if (!isContextValid()) return;

    ensureFilterButton();

    // Reset home block buttons on every navigation so they get reprocessed
    resetHomeBlockButtons();

    try {
      await refreshChannelBlockButton();
    } catch (_) {
      if (!isContextValid()) return;
    }

    // Don't inject immediately - YouTube's SPA navigation may still be updating
    // card content and card-annotator needs time to re-annotate with browseId.
    // Use staggered retries after card-annotator has had time to process.
    setTimeout(() => { injectHomeBlockButtons().catch(() => {}); }, 300);
    setTimeout(() => { injectHomeBlockButtons().catch(() => {}); }, 800);
    setTimeout(() => { injectHomeBlockButtons().catch(() => {}); }, 1500);
    setTimeout(() => { injectHomeBlockButtons().catch(() => {}); }, 3000);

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

  // Listen for popup messages
  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "ytse:openDialog") {
        if (dialog) openFilterDialog();
        sendResponse({ ok: true });
      }
      if (msg && msg.type === "ytse:setEnabled") {
        state.enabled = !!msg.enabled;
        if (!state.enabled) {
          ns.resultRenderer.restoreNative();
        } else if (ns.searchInterceptor.isSearchResults()) {
          runSearch(false).catch(() => {});
        }
        sendResponse({ ok: true });
      }
    });
  } catch (_) {}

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
      observer.observe(document.documentElement, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ["data-ytse-annotated"]
      });
    } catch (e) {
      console.error("[YTSE] init failed:", e);
    }
  }

  init();
})();
