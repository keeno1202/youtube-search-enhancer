window.YTSE = window.YTSE || {};

window.YTSE.filterManager = (() => {
  const JP_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
  const VIEW_MULTIPLIERS = {
    count: 1,
    man: 10000,
    oku: 100000000
  };

  const DEFAULT_FILTERS = {
    viewsMin: "",
    viewsMinUnit: "count",
    viewsMax: "",
    viewsMaxUnit: "count",
    uploadDate: "none",
    dateFrom: "",
    dateTo: "",
    videoType: "all",
    durationMin: "",
    durationMax: "",
    subscriberMin: "",
    subscriberMax: "",
    japaneseOnly: false,
    excludeKeywords: "",
    onlyHighEngagement: false,
    onlyHighViewSub: false
  };

  function parseNum(value) {
    if (value === "" || value === null || value === undefined) return null;
    const n = Number(String(value).replace(/[^\d]/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  function toViewCount(value, unit) {
    const n = parseNum(value);
    if (n === null) return null;
    return n * (VIEW_MULTIPLIERS[unit] || 1);
  }

  function splitKeywords(v) {
    return String(v || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => x.toLowerCase());
  }

  function matchDateRange(publishedAt, dateFrom, dateTo) {
    if (!dateFrom && !dateTo) return true;
    const p = new Date(publishedAt);
    if (Number.isNaN(p.getTime())) return false;
    if (dateFrom) {
      const from = new Date(dateFrom);
      if (!Number.isNaN(from.getTime())) {
        from.setHours(0, 0, 0, 0);
        if (p < from) return false;
      }
    }
    if (dateTo) {
      const to = new Date(dateTo);
      if (!Number.isNaN(to.getTime())) {
        to.setHours(23, 59, 59, 999);
        if (p > to) return false;
      }
    }
    return true;
  }

  function matchUploadDate(publishedAt, mode) {
    if (!mode || mode === "none" || mode === "custom") return true;
    const p = new Date(publishedAt);
    if (Number.isNaN(p.getTime())) return false;
    const now = new Date();

    if (mode === "today") {
      return p.getFullYear() === now.getFullYear() &&
        p.getMonth() === now.getMonth() &&
        p.getDate() === now.getDate();
    }

    if (mode === "thisWeek") {
      const d = new Date(now);
      const day = d.getDay();
      const diff = day === 0 ? 6 : day - 1;
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - diff);
      return p >= d;
    }

    if (mode === "thisMonth") {
      return p.getFullYear() === now.getFullYear() && p.getMonth() === now.getMonth();
    }

    if (mode === "thisYear") {
      return p.getFullYear() === now.getFullYear();
    }

    const ms = {
      within1w: 7 * 24 * 60 * 60 * 1000,
      within1m: 30 * 24 * 60 * 60 * 1000,
      within3m: 90 * 24 * 60 * 60 * 1000,
      within6m: 180 * 24 * 60 * 60 * 1000,
      within1y: 365 * 24 * 60 * 60 * 1000
    }[mode];

    if (!ms) return true;
    return p.getTime() >= now.getTime() - ms;
  }

  function validate(filters) {
    const errors = [];
    const vMin = toViewCount(filters.viewsMin, filters.viewsMinUnit);
    const vMax = toViewCount(filters.viewsMax, filters.viewsMaxUnit);
    const dMin = parseNum(filters.durationMin);
    const dMax = parseNum(filters.durationMax);
    const sMin = parseNum(filters.subscriberMin);
    const sMax = parseNum(filters.subscriberMax);

    if (vMin !== null && vMax !== null && vMax <= vMin) {
      errors.push("再生数: 最大値は最小値より大きくしてください。");
    }
    if (dMin !== null && dMax !== null && dMax <= dMin) {
      errors.push("動画の長さ: 最大値は最小値より大きくしてください。");
    }
    if (sMin !== null && sMax !== null && sMax <= sMin) {
      errors.push("登録者数: 最大値は最小値より大きくしてください。");
    }
    if (filters.uploadDate === "custom" && filters.dateFrom && filters.dateTo) {
      const from = new Date(filters.dateFrom);
      const to = new Date(filters.dateTo);
      if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to < from) {
        errors.push("日付範囲: 終了日は開始日以降にしてください。");
      }
    }
    return errors;
  }

  function hasActiveFilters(filters) {
    const f = filters || DEFAULT_FILTERS;
    return (
      f.viewsMin !== "" ||
      f.viewsMax !== "" ||
      f.uploadDate !== "none" ||
      f.videoType !== "all" ||
      f.durationMin !== "" ||
      f.durationMax !== "" ||
      f.subscriberMin !== "" ||
      f.subscriberMax !== "" ||
      !!f.japaneseOnly ||
      String(f.excludeKeywords || "").trim() !== "" ||
      !!f.onlyHighEngagement ||
      !!f.onlyHighViewSub
    );
  }

  function computeMetricAverages(items) {
    var engSum = 0, engCount = 0, vsrSum = 0, vsrCount = 0;
    (items || []).forEach(function (it) {
      if (it.engagementRate > 0) { engSum += it.engagementRate; engCount++; }
      if (it.viewSubRatio > 0) { vsrSum += it.viewSubRatio; vsrCount++; }
    });
    return {
      avgEngagement: engCount > 0 ? engSum / engCount : 0,
      avgViewSub: vsrCount > 0 ? vsrSum / vsrCount : 0
    };
  }

  function applyFilters(items, filters, blockedSet) {
    const f = Object.assign({}, DEFAULT_FILTERS, filters || {});
    const vMin = toViewCount(f.viewsMin, f.viewsMinUnit);
    const vMax = toViewCount(f.viewsMax, f.viewsMaxUnit);
    const dMin = parseNum(f.durationMin);
    const dMax = parseNum(f.durationMax);
    const sMin = parseNum(f.subscriberMin);
    const sMax = parseNum(f.subscriberMax);
    const keywords = splitKeywords(f.excludeKeywords);
    const blocked = blockedSet || new Set();
    const needMetrics = !!f.onlyHighEngagement || !!f.onlyHighViewSub;
    const metricAvg = needMetrics ? computeMetricAverages(items) : null;

    return (items || []).filter((item) => {
      if (!item) return false;
      if (blocked.has(item.channelId)) return false;

      const views = Number(item.viewCount || 0);
      if (vMin !== null && views < vMin) return false;
      if (vMax !== null && views > vMax) return false;

      if (!matchUploadDate(item.publishedAt, f.uploadDate)) return false;
      if (f.uploadDate === "custom" && !matchDateRange(item.publishedAt, f.dateFrom, f.dateTo)) return false;

      const isShort = !!item.isShort || (item.url && item.url.includes("/shorts/"));
      if (f.videoType === "shorts" && !isShort) return false;
      if (f.videoType === "regular" && isShort) return false;

      const durationMinVal = Number(dMin);
      const durationMaxVal = Number(dMax);
      const duration = Number(item.durationSec || 0) / 60;
      if (!Number.isNaN(durationMinVal) && f.durationMin !== "" && duration < durationMinVal) return false;
      if (!Number.isNaN(durationMaxVal) && f.durationMax !== "" && duration > durationMaxVal) return false;

      if (sMin !== null || sMax !== null) {
        const subs = Number(item.subscriberCount || 0);
        if (item.hiddenSubscriberCount) return false;
        if (sMin !== null && subs < sMin) return false;
        if (sMax !== null && subs > sMax) return false;
      }

      if (f.japaneseOnly && !JP_RE.test(String(item.title || ""))) return false;

      if (keywords.length) {
        const t = String(item.title || "").toLowerCase();
        const c = String(item.channelTitle || "").toLowerCase();
        if (keywords.some((k) => t.includes(k) || c.includes(k))) return false;
      }

      if (needMetrics) {
        if (f.onlyHighEngagement) {
          if (item.engagementRate <= 0 || metricAvg.avgEngagement <= 0 ||
              item.engagementRate < metricAvg.avgEngagement * 2) return false;
        }
        if (f.onlyHighViewSub) {
          if (item.viewSubRatio < 0 || metricAvg.avgViewSub <= 0 ||
              item.viewSubRatio < metricAvg.avgViewSub * 2) return false;
        }
      }

      return true;
    });
  }

  return {
    DEFAULT_FILTERS,
    validate,
    hasActiveFilters,
    applyFilters
  };
})();
