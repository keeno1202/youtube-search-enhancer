window.YTSE = window.YTSE || {};

window.YTSE.quotaTracker = (() => {
  function sendMessage(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          try {
            if (chrome.runtime.lastError) {
              resolve({ ok: false });
              return;
            }
            resolve(res || { ok: false });
          } catch (_) {
            resolve({ ok: false });
          }
        });
      } catch (_) {
        resolve({ ok: false });
      }
    });
  }

  async function fetchQuota() {
    const res = await sendMessage({ type: "ytse:getQuota" });
    if (!res || !res.ok) return { used: 0, limit: 10000 };
    return { used: Number(res.used || 0), limit: Number(res.limit || 10000) };
  }

  function format(q) {
    return `本日の使用量: ${Number(q.used || 0).toLocaleString()} / ${Number(q.limit || 10000).toLocaleString()}`;
  }

  return {
    fetchQuota,
    format
  };
})();
