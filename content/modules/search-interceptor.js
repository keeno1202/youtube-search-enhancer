window.YTSE = window.YTSE || {};

window.YTSE.searchInterceptor = (() => {
  const listeners = new Set();
  let started = false;

  function getQuery() {
    const u = new URL(location.href);
    return (u.searchParams.get("search_query") || "").trim();
  }

  function isSearchResults() {
    return location.pathname === "/results";
  }

  function isChannelPage() {
    return /^\/(@|channel\/|c\/|user\/)/.test(location.pathname);
  }

  function emit() {
    const payload = {
      href: location.href,
      query: getQuery(),
      isSearchResults: isSearchResults(),
      isChannelPage: isChannelPage()
    };
    listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch (e) {
        console.error("[YTSE] route callback error:", e);
      }
    });
  }

  function patchHistory() {
    if (window.__YTSE_HISTORY_PATCHED__) return;
    window.__YTSE_HISTORY_PATCHED__ = true;

    ["pushState", "replaceState"].forEach((method) => {
      const original = history[method];
      history[method] = function patchedHistory() {
        const r = original.apply(this, arguments);
        window.dispatchEvent(new Event("ytse-locationchange"));
        return r;
      };
    });
  }

  function start() {
    if (started) return;
    started = true;
    patchHistory();

    window.addEventListener("yt-navigate-finish", emit);
    window.addEventListener("popstate", emit);
    window.addEventListener("ytse-locationchange", emit);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) emit();
    });
    emit();
  }

  function onNavigate(handler) {
    listeners.add(handler);
    start();
    return () => listeners.delete(handler);
  }

  return {
    onNavigate,
    getQuery,
    isSearchResults,
    isChannelPage
  };
})();
