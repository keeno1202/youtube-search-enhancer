const toggle = document.getElementById("enableToggle");
const enhancerBtn = document.getElementById("openEnhancer");

// Load current state
chrome.storage.local.get("ytse_enabled", (data) => {
  const enabled = data.ytse_enabled !== false;
  toggle.checked = enabled;
  enhancerBtn.disabled = !enabled;
});

// Toggle ON/OFF
toggle.addEventListener("change", () => {
  const enabled = toggle.checked;
  chrome.storage.local.set({ ytse_enabled: enabled });
  enhancerBtn.disabled = !enabled;

  // Notify active YouTube tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (tab && tab.id && tab.url && tab.url.startsWith("https://www.youtube.com/")) {
      chrome.tabs.sendMessage(tab.id, { type: "ytse:setEnabled", enabled });
    }
  });
});

// Open Enhancer dialog
enhancerBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id && tab.url && tab.url.startsWith("https://www.youtube.com/")) {
    chrome.tabs.sendMessage(tab.id, { type: "ytse:openDialog" });
    window.close();
  } else {
    chrome.tabs.create({ url: "https://www.youtube.com/" });
    window.close();
  }
});

// Open options page
document.getElementById("openOptions").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
  window.close();
});
