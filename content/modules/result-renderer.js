window.YTSE = window.YTSE || {};

window.YTSE.resultRenderer = (() => {
  let root = null;
  let listEl = null;
  let countEl = null;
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
    while (el.firstChild) el.removeChild(el.firstChild);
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
      originalDisplay = nativeContainer.style.display;
      nativeContainer.style.display = "none";
    }

    return true;
  }

  function restoreNative() {
    if (nativeContainer) nativeContainer.style.display = originalDisplay;
    if (root && root.parentElement) root.parentElement.removeChild(root);
    root = null;
    listEl = null;
    countEl = null;
    moreBtn = null;
    nativeContainer = null;
  }

  function makeCard(item, blockedSet, onToggleBlock) {
    const card = document.createElement("article");
    card.className = "ytse-card";

    const thumbLink = document.createElement("a");
    thumbLink.className = "ytse-thumb-link";
    thumbLink.href = item.url;

    const img = document.createElement("img");
    img.className = "ytse-thumb";
    img.src = item.thumbnailUrl || "";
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
    title.href = item.url;
    title.textContent = item.title || "(タイトルなし)";

    const channelRow = document.createElement("div");
    channelRow.className = "ytse-channel-row";

    const channel = document.createElement("a");
    channel.className = "ytse-channel";
    channel.href = `https://www.youtube.com/channel/${item.channelId}`;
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
    meta.textContent = `${formatViews(item.viewCount)} ・ ${formatDate(item.publishedAt)}`;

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

    card.appendChild(thumbLink);
    card.appendChild(body);
    return card;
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
      empty.textContent = "条件に一致する結果がありません。";
      listEl.appendChild(empty);
    } else {
      items.forEach((item) => listEl.appendChild(makeCard(item, blockedSet, onToggleBlock)));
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

  return {
    render,
    renderGuide,
    renderLoading,
    restoreNative
  };
})();
