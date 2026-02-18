// Runs in MAIN world to extract browseId and content type from YouTube's Polymer data
// and expose them as DOM attributes readable by the ISOLATED world content script.
(() => {
  function extractBrowseId(data) {
    try {
      // Path 1: videoRenderer (legacy)
      const runs = data?.content?.videoRenderer?.ownerText?.runs;
      if (runs && runs[0]) {
        const bid = runs[0]?.navigationEndpoint?.browseEndpoint?.browseId;
        if (bid && bid.startsWith("UC")) return bid;
      }
      // Path 2: richItemRenderer wrapper (legacy)
      const content = data?.content;
      if (content) {
        const renderer = content.videoRenderer || content.reelItemRenderer || content.shortsLockupViewModel;
        if (renderer) {
          const ownerRuns = renderer.ownerText?.runs || renderer.shortBylineText?.runs || [];
          for (const run of ownerRuns) {
            const bid = run?.navigationEndpoint?.browseEndpoint?.browseId;
            if (bid && bid.startsWith("UC")) return bid;
          }
        }
      }
      // Path 3: lockupViewModel (2025+ format)
      const lvm = content?.lockupViewModel;
      if (lvm) {
        const rows = lvm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows;
        if (rows) {
          for (const row of rows) {
            const parts = row.metadataParts;
            if (!parts) continue;
            for (const part of parts) {
              const bid = part?.text?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint?.browseId;
              if (bid && bid.startsWith("UC")) return bid;
            }
          }
        }
      }
      // Path 4: fallback - string search
      const snippet = JSON.stringify(content || data?.originalData || "").slice(0, 10000);
      const m = snippet.match(/"browseId":"(UC[^"]+)"/);
      if (m) return m[1];
    } catch (_) {}
    return null;
  }

  function detectContentType(data) {
    try {
      const content = data?.content;
      if (content) {
        if (content.shortsLockupViewModel || content.reelItemRenderer) return "shorts";
        const lvm = content.lockupViewModel;
        if (lvm && lvm.contentType === "LOCKUP_CONTENT_TYPE_SHORT") return "shorts";
      }
    } catch (_) {}
    return "video";
  }

  function annotateCards() {
    const cards = document.querySelectorAll("ytd-rich-item-renderer:not([data-ytse-annotated])");
    cards.forEach((card) => {
      if (!card.data) return; // Skip if Polymer data not yet hydrated; will retry
      card.setAttribute("data-ytse-annotated", "1");
      const browseId = extractBrowseId(card.data);
      if (browseId) card.setAttribute("data-ytse-browse-id", browseId);
      card.setAttribute("data-ytse-content-type", detectContentType(card.data));
    });
  }

  // Retry browseId extraction for cards that were annotated but didn't get a browseId
  // (YouTube's Polymer data may not be fully hydrated during initial annotation after SPA navigation)
  function reannotateIncomplete() {
    const cards = document.querySelectorAll(
      "ytd-rich-item-renderer[data-ytse-annotated]:not([data-ytse-browse-id])"
    );
    cards.forEach((card) => {
      if (!card.data) return;
      const browseId = extractBrowseId(card.data);
      if (browseId) {
        card.setAttribute("data-ytse-browse-id", browseId);
        // Re-set annotated attribute to trigger content.js MutationObserver
        card.setAttribute("data-ytse-annotated", "1");
      }
    });
  }

  function clearAnnotations() {
    document.querySelectorAll("ytd-rich-item-renderer[data-ytse-annotated]").forEach((card) => {
      card.removeAttribute("data-ytse-annotated");
      card.removeAttribute("data-ytse-browse-id");
      card.removeAttribute("data-ytse-content-type");
    });
  }

  annotateCards();
  let timer = null;
  const observer = new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      annotateCards();
      reannotateIncomplete();
    }, 200);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  // Re-annotate on SPA navigation (YouTube reuses DOM elements with new data)
  window.addEventListener("yt-navigate-finish", () => {
    clearAnnotations();
    if (timer) { clearTimeout(timer); timer = null; }
    // Immediate + delayed passes to catch progressively rendered cards
    annotateCards();
    setTimeout(() => { annotateCards(); reannotateIncomplete(); }, 300);
    setTimeout(() => { annotateCards(); reannotateIncomplete(); }, 1000);
    setTimeout(reannotateIncomplete, 2000);
  });

  // Cleanup on page unload to prevent leaks
  window.addEventListener("pagehide", () => {
    observer.disconnect();
    if (timer) { clearTimeout(timer); timer = null; }
  });
})();
