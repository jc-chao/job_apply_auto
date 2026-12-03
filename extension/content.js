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
    inputType: input.tagName === "INPUT" ? (input.getAttribute("type") || "text").toLowerCase() : "",
  };
}

var VALUE_PROTOS = {
  INPUT: HTMLInputElement.prototype,
  TEXTAREA: HTMLTextAreaElement.prototype,
  SELECT: HTMLSelectElement.prototype,
};

function setNativeValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(VALUE_PROTOS[input.tagName], "value").set;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

// A <select> always has *some* value, so "empty" means still sitting on a
// placeholder option ("Select...", "--", or one with value="").
function isUnfilled(input) {
  if (input.tagName !== "SELECT") return !input.value;
  const option = input.options[input.selectedIndex];
  return (
    !option || !option.value || option.disabled || (input.selectedIndex === 0 && /^\W*(select|choose|please|--)/i.test(option.text))
  );
}

// Picks the <option> matching a profile value: exact text/value first, then
// a prefix/substring match for longer values ("United States" vs "United
// States of America"). Short values only match exactly, so "CA" can never
// land on "Canada".
function findOption(select, value) {
  const wanted = value.trim().toLowerCase();
  const options = Array.from(select.options).filter((o) => o.value && !o.disabled);
  const exact = options.find((o) => o.value.toLowerCase() === wanted || o.text.trim().toLowerCase() === wanted);
  if (exact || wanted.length < 4) return exact;
  return options.find((o) => {
    const text = o.text.trim().toLowerCase();
    return text.length >= 4 && (text.startsWith(wanted) || wanted.startsWith(text));
  });
}

// Birthdays are stored as ISO YYYY-MM-DD (what <input type="date"> needs);
// free-text date fields get reformatted when their placeholder says how.
function formatDateFor(input, iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || input.type === "date") return iso;
  const [, y, mo, d] = m;
  const hint = `${input.placeholder} ${input.getAttribute("aria-label") ?? ""}`.toLowerCase();
  const sep = /mm(.)dd|dd(.)mm/.exec(hint)?.slice(1).find(Boolean) ?? "/";
  if (/dd.?mm.?yy/.test(hint)) return [d, mo, y].join(sep);
  if (/mm.?dd.?yy/.test(hint)) return [mo, d, y].join(sep);
  return iso;
}

// Returns false when the value can't be applied (e.g. no matching option).
function applyValue(input, value, key) {
  if (input.tagName === "SELECT") {
    const option = findOption(input, value);
    if (!option) return false;
    setNativeValue(input, option.value);
    return true;
  }
  setNativeValue(input, key === "birthday" ? formatDateFor(input, value) : value);
  return true;
}

var HIGHLIGHT_COLORS = {
  filled: "#2e7d32", // from your profile
  recalled: "#1565c0", // from a previously learned value
  recorded: "#6a1b9a", // just saved what you typed
};

function highlight(input, kind) {
  input.style.outline = `2px solid ${HIGHLIGHT_COLORS[kind] ?? HIGHLIGHT_COLORS.filled}`;
  input.style.outlineOffset = "1px";
}

// Never remembered by record mode, whatever the user types: passwords,
// payment cards, one-time codes, government IDs. They're stored in plain
// chrome.storage.local, which is no place for secrets.
var SENSITIVE_AUTOCOMPLETE = /^(cc-|current-password|new-password|one-time-code)/;
var SENSITIVE_TEXT =
  /password|passcode|\bpin\b|card\s*number|credit\s*card|\bcvv\b|\bcvc\b|security\s*code|expir|\bssn\b|social\s*security|\bsin\b|tax\s*id|passport|routing|account\s*number|\biban\b|\botp\b|verification\s*code/i;

function isSensitive(signals) {
  return (
    SENSITIVE_AUTOCOMPLETE.test(autocompleteToken(signals.autocomplete)) ||
    SENSITIVE_TEXT.test(`${signals.labelText} ${normalizeAttrText(signals.attrText)}`)
  );
}

// Fields already wired for recording. Kept on the isolated world's global
// so clicking "Fill this page" again doesn't stack duplicate listeners.
var recordingWatched = (globalThis.__formAutofillRecordingWatched ??= new WeakSet());

// Record mode: for a field with no canonical match, remember whatever the
// user types into it (per hostname + field signature) so next time an
// equivalent field shows up it can be recalled automatically. Listens on
// "change" (selects commit there and may never get focus/blur from a mouse
// pick) and "blur", for as long as the page lives: focusing a field and
// leaving it empty mustn't use up its only chance to record, and later
// edits should replace the saved value.
function watchForRecording(input, hostname, signature) {
  if (recordingWatched.has(input)) return;
  recordingWatched.add(input);

  let lastSaved = input.value.trim();
  const save = async () => {
    const value = input.value.trim();
    if (!value || value === lastSaved) return;
    lastSaved = value;
    const { learnedFields } = await chrome.storage.local.get("learnedFields");
    const next = { ...(learnedFields ?? {}) };
    next[hostname] = { ...(next[hostname] ?? {}), [signature]: value };
    await chrome.storage.local.set({ learnedFields: next });
    highlight(input, "recorded");
  };
  input.addEventListener("change", save);
  input.addEventListener("blur", save);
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
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="password"]), textarea, select',
  );

  const filled = [];
  const recalled = [];
  const skipped = [];

  for (const input of inputs) {
    if (input.disabled || input.readOnly || !isUnfilled(input)) continue;

    const signals = getSignals(input);
    const match = matchField(signals);

    if (match) {
      const value = match.def.getValue(profile);
      if (value && applyValue(input, value, match.def.key)) {
        highlight(input, "filled");
        filled.push(match.def.key);
        continue;
      }
    }

    const signature = fieldSignature(signals);

    const canRecord = recordModeEnabled && signature && !isSensitive(signals);

    if (signature && hostLearned[signature] && applyValue(input, hostLearned[signature])) {
      highlight(input, "recalled");
      recalled.push(signature);
      // Correcting a recalled value updates what's remembered.
      if (canRecord) watchForRecording(input, hostname, signature);
      continue;
    }

    if (match) skipped.push(match.def.key);

    if (canRecord) watchForRecording(input, hostname, signature);
  }

  return { filled, recalled, skipped };
}

fillForm().then((result) => {
  chrome.runtime.sendMessage({ type: "fillResult", ...result });
});
