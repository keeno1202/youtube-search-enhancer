(() => {
  const API_KEY = "ytse_api_key";
  const SYNC_KEY = "ytse_blocked_channels_sync";
  const LOCAL_KEY = "ytse_blocked_channels_local";
  const MODE_KEY = "ytse_blocked_channels_mode";

  function storageGet(area, keys) {
    return new Promise((resolve) => {
      chrome.storage[area].get(keys, (result) => {
        if (chrome.runtime.lastError) {
          resolve({});
          return;
        }
        resolve(result);
      });
    });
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
      chrome.runtime.sendMessage({ type, payload }, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false });
      });
    });
  }

  function el(id) {
    return document.getElementById(id);
  }

  let fullList = [];
  let currentFilter = "";

  // --- Toast notification ---
  function showToast(message, type) {
    var container = el("toast");
    var item = document.createElement("div");
    item.className = "toast-item" + (type ? " toast-" + type : "");
    item.textContent = message;
    container.appendChild(item);
    setTimeout(function () {
      item.classList.add("toast-out");
      item.addEventListener("animationend", function () { item.remove(); });
    }, 3000);
  }

  // --- Inline confirm dialog ---
  function showConfirm(message) {
    return new Promise(function (resolve) {
      var overlay = el("confirmOverlay");
      var msg = el("confirmMsg");
      var okBtn = el("confirmOk");
      var cancelBtn = el("confirmCancel");
      msg.textContent = message;
      overlay.style.display = "flex";

      function cleanup() {
        overlay.style.display = "none";
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.removeEventListener("click", onOverlay);
      }
      function onOk() { cleanup(); resolve(true); }
      function onCancel() { cleanup(); resolve(false); }
      function onOverlay(e) { if (e.target === overlay) { cleanup(); resolve(false); } }

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      overlay.addEventListener("click", onOverlay);
    });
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

  function renderFilteredList() {
    const wrap = el("blockedList");
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);

    const filtered = currentFilter
      ? fullList.filter((item) => {
          const text = (item.channelTitle || item.channelId).toLowerCase();
          return text.includes(currentFilter.toLowerCase());
        })
      : fullList;

    el("blockCount").textContent = currentFilter
      ? `${filtered.length} / ${fullList.length} 件表示中`
      : `${fullList.length} 件`;

    if (!filtered.length) {
      const p = document.createElement("p");
      p.className = "status";
      p.textContent = currentFilter ? "検索に一致するチャンネルがありません。" : "ブロック済みチャンネルはありません。";
      wrap.appendChild(p);
      return;
    }

    filtered.forEach((item) => {
      const row = document.createElement("div");
      row.className = "item";

      const nameLink = document.createElement("a");
      nameLink.className = "channel-link";
      const safeChId = /^UC[a-zA-Z0-9_-]+$/.test(item.channelId) ? item.channelId : "";
      nameLink.href = safeChId ? `https://www.youtube.com/channel/${safeChId}` : "#";
      nameLink.target = "_blank";
      nameLink.rel = "noopener noreferrer";
      nameLink.textContent = item.channelTitle || item.channelId;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "解除";
      btn.addEventListener("click", async () => {
        var ok = await showConfirm(`「${item.channelTitle || item.channelId}」のブロックを解除しますか？`);
        if (!ok) return;
        removeBlocked(item.channelId).catch((e) => {
          console.error(e);
        });
      });

      row.appendChild(nameLink);
      row.appendChild(btn);
      wrap.appendChild(row);
    });
  }

  async function renderBlocked() {
    const { list } = await getBlockedList();
    fullList = list;
    renderFilteredList();
  }

  function exportBlockList() {
    if (!fullList.length) {
      showToast("エクスポートするブロックリストがありません。", "error");
      return;
    }
    const data = JSON.stringify(fullList, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ytse-blocklist-${new Date().toISOString().slice(0, 10)}.json`;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function importBlockList(file) {
    try {
      const text = await file.text();
      const imported = JSON.parse(text);
      if (!Array.isArray(imported)) {
        showToast("無効なファイル形式です。", "error");
        return;
      }
      const MAX_IMPORT = 5000;
      const CH_ID_RE = /^UC[a-zA-Z0-9_-]+$/;
      const valid = imported
        .filter((x) => x && typeof x.channelId === "string" && CH_ID_RE.test(x.channelId))
        .slice(0, MAX_IMPORT)
        .map((x) => ({
          channelId: x.channelId,
          channelTitle: String(x.channelTitle || "").slice(0, 200),
          blockedAt: typeof x.blockedAt === "number" ? x.blockedAt : Date.now()
        }));
      if (!valid.length) {
        showToast("有効なブロックデータが含まれていません。", "error");
        return;
      }

      const { mode, list } = await getBlockedList();
      const map = new Map(list.map((x) => [x.channelId, x]));
      let added = 0;
      valid.forEach((x) => {
        if (!map.has(x.channelId)) {
          added++;
          map.set(x.channelId, {
            channelId: String(x.channelId),
            channelTitle: String(x.channelTitle || ""),
            blockedAt: x.blockedAt || Date.now()
          });
        }
      });

      const merged = Array.from(map.values());
      if (mode === "local") {
        await storageSet("local", { [LOCAL_KEY]: merged });
      } else {
        await storageSet("sync", { [SYNC_KEY]: merged });
      }

      await renderBlocked();
      showToast(`インポート完了: ${added} 件追加（重複 ${valid.length - added} 件スキップ）`, "success");
    } catch (e) {
      showToast(`インポート失敗: ${e.message}`, "error");
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    await loadApiKey();
    await renderBlocked();

    el("toggleKey").addEventListener("click", () => {
      const input = el("apiKey");
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      el("toggleKey").textContent = isPassword ? "🔒" : "👁";
    });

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

    el("blockSearch").addEventListener("input", (e) => {
      currentFilter = e.target.value.trim();
      renderFilteredList();
    });

    el("exportBtn").addEventListener("click", exportBlockList);

    el("importBtn").addEventListener("click", () => {
      el("importFile").click();
    });

    el("importFile").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (file) {
        importBlockList(file).catch(console.error);
        e.target.value = "";
      }
    });
  });
})();
