// Canonical field taxonomy for job-application forms. Each entry lists the
// standard HTML `autocomplete` token(s) for that field (highest-confidence
// signal) plus regex patterns matched against label/name/id/placeholder text
// as a fallback for forms that don't set autocomplete.
const FIELD_DEFS = [
  {
    key: "firstName",
    autocomplete: ["given-name"],
    patterns: [/first\s*name/i, /^fname$/i, /given\s*name/i],
    getValue: (p) => p.personal?.firstName,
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
    patterns: [/^\s*full\s*name\s*$/i, /^\s*name\s*$/i],
    getValue: (p) => (p.personal ? `${p.personal.firstName} ${p.personal.lastName}`.trim() : undefined),
  },
  {
    key: "email",
    autocomplete: ["email"],
    patterns: [/e-?mail/i],
    getValue: (p) => p.personal?.email,
  },
  {
    key: "phone",
    autocomplete: ["tel", "tel-national"],
    patterns: [/phone/i, /mobile/i, /telephone/i],
    getValue: (p) => p.personal?.phone,
  },
  {
    key: "city",
    autocomplete: ["address-level2"],
    patterns: [/\bcity\b/i, /\btown\b/i],
    getValue: (p) => p.personal?.city,
  },
  {
    key: "state",
    autocomplete: ["address-level1"],
    patterns: [/\bstate\b/i, /\bprovince\b/i],
    getValue: (p) => p.personal?.state,
  },
  {
    key: "country",
    autocomplete: ["country", "country-name"],
    patterns: [/\bcountry\b/i],
    getValue: (p) => p.personal?.country,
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
    patterns: [/website/i, /personal\s*site/i],
    getValue: (p) => p.links?.website,
  },
];

// Signals with a single, unambiguous autocomplete owner can trust that token
// directly. Tokens shared by multiple fields (e.g. bare "url") are only used
// as a weak hint, not a direct match, since they don't tell us which field.
const AUTOCOMPLETE_OWNERS = (() => {
  const counts = new Map();
  for (const def of FIELD_DEFS) {
    for (const token of def.autocomplete) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  return counts;
})();

function matchField(signals) {
  if (signals.autocomplete) {
    const def = FIELD_DEFS.find(
      (d) => d.autocomplete.includes(signals.autocomplete) && AUTOCOMPLETE_OWNERS.get(signals.autocomplete) === 1,
    );
    if (def) return { def, confidence: "autocomplete" };
  }
  if (signals.labelText) {
    const def = FIELD_DEFS.find((d) => d.patterns.some((p) => p.test(signals.labelText)));
    if (def) return { def, confidence: "label" };
  }
  if (signals.attrText) {
    const def = FIELD_DEFS.find((d) => d.patterns.some((p) => p.test(signals.attrText)));
    if (def) return { def, confidence: "attribute" };
  }
  return null;
}

// A stable key for "record mode": fields with no canonical match get
// remembered by this signature (per hostname) so a value you type once can
// be recalled next time an equivalent field shows up. Empty when a field has
// no identifying text at all (no label/name/id/placeholder) — those aren't
// reliably distinguishable from each other, so they're skipped entirely
// rather than risk one field's saved value bleeding into another.
function fieldSignature(signals) {
  return `${signals.labelText} ${signals.attrText}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
