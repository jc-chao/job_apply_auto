const FIELDS = ["firstName", "lastName", "email", "phone", "city", "state", "country"];
const LINKS = ["linkedin", "github", "portfolio", "website"];

function populateForm(profile) {
  for (const key of FIELDS) {
    document.getElementById(key).value = profile?.personal?.[key] ?? "";
  }
  for (const key of LINKS) {
    document.getElementById(key).value = profile?.links?.[key] ?? "";
  }
}

async function loadProfile() {
  const { profile } = await chrome.storage.local.get("profile");
  populateForm(profile);
}

function readForm() {
  const personal = {};
  for (const key of FIELDS) {
    const value = document.getElementById(key).value.trim();
    if (value) personal[key] = value;
  }
  const links = {};
  for (const key of LINKS) {
    const value = document.getElementById(key).value.trim();
    if (value) links[key] = value;
  }
  return { personal, links };
}

document.getElementById("saveBtn").addEventListener("click", async () => {
  const { profile: existing } = await chrome.storage.local.get("profile");
  const { personal, links } = readForm();
  const profile = { ...existing, personal, links };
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

loadProfile();
loadSettings();
renderLearnedFields();
