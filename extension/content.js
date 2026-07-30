// Injected on demand (via chrome.scripting.executeScript, after field-map.js)
// when the user clicks "Fill this page" in the popup. Never runs on its own.

function getSignals(input) {
  const labelText = Array.from(input.labels ?? [])
    .map((l) => l.innerText || l.textContent || "")
    .join(" ");

  const ariaLabel = input.getAttribute("aria-label") || "";

  const labelledById = input.getAttribute("aria-labelledby");
  const ariaLabelledBy = labelledById
    ? labelledById
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText || "")
        .join(" ")
    : "";

  return {
    autocomplete: (input.getAttribute("autocomplete") || "").toLowerCase().trim(),
    labelText: `${labelText} ${ariaLabel} ${ariaLabelledBy}`.trim(),
    attrText: [input.name, input.id, input.placeholder].filter(Boolean).join(" "),
  };
}

function setNativeValue(input, value) {
  const proto = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const HIGHLIGHT_COLORS = {
  filled: "#2e7d32", // from your profile
  recalled: "#1565c0", // from a previously learned value
  recorded: "#6a1b9a", // just saved what you typed
};

function highlight(input, kind) {
  input.style.outline = `2px solid ${HIGHLIGHT_COLORS[kind] ?? HIGHLIGHT_COLORS.filled}`;
  input.style.outlineOffset = "1px";
}

// Record mode: for a field with no canonical match, remember whatever the
// user types into it (per hostname + field signature) so next time an
// equivalent field shows up it can be recalled automatically.
function watchForRecording(input, hostname, signature) {
  input.addEventListener(
    "blur",
    async () => {
      const value = input.value.trim();
      if (!value) return;
      const { learnedFields } = await chrome.storage.local.get("learnedFields");
      const next = { ...(learnedFields ?? {}) };
      next[hostname] = { ...(next[hostname] ?? {}), [signature]: value };
      await chrome.storage.local.set({ learnedFields: next });
      highlight(input, "recorded");
    },
    { once: true },
  );
}

async function fillForm() {
  const { profile, learnedFields, settings } = await chrome.storage.local.get(["profile", "learnedFields", "settings"]);
  if (!profile) {
    return {
      filled: [],
      recalled: [],
      skipped: [],
      error: "No profile saved yet. Open the extension's options page first.",
    };
  }

  const recordModeEnabled = settings?.recordModeEnabled ?? true;
  const hostname = location.hostname;
  const hostLearned = learnedFields?.[hostname] ?? {};

  const inputs = document.querySelectorAll(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea',
  );

  const filled = [];
  const recalled = [];
  const skipped = [];

  for (const input of inputs) {
    if (input.disabled || input.readOnly || input.value) continue;

    const signals = getSignals(input);
    const match = matchField(signals);

    if (match) {
      const value = match.def.getValue(profile);
      if (value) {
        setNativeValue(input, value);
        highlight(input, "filled");
        filled.push(match.def.key);
        continue;
      }
    }

    const signature = fieldSignature(signals);

    if (signature && hostLearned[signature]) {
      setNativeValue(input, hostLearned[signature]);
      highlight(input, "recalled");
      recalled.push(signature);
      continue;
    }

    if (match) skipped.push(match.def.key);

    if (recordModeEnabled && signature) {
      watchForRecording(input, hostname, signature);
    }
  }

  return { filled, recalled, skipped };
}

fillForm().then((result) => {
  chrome.runtime.sendMessage({ type: "fillResult", ...result });
});
