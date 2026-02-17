window.YTSE = window.YTSE || {};

window.YTSE.sortManager = (() => {
  const DEFAULT_SORT = {
    dateOrder: "none",
    viewOrder: "none",
    engagementOrder: "none",
    viewSubOrder: "none",
    sortPriority: "views"
  };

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

  function hasActiveSort(sort) {
    return !!sort && (sort.dateOrder !== "none" || sort.viewOrder !== "none" || sort.engagementOrder !== "none" || sort.viewSubOrder !== "none");
  }

  function safeTime(dateStr) {
    const t = new Date(dateStr).getTime();
    return Number.isNaN(t) ? 0 : t;
  }

  function applySort(items, sort) {
    const arr = Array.isArray(items) ? items.slice() : [];
    if (!sort) return arr;

    const comparators = [];

    function addViewComp() {
      if (sort.viewOrder === "high") {
        comparators.push((a, b) => Number(b.viewCount || 0) - Number(a.viewCount || 0));
      } else if (sort.viewOrder === "low") {
        comparators.push((a, b) => Number(a.viewCount || 0) - Number(b.viewCount || 0));
      }
    }
    function addDateComp() {
      if (sort.dateOrder === "new") {
        comparators.push((a, b) => safeTime(b.publishedAt) - safeTime(a.publishedAt));
      } else if (sort.dateOrder === "old") {
        comparators.push((a, b) => safeTime(a.publishedAt) - safeTime(b.publishedAt));
      }
    }
    function addEngComp() {
      if (sort.engagementOrder === "high") {
        comparators.push((a, b) => Number(b.engagementRate || 0) - Number(a.engagementRate || 0));
      } else if (sort.engagementOrder === "low") {
        comparators.push((a, b) => Number(a.engagementRate || 0) - Number(b.engagementRate || 0));
      }
    }
    function addVsrComp() {
      if (sort.viewSubOrder === "high") {
        comparators.push((a, b) => Number(b.viewSubRatio || 0) - Number(a.viewSubRatio || 0));
      } else if (sort.viewSubOrder === "low") {
        comparators.push((a, b) => Number(a.viewSubRatio || 0) - Number(b.viewSubRatio || 0));
      }
    }

    // Cycle order: views → date → engagement → viewSub → views…
    // sortPriority picks the first; remaining follow the cycle
    const cycle = ["views", "date", "engagement", "viewSub"];
    const adders = { views: addViewComp, date: addDateComp, engagement: addEngComp, viewSub: addVsrComp };
    const pri = sort.sortPriority || "views";
    const start = cycle.indexOf(pri);
    for (let i = 0; i < cycle.length; i++) {
      adders[cycle[(start + i) % cycle.length]]();
    }

    if (!comparators.length) return arr;

    arr.sort((a, b) => {
      for (const cmp of comparators) {
        const d = cmp(a, b);
        if (d !== 0) return d;
      }
      return 0;
    });

    return arr;
  }

  return {
    DEFAULT_SORT,
    resolveApiOrder,
    hasActiveSort,
    applySort
  };
})();
