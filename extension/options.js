// Every profile input on the page carries data-section="personal|work|links"
// and an id matching its key in that section of the stored profile.
const INPUTS = Array.from(document.querySelectorAll("input[data-section]"));
const SECTIONS = [...new Set(INPUTS.map((el) => el.dataset.section))];

function populateForm(profile) {
  for (const el of INPUTS) {
    el.value = profile?.[el.dataset.section]?.[el.id] ?? "";
  }
}

async function loadProfile() {
  const { profile } = await chrome.storage.local.get("profile");
  populateForm(profile);
}

function readForm() {
  const sections = Object.fromEntries(SECTIONS.map((s) => [s, {}]));
  for (const el of INPUTS) {
    const value = el.value.trim();
    if (value) sections[el.dataset.section][el.id] = value;
  }
  return sections;
}

document.getElementById("saveBtn").addEventListener("click", async () => {
  const { profile: existing } = await chrome.storage.local.get("profile");
  const profile = { ...existing, ...readForm() };
  await chrome.storage.local.set({ profile });

  const statusEl = document.getElementById("saveStatus");
  statusEl.textContent = "Saved.";
  setTimeout(() => (statusEl.textContent = ""), 2000);
});

document.getElementById("exportBtn").addEventListener("click", async () => {
  const { profile } = await chrome.storage.local.get("profile");
  const blob = new Blob([JSON.stringify(profile ?? {}, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "profile.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const statusEl = document.getElementById("saveStatus");
  try {
    const text = await file.text();
    const profile = JSON.parse(text);
    await chrome.storage.local.set({ profile });
    populateForm(profile);
    statusEl.textContent = "Imported.";
  } catch (err) {
    statusEl.textContent = `Import failed: ${err.message}`;
  } finally {
    event.target.value = "";
    setTimeout(() => (statusEl.textContent = ""), 3000);
  }
});

const recordModeToggle = document.getElementById("recordModeToggle");
const learnedListEl = document.getElementById("learnedList");

async function loadSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  recordModeToggle.checked = settings?.recordModeEnabled ?? true;
}

recordModeToggle.addEventListener("change", async () => {
  const { settings } = await chrome.storage.local.get("settings");
  await chrome.storage.local.set({
    settings: { ...settings, recordModeEnabled: recordModeToggle.checked },
  });
});

async function renderLearnedFields() {
  const { learnedFields } = await chrome.storage.local.get("learnedFields");
  const hosts = Object.keys(learnedFields ?? {});

  learnedListEl.innerHTML = "";
  if (hosts.length === 0) {
    learnedListEl.textContent = "None yet.";
    return;
  }

  for (const host of hosts) {
    const hostHeading = document.createElement("div");
    hostHeading.className = "learnedHost";
    hostHeading.textContent = host;
    learnedListEl.appendChild(hostHeading);

    for (const [signature, value] of Object.entries(learnedFields[host])) {
      const row = document.createElement("div");
      row.className = "learnedRow";

      const text = document.createElement("span");
      text.className = "learnedText";
      text.title = `${signature}: ${value}`;
      text.textContent = `${signature}: ${value}`;

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.textContent = "×";
      deleteBtn.addEventListener("click", async () => {
        const { learnedFields } = await chrome.storage.local.get("learnedFields");
        delete learnedFields[host][signature];
        if (Object.keys(learnedFields[host]).length === 0) delete learnedFields[host];
        await chrome.storage.local.set({ learnedFields });
        renderLearnedFields();
      });

      row.appendChild(text);
      row.appendChild(deleteBtn);
      learnedListEl.appendChild(row);
    }
  }
}

document.getElementById("clearLearnedBtn").addEventListener("click", async () => {
  await chrome.storage.local.set({ learnedFields: {} });
  renderLearnedFields();
});

// Record mode saves from the job page's tab, so keep this list current
// while the options page is open instead of only on load.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && "learnedFields" in changes) renderLearnedFields();
});

loadProfile();
loadSettings();
renderLearnedFields();
