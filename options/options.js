(() => {
  const API_KEY = "ytse_api_key";
  const SYNC_KEY = "ytse_blocked_channels_sync";
  const LOCAL_KEY = "ytse_blocked_channels_local";
  const MODE_KEY = "ytse_blocked_channels_mode";

  function storageGet(area, keys) {
    return new Promise((resolve) => chrome.storage[area].get(keys, resolve));
  }

  function storageSet(area, obj) {
    return new Promise((resolve, reject) => {
      chrome.storage[area].set(obj, () => {
        if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
        else resolve();
      });
    });
  }

  function sendMessage(type, payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type, payload }, (res) => resolve(res || { ok: false }));
    });
  }

  function el(id) {
    return document.getElementById(id);
  }

  async function loadApiKey() {
    const d = await storageGet("local", API_KEY);
    el("apiKey").value = d[API_KEY] || "";
  }

  async function saveApiKey() {
    const v = el("apiKey").value.trim();
    await storageSet("local", { [API_KEY]: v });
    el("apiStatus").textContent = "APIキーを保存しました。";
  }

  async function testApiKey() {
    const v = el("apiKey").value.trim();
    if (!v) {
      el("apiStatus").textContent = "APIキーを入力してください。";
      return;
    }
    el("apiStatus").textContent = "テスト中...";
    const res = await sendMessage("ytse:testApiKey", { apiKey: v });
    el("apiStatus").textContent = res && res.ok ? "APIキーは有効です。" : `テスト失敗: ${res.error || "unknown"}`;
  }

  async function getBlockedList() {
    const modeData = await storageGet("local", MODE_KEY);
    const mode = modeData[MODE_KEY] === "local" ? "local" : "sync";
    el("blockMode").textContent = `保存先: ${mode === "local" ? "local（容量フォールバック）" : "sync（デバイス間同期）"}`;

    if (mode === "local") {
      const d = await storageGet("local", LOCAL_KEY);
      return { mode, list: Array.isArray(d[LOCAL_KEY]) ? d[LOCAL_KEY] : [] };
    }
    const d = await storageGet("sync", SYNC_KEY);
    return { mode, list: Array.isArray(d[SYNC_KEY]) ? d[SYNC_KEY] : [] };
  }

  async function removeBlocked(channelId) {
    const { mode, list } = await getBlockedList();
    const next = list.filter((x) => x.channelId !== channelId);
    if (mode === "local") {
      await storageSet("local", { [LOCAL_KEY]: next });
    } else {
      await storageSet("sync", { [SYNC_KEY]: next });
    }
    await renderBlocked();
  }

  async function renderBlocked() {
    const wrap = el("blockedList");
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);

    const { list } = await getBlockedList();
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "status";
      p.textContent = "ブロック済みチャンネルはありません。";
      wrap.appendChild(p);
      return;
    }

    list.forEach((item) => {
      const row = document.createElement("div");
      row.className = "item";

      const name = document.createElement("span");
      name.textContent = item.channelTitle || item.channelId;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "解除";
      btn.addEventListener("click", () => {
        removeBlocked(item.channelId).catch((e) => {
          console.error(e);
        });
      });

      row.appendChild(name);
      row.appendChild(btn);
      wrap.appendChild(row);
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await loadApiKey();
    await renderBlocked();

    el("saveBtn").addEventListener("click", () => {
      saveApiKey().catch((e) => {
        el("apiStatus").textContent = `保存失敗: ${String(e)}`;
      });
    });

    el("testBtn").addEventListener("click", () => {
      testApiKey().catch((e) => {
        el("apiStatus").textContent = `テスト失敗: ${String(e)}`;
      });
    });
  });
})();
