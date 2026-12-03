// Canonical field taxonomy for common web forms (sign-ups, checkouts,
// contact forms, applications, ...). Each entry lists the standard HTML
// `autocomplete` token(s) for that field (highest-confidence signal) plus
// regex patterns matched against label/name/id/placeholder text as a
// fallback for forms that don't set autocomplete.
//
// Order matters: matchField() returns the first def whose pattern matches,
// so more specific defs come before broader ones (e.g. email before the
// address defs so "Email address" isn't read as a street address, and
// address line 2 before line 1).
//
// Top-level bindings in this file and content.js use `var`, not `const`:
// the popup re-injects both files into the same isolated world every time
// "Fill this page" is clicked, and redeclaring a `const` there throws a
// SyntaxError that silently aborts the whole run.
var FIELD_DEFS = [
  {
    key: "firstName",
    autocomplete: ["given-name"],
    patterns: [/first\s*name/i, /^fname$/i, /given\s*name/i, /fore\s*name/i],
    getValue: (p) => p.personal?.firstName,
  },
  {
    key: "middleName",
    autocomplete: ["additional-name"],
    patterns: [/middle\s*(name|initial)/i],
    getValue: (p) => p.personal?.middleName,
  },
  {
    key: "lastName",
    autocomplete: ["family-name"],
    patterns: [/last\s*name/i, /surname/i, /family\s*name/i],
    getValue: (p) => p.personal?.lastName,
  },
  {
    key: "fullName",
    autocomplete: ["name"],
    patterns: [/^\s*full\s*name\s*\*?\s*$/i, /^\s*(your\s*)?name\s*\*?\s*$/i],
    getValue: (p) => {
      const { firstName, middleName, lastName } = p.personal ?? {};
      return [firstName, middleName, lastName].filter(Boolean).join(" ") || undefined;
    },
  },
  {
    key: "email",
    autocomplete: ["email"],
    inputTypes: ["email"],
    patterns: [/e-?mail/i],
    getValue: (p) => p.personal?.email,
  },
  {
    key: "phone",
    autocomplete: ["tel", "tel-national"],
    inputTypes: ["tel"],
    patterns: [/phone/i, /mobile/i, /telephone/i, /\bcell\b/i],
    getValue: (p) => p.personal?.phone,
  },
  {
    key: "birthday",
    autocomplete: ["bday"],
    patterns: [/date\s*of\s*birth/i, /birth\s*date/i, /birthday/i, /\bdob\b/i],
    getValue: (p) => p.personal?.birthday,
  },
  {
    key: "gender",
    autocomplete: ["sex"],
    patterns: [/\bgender\b/i, /^\s*sex\s*\*?\s*$/i],
    getValue: (p) => p.personal?.gender,
  },
  {
    key: "addressLine2",
    autocomplete: ["address-line2"],
    patterns: [/address\s*(line)?\s*2/i, /\bapt\b/i, /apartment/i, /suite/i, /\bunit\b/i],
    getValue: (p) => p.personal?.addressLine2,
  },
  {
    key: "addressLine1",
    autocomplete: ["address-line1", "street-address"],
    patterns: [/address\s*(line)?\s*1/i, /street/i, /^\s*(mailing\s*|home\s*|postal\s*)?address\s*\*?\s*$/i],
    getValue: (p) => p.personal?.addressLine1,
  },
  {
    key: "city",
    autocomplete: ["address-level2"],
    patterns: [/\bcity\b/i, /\btown\b/i, /suburb/i],
    getValue: (p) => p.personal?.city,
  },
  {
    key: "state",
    autocomplete: ["address-level1"],
    patterns: [/\bstate\b/i, /\bprovince\b/i, /\bregion\b/i, /\bcounty\b/i],
    getValue: (p) => p.personal?.state,
  },
  {
    key: "postalCode",
    autocomplete: ["postal-code"],
    patterns: [/\bzip\b/i, /zip\s*code/i, /postal/i, /post\s*code/i],
    getValue: (p) => p.personal?.postalCode,
  },
  {
    key: "country",
    autocomplete: ["country", "country-name"],
    patterns: [/\bcountry\b/i],
    getValue: (p) => p.personal?.country,
  },
  {
    key: "company",
    autocomplete: ["organization"],
    patterns: [/\bcompany\b/i, /organi[sz]ation/i, /\bemployer\b/i, /business\s*name/i],
    getValue: (p) => p.work?.company,
  },
  {
    key: "jobTitle",
    autocomplete: ["organization-title"],
    patterns: [/job\s*title/i, /occupation/i, /current\s*(title|position|role)/i],
    getValue: (p) => p.work?.jobTitle,
  },
  {
    key: "linkedin",
    autocomplete: [],
    patterns: [/linked\s*in/i],
    getValue: (p) => p.links?.linkedin,
  },
  {
    key: "github",
    autocomplete: [],
    patterns: [/git\s*hub/i],
    getValue: (p) => p.links?.github,
  },
  {
    key: "portfolio",
    autocomplete: [],
    patterns: [/portfolio/i],
    getValue: (p) => p.links?.portfolio,
  },
  {
    key: "website",
    autocomplete: ["url"],
    patterns: [/website/i, /personal\s*site/i, /homepage/i],
    getValue: (p) => p.links?.website,
  },
];

// Signals with a single, unambiguous autocomplete owner can trust that token
// directly. Tokens shared by multiple fields (e.g. bare "url") are only used
// as a weak hint, not a direct match, since they don't tell us which field.
var AUTOCOMPLETE_OWNERS = (() => {
  const counts = new Map();
  for (const def of FIELD_DEFS) {
    for (const token of def.autocomplete) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  return counts;
})();

// name/id attributes are usually snake_case, kebab-ish or camelCase
// ("postal_code", "addressLine1"), which the space-based label patterns
// wouldn't otherwise see as separate words.
function normalizeAttrText(text) {
  return text
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/[_\[\].]+/g, " ");
}

// The autocomplete attribute may carry section/billing/shipping prefixes
// ("shipping postal-code", "section-blue email"); the field token is last.
function autocompleteToken(value) {
  const tokens = (value ?? "").trim().split(/\s+/);
  return tokens[tokens.length - 1] ?? "";
}

function matchField(signals) {
  const token = autocompleteToken(signals.autocomplete);
  if (token) {
    const def = FIELD_DEFS.find((d) => d.autocomplete.includes(token) && AUTOCOMPLETE_OWNERS.get(token) === 1);
    if (def) return { def, confidence: "autocomplete" };
  }
  if (signals.labelText) {
    const def = FIELD_DEFS.find((d) => d.patterns.some((p) => p.test(signals.labelText)));
    if (def) return { def, confidence: "label" };
  }
  if (signals.attrText) {
    const attrText = normalizeAttrText(signals.attrText);
    const def = FIELD_DEFS.find((d) => d.patterns.some((p) => p.test(attrText)));
    if (def) return { def, confidence: "attribute" };
  }
  if (signals.inputType) {
    const def = FIELD_DEFS.find((d) => d.inputTypes?.includes(signals.inputType));
    if (def) return { def, confidence: "type" };
  }
  return null;
}

// name/id/placeholder tokens that look machine-generated and change on every
// page load (React useId ":r5:" -> "r5", "input-4821", "question_123456",
// UUID/hex chunks). Keeping them in the signature would make a learned value
// unrecallable on the next visit, so they're dropped; short stable tokens
// like "line2" or "q1"-style words with fewer than 3 digits are kept unless
// they're the 1-2 letter + digits shape React/Workday ids use.
function isGeneratedToken(token) {
  return /\d{3,}/.test(token) || /^[a-z]{1,2}\d+$/.test(token) || (/\d/.test(token) && /^[0-9a-f]{8,}$/.test(token));
}

function words(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

// A stable key for "record mode": fields with no canonical match get
// remembered by this signature (per hostname) so a value you type once can
// be recalled next time an equivalent field shows up. Empty when a field has
// no identifying text at all (no label/name/id/placeholder) — those aren't
// reliably distinguishable from each other, so they're skipped entirely
// rather than risk one field's saved value bleeding into another.
function fieldSignature(signals) {
  const attrWords = words(signals.attrText ?? "").filter((w) => !isGeneratedToken(w));
  return [...words(signals.labelText ?? ""), ...attrWords].join(" ");
}
