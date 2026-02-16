// Runs in MAIN world to extract browseId and content type from YouTube's Polymer data
// and expose them as DOM attributes readable by the ISOLATED world content script.
(() => {
  function annotateCards() {
    const cards = document.querySelectorAll("ytd-rich-item-renderer:not([data-ytse-annotated])");
    cards.forEach((card) => {
      card.setAttribute("data-ytse-annotated", "1");
      if (!card.data) return;
      try {
        const str = JSON.stringify(card.data);
        const m = str.match(/"browseId":"(UC[^"]+)"/);
        if (m) card.setAttribute("data-ytse-browse-id", m[1]);
        if (str.includes("shortsLockupViewModel") || str.includes("reelItemRenderer")) {
          card.setAttribute("data-ytse-content-type", "shorts");
        } else {
          card.setAttribute("data-ytse-content-type", "video");
        }
      } catch (_) {}
    });
  }

  annotateCards();
  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      annotateCards();
    }, 200);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
