window.YTSE = window.YTSE || {};

window.YTSE.resultRenderer = (() => {
  let root = null;
  let listEl = null;
  let countEl = null;
  let chipsEl = null;
  let moreBtn = null;
  let nativeContainer = null;
  let originalDisplay = "";

  function firstMatch(selectors) {
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el) return el;
    }
    return null;
  }

  function clearChildren(el) {
    el.replaceChildren();
  }

  function formatViews(v) {
    return `${Number(v || 0).toLocaleString()} 回視聴`;
  }

  function formatDuration(sec) {
    const s = Number(sec || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = Math.floor(s % 60);
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function formatSubscribers(n) {
    const v = Number(n || 0);
    if (v >= 100000000) return `${(v / 100000000).toFixed(1).replace(/\.0$/, "")}\u5104\u4EBA`;
    if (v >= 10000) return `${(v / 10000).toFixed(1).replace(/\.0$/, "")}\u4E07\u4EBA`;
    return `${v.toLocaleString()}\u4EBA`;
  }

  function formatDate(v) {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("ja-JP");
  }

  function formatEngagement(rate) {
    if (rate <= 0) return null;
    const pct = rate * 100;
    if (pct >= 10) return pct.toFixed(1) + "%";
    if (pct >= 1) return pct.toFixed(2) + "%";
    return pct.toFixed(3) + "%";
  }

  function formatViewSubRatio(ratio) {
    if (ratio < 0) return null;
    if (ratio >= 100) return "x" + Math.round(ratio);
    if (ratio >= 10) return "x" + ratio.toFixed(1);
    return "x" + ratio.toFixed(2);
  }

  function engagementRank(rate, avg) {
    if (rate <= 0 || avg <= 0) return "";
    if (rate >= avg * 2) return "high";
    if (rate >= avg * 0.8) return "mid";
    return "low";
  }

  function viewSubRank(ratio, avg) {
    if (ratio < 0 || avg <= 0) return "";
    if (ratio >= avg * 2) return "high";
    if (ratio >= avg * 0.8) return "mid";
    return "low";
  }

  function ensureRoot() {
    const selectors = window.YTSE.selectors;
    const primary = firstMatch(selectors.searchPrimaryCandidates || []);
    nativeContainer = firstMatch(selectors.nativeResultsCandidates || []);
    if (!primary || !nativeContainer) return false;

    if (!root || !root.isConnected) {
      if (root && root.parentElement) root.parentElement.removeChild(root);
      root = document.createElement("section");
      root.id = "ytse-results-root";

      countEl = document.createElement("div");
      countEl.className = "ytse-result-count";
      root.appendChild(countEl);

      chipsEl = document.createElement("div");
      chipsEl.className = "ytse-filter-chips";
      root.appendChild(chipsEl);

      listEl = document.createElement("div");
      listEl.className = "ytse-list";
      root.appendChild(listEl);

      moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "ytse-load-more";
      moreBtn.textContent = "もっと読み込む";
      root.appendChild(moreBtn);

      primary.insertBefore(root, nativeContainer);
    }

    if (nativeContainer.style.display !== "none") {
      originalDisplay = nativeContainer.style.display || "";
    }
    nativeContainer.style.display = "none";

    return true;
  }

  function restoreNative() {
    if (nativeContainer) nativeContainer.style.display = originalDisplay;
    if (root && root.parentElement) root.parentElement.removeChild(root);
    root = null;
    listEl = null;
    countEl = null;
    chipsEl = null;
    moreBtn = null;
    nativeContainer = null;
    originalDisplay = "";
  }

  function makeCard(item, blockedSet, onToggleBlock, avgEngagement, avgViewSub) {
    const card = document.createElement("article");
    card.className = "ytse-card";

    const thumbLink = document.createElement("a");
    thumbLink.className = "ytse-thumb-link";
    thumbLink.href = item.url && item.url.startsWith("https://www.youtube.com/") ? item.url : "#";

    const img = document.createElement("img");
    img.className = "ytse-thumb";
    const thumbUrl = item.thumbnailUrl || "";
    img.src = /^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com|i[0-9]*\.ytimg\.com)\//.test(thumbUrl) ? thumbUrl : "";
    img.alt = item.title || "";
    img.loading = "lazy";
    thumbLink.appendChild(img);

    const durationBadge = document.createElement("span");
    durationBadge.className = "ytse-duration-badge";
    durationBadge.textContent = formatDuration(item.durationSec);
    thumbLink.appendChild(durationBadge);

    const body = document.createElement("div");
    body.className = "ytse-body";

    const title = document.createElement("a");
    title.className = "ytse-title";
    title.href = item.url && item.url.startsWith("https://www.youtube.com/") ? item.url : "#";
    title.textContent = item.title || "(タイトルなし)";

    const channelRow = document.createElement("div");
    channelRow.className = "ytse-channel-row";

    const channel = document.createElement("a");
    channel.className = "ytse-channel";
    const safeChId = /^UC[a-zA-Z0-9_-]+$/.test(item.channelId) ? item.channelId : "";
    channel.href = safeChId ? `https://www.youtube.com/channel/${safeChId}` : "#";
    channel.textContent = item.channelTitle || "";

    const blockBtn = document.createElement("button");
    blockBtn.type = "button";
    blockBtn.className = "ytse-block-btn";
    blockBtn.textContent = blockedSet && blockedSet.has(item.channelId) ? "ブロック解除" : "ブロック";
    blockBtn.addEventListener("click", () => {
      if (onToggleBlock) onToggleBlock(item.channelId, item.channelTitle);
    });

    const meta = document.createElement("div");
    meta.className = "ytse-meta";
    meta.textContent = `${formatViews(item.viewCount)} \u30FB ${formatDate(item.publishedAt)}`;

    channelRow.appendChild(channel);

    if (item.subscriberCount >= 0 && !item.hiddenSubscriberCount) {
      const subCount = document.createElement("span");
      subCount.className = "ytse-sub-count";
      subCount.textContent = formatSubscribers(item.subscriberCount);
      channelRow.appendChild(subCount);
    }

    channelRow.appendChild(blockBtn);

    body.appendChild(title);
    body.appendChild(channelRow);
    body.appendChild(meta);

    // Analytics metrics row
    const metrics = document.createElement("div");
    metrics.className = "ytse-metrics";

    const engText = formatEngagement(item.engagementRate);
    if (engText) {
      const engBadge = document.createElement("span");
      const rank = engagementRank(item.engagementRate, avgEngagement);
      engBadge.className = "ytse-metric ytse-metric-eng" + (rank ? " ytse-rank-" + rank : "");
      engBadge.textContent = engText;
      engBadge.title = `\u30A8\u30F3\u30B2\u30FC\u30B8\u30E1\u30F3\u30C8\u7387 (\u3044\u3044\u306D${Number(item.likeCount || 0).toLocaleString()} + \u30B3\u30E1\u30F3\u30C8${Number(item.commentCount || 0).toLocaleString()}) / \u518D\u751F${Number(item.viewCount || 0).toLocaleString()}`;
      metrics.appendChild(engBadge);
    }

    const vsrText = formatViewSubRatio(item.viewSubRatio);
    if (vsrText) {
      const vsrBadge = document.createElement("span");
      const rank = viewSubRank(item.viewSubRatio, avgViewSub);
      vsrBadge.className = "ytse-metric ytse-metric-vsr" + (rank ? " ytse-rank-" + rank : "");
      vsrBadge.textContent = vsrText;
      vsrBadge.title = `\u518D\u751F/\u767B\u9332\u8005\u6BD4 (${Number(item.viewCount || 0).toLocaleString()}\u56DE / ${Number(item.subscriberCount || 0).toLocaleString()}\u4EBA)`;
      metrics.appendChild(vsrBadge);
    }

    if (metrics.childNodes.length > 0) {
      body.appendChild(metrics);
    }

    card.appendChild(thumbLink);
    card.appendChild(body);
    return card;
  }

  function computeAverages(items) {
    let engSum = 0, engCount = 0, vsrSum = 0, vsrCount = 0;
    (items || []).forEach((it) => {
      if (it.engagementRate > 0) { engSum += it.engagementRate; engCount++; }
      if (it.viewSubRatio > 0) { vsrSum += it.viewSubRatio; vsrCount++; }
    });
    return {
      avgEngagement: engCount > 0 ? engSum / engCount : 0,
      avgViewSub: vsrCount > 0 ? vsrSum / vsrCount : 0
    };
  }

  function render({ items, totalCount, blockedSet, onToggleBlock, onLoadMore, hasMore }) {
    if (!ensureRoot()) throw new Error("検索結果コンテナの取得に失敗しました。");

    clearChildren(listEl);
    const visibleCount = (items || []).length;
    const total = typeof totalCount === "number" ? totalCount : visibleCount;
    const excluded = total - visibleCount;
    countEl.textContent = excluded > 0
      ? `${total}件中 ${visibleCount}件表示（${excluded}件除外）`
      : `${visibleCount} 件の結果`;

    if (!items || !items.length) {
      const empty = document.createElement("p");
      empty.className = "ytse-empty";
      empty.textContent = excluded > 0
        ? "\u6761\u4EF6\u306B\u4E00\u81F4\u3059\u308B\u7D50\u679C\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u30D5\u30A3\u30EB\u30BF\u30FC\u6761\u4EF6\u3092\u7DE9\u3081\u3066\u307F\u3066\u304F\u3060\u3055\u3044\u3002"
        : "\u6761\u4EF6\u306B\u4E00\u81F4\u3059\u308B\u7D50\u679C\u304C\u3042\u308A\u307E\u305B\u3093\u3002";
      listEl.appendChild(empty);
    } else {
      const { avgEngagement, avgViewSub } = computeAverages(items);
      const frag = document.createDocumentFragment();
      items.forEach((item) => frag.appendChild(makeCard(item, blockedSet, onToggleBlock, avgEngagement, avgViewSub)));
      listEl.appendChild(frag);
    }

    if (hasMore) {
      moreBtn.style.display = "inline-flex";
      moreBtn.onclick = () => {
        if (onLoadMore) onLoadMore();
      };
    } else {
      moreBtn.style.display = "none";
      moreBtn.onclick = null;
    }
  }

  function renderGuide(message, onOpenOptions) {
    if (!ensureRoot()) return;
    clearChildren(listEl);
    clearChildren(chipsEl);
    countEl.textContent = "0 件の結果";

    const p = document.createElement("p");
    p.className = "ytse-guide";
    p.textContent = message;
    listEl.appendChild(p);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ytse-open-options";
    btn.textContent = "設定画面を開く";
    btn.addEventListener("click", () => {
      if (onOpenOptions) onOpenOptions();
    });
    listEl.appendChild(btn);

    moreBtn.style.display = "none";
  }

  function renderLoading() {
    if (!ensureRoot()) return;
    clearChildren(listEl);
    clearChildren(chipsEl);
    countEl.textContent = "";

    const spinner = document.createElement("div");
    spinner.className = "ytse-loading";
    const dot1 = document.createElement("span");
    const dot2 = document.createElement("span");
    const dot3 = document.createElement("span");
    spinner.appendChild(dot1);
    spinner.appendChild(dot2);
    spinner.appendChild(dot3);

    const text = document.createElement("p");
    text.className = "ytse-loading-text";
    text.textContent = "\u691C\u7D22\u4E2D\u2026";

    listEl.appendChild(spinner);
    listEl.appendChild(text);
    moreBtn.style.display = "none";
  }

  function setChips(labels) {
    if (!chipsEl) return;
    clearChildren(chipsEl);
    (labels || []).forEach(function (text) {
      var chip = document.createElement("span");
      chip.className = "ytse-chip";
      chip.textContent = text;
      chipsEl.appendChild(chip);
    });
  }

  return {
    render,
    renderGuide,
    renderLoading,
    restoreNative,
    setChips
  };
})();
