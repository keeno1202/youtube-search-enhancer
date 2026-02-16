window.YTSE = window.YTSE || {};

window.YTSE.sortManager = (() => {
  const DEFAULT_SORT = {
    dateOrder: "none",
    viewOrder: "none"
  };

  function resolveApiOrder(sort) {
    if (sort && sort.viewOrder === "high") return "viewCount";
    if (sort && sort.dateOrder === "new") return "date";
    return "relevance";
  }

  function hasActiveSort(sort) {
    return !!sort && (sort.dateOrder !== "none" || sort.viewOrder !== "none");
  }

  function safeTime(dateStr) {
    const t = new Date(dateStr).getTime();
    return Number.isNaN(t) ? 0 : t;
  }

  function applySort(items, sort) {
    const arr = Array.isArray(items) ? items.slice() : [];
    if (!sort) return arr;

    const comparators = [];

    if (sort.viewOrder === "high") {
      comparators.push((a, b) => Number(b.viewCount || 0) - Number(a.viewCount || 0));
    }
    if (sort.viewOrder === "low") {
      comparators.push((a, b) => Number(a.viewCount || 0) - Number(b.viewCount || 0));
    }
    if (sort.dateOrder === "new") {
      comparators.push((a, b) => safeTime(b.publishedAt) - safeTime(a.publishedAt));
    }
    if (sort.dateOrder === "old") {
      comparators.push((a, b) => safeTime(a.publishedAt) - safeTime(b.publishedAt));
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
