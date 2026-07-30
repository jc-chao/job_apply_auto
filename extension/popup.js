const statusEl = document.getElementById("status");
const fillBtn = document.getElementById("fillBtn");

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== "fillResult") return;

  if (msg.error) {
    statusEl.textContent = msg.error;
    return;
  }

  const filled = msg.filled.length ? msg.filled.join(", ") : "none";
  const skipped = msg.skipped.length ? msg.skipped.join(", ") : "none";
  statusEl.textContent =
    `Filled from profile (${msg.filled.length}): ${filled}\n` +
    `Recalled from memory (${msg.recalled.length})\n` +
    `Skipped, no data (${msg.skipped.length}): ${skipped}`;
});

fillBtn.addEventListener("click", async () => {
  statusEl.textContent = "Filling...";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["field-map.js", "content.js"],
  });
});
