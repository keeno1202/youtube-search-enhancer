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
      comparators.push((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    }
    if (sort.dateOrder === "old") {
      comparators.push((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());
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
