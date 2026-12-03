const statusEl = document.getElementById("status");
const fillBtn = document.getElementById("fillBtn");

// content.js is injected into every frame of the page (see allFrames below),
// so one fillResult message arrives per frame — most frames (ads, embeds,
// about:blank) contribute nothing. Results are accumulated across all of
// them rather than each message overwriting the last, otherwise whichever
// frame happens to report back last (often an empty one) would clobber the
// real result.
let totals = null;

// camelCase profile keys -> readable labels ("postalCode" -> "postal code").
function humanize(keys) {
  if (!keys.length) return "none";
  return [...new Set(keys)].map((k) => k.replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase()).join(", ");
}

function render() {
  if (!totals) return;
  const filled = humanize(totals.filled);
  const skipped = humanize(totals.skipped);
  statusEl.textContent =
    `Filled from profile (${totals.filled.length}): ${filled}\n` +
    `Recalled from memory (${totals.recalled.length})\n` +
    `Skipped, no data (${totals.skipped.length}): ${skipped}`;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== "fillResult") return;

  if (msg.error) {
    statusEl.textContent = msg.error;
    return;
  }

  totals ??= { filled: [], recalled: [], skipped: [] };
  totals.filled.push(...msg.filled);
  totals.recalled.push(...msg.recalled);
  totals.skipped.push(...msg.skipped);
  render();
});

fillBtn.addEventListener("click", async () => {
  totals = null;
  statusEl.textContent = "Filling...";

  try {
    // activeTab does not extend to cross-origin iframes (e.g. a Greenhouse
    // application form embedded in a company's careers page) — reaching
    // those requires an explicit host permission. This resolves instantly
    // with no prompt if already granted from a previous run; otherwise it
    // shows Chrome's one-time native permission dialog. If declined, we
    // still fill whatever's reachable in the top frame alone.
    const allFrames = await chrome.permissions.request({ origins: ["<all_urls>"] });

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames },
      files: ["field-map.js", "content.js"],
    });
  } catch (err) {
    statusEl.textContent = `Couldn't fill this page: ${err.message}`;
  }
});

document.getElementById("optionsLink").addEventListener("click", () => chrome.runtime.openOptionsPage());
