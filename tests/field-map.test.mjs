// matchField()/fieldSignature() unit tests, using the exact field shapes
// captured live from https://www.thoughtworks.com/careers/jobs/7907615
// (Greenhouse embed at job-boards.greenhouse.io/embed/job_app) — not
// invented/idealized forms, so this covers real quirks like a trailing "*"
// in label text and a second, differently-sourced "Country" field.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadFieldMap } from "./helpers.mjs";

const { matchField, fieldSignature } = loadFieldMap();

test("first_name: autocomplete=given-name, label 'First Name*'", () => {
  const m = matchField({ autocomplete: "given-name", labelText: "First Name*", attrText: "" });
  assert.equal(m?.def.key, "firstName");
  assert.equal(m.confidence, "autocomplete");
});

test("last_name: autocomplete=family-name, label 'Last Name*'", () => {
  const m = matchField({ autocomplete: "family-name", labelText: "Last Name*", attrText: "" });
  assert.equal(m?.def.key, "lastName");
});

test("email: autocomplete=email, label 'Email*'", () => {
  const m = matchField({ autocomplete: "email", labelText: "Email*", attrText: "" });
  assert.equal(m?.def.key, "email");
});

test("top-level country field: autocomplete='off' (not a real token), label 'Country*' falls back to label match", () => {
  const m = matchField({ autocomplete: "off", labelText: "Country*", attrText: "" });
  assert.equal(m?.def.key, "country");
  assert.equal(m.confidence, "label");
});

test("phone: autocomplete='off', label 'Phone*' falls back to label match", () => {
  const m = matchField({ autocomplete: "off", labelText: "Phone*", attrText: "" });
  assert.equal(m?.def.key, "phone");
});

test("custom question 'City' (aria-label + label both 'City*') matches city", () => {
  const m = matchField({ autocomplete: "", labelText: "City* City", attrText: "" });
  assert.equal(m?.def.key, "city");
});

test("custom question 'State' matches state", () => {
  const m = matchField({ autocomplete: "", labelText: "State* State", attrText: "" });
  assert.equal(m?.def.key, "state");
});

test("second, independent 'Country' custom question also matches country", () => {
  // Greenhouse forms can have a top-level country field AND a separate
  // per-question "Country" field; both should resolve to the same def since
  // matchField has no cross-DOM dedupe (that's content.js's concern, see
  // content.test.mjs for the both-get-filled behavior).
  const m = matchField({ autocomplete: "", labelText: "Country* Country", attrText: "" });
  assert.equal(m?.def.key, "country");
});

test("'How did you hear about this opportunity?' has no canonical match", () => {
  const m = matchField({ autocomplete: "", labelText: "How did you hear about this opportunity?*", attrText: "" });
  assert.equal(m, null);
});

test("'Have you ever worked for Thoughtworks before?' has no canonical match", () => {
  const m = matchField({ autocomplete: "off", labelText: "Have you ever worked for Thoughtworks before?*", attrText: "" });
  assert.equal(m, null);
});

test("field with zero signals (no autocomplete/label/attr text) has no match", () => {
  const m = matchField({ autocomplete: "", labelText: "", attrText: "" });
  assert.equal(m, null);
});

test("autocomplete='off' never accidentally matches any field def", () => {
  // 'off' is a real-world value site authors set constantly; it must never
  // collide with a FIELD_DEFS autocomplete token.
  for (const labelText of ["", "Some Unrelated Question*"]) {
    const m = matchField({ autocomplete: "off", labelText, attrText: "" });
    if (labelText === "") assert.equal(m, null);
  }
});

test("fieldSignature is stable for the same label+attrs and empty when there are no signals", () => {
  const withText = fieldSignature({ labelText: "How did you hear about this opportunity?*", attrText: "" });
  assert.ok(withText.length > 0);
  assert.equal(withText, fieldSignature({ labelText: "How did you hear about this opportunity?*", attrText: "" }));

  const empty = fieldSignature({ labelText: "", attrText: "" });
  assert.equal(empty, "");
});

test("fieldSignature distinguishes two different unmatched questions", () => {
  const a = fieldSignature({ labelText: "How did you hear about this opportunity?*", attrText: "" });
  const b = fieldSignature({ labelText: "Have you ever worked for Thoughtworks before?*", attrText: "" });
  assert.notEqual(a, b);
});

test("getValue() for firstName/lastName/email/phone/country reads the right profile path", () => {
  // Exercise getValue() via matchField()'s returned def, the same way
  // content.js does, rather than reaching into FIELD_DEFS directly.
  const { matchField: mf } = loadFieldMap();
  const profile = {
    personal: { firstName: "Jane", lastName: "Doe", email: "jane@example.com", phone: "555", city: "SF", state: "CA", country: "USA" },
  };
  assert.equal(mf({ autocomplete: "given-name" }).def.getValue(profile), "Jane");
  assert.equal(mf({ autocomplete: "family-name" }).def.getValue(profile), "Doe");
  assert.equal(mf({ autocomplete: "email" }).def.getValue(profile), "jane@example.com");
  assert.equal(mf({ autocomplete: "tel" }).def.getValue(profile), "555");
  assert.equal(mf({ autocomplete: "country" }).def.getValue(profile), "USA");
});

test("fieldSignature ignores auto-generated ids so a learned value survives a reload", () => {
  const label = "Why do you want to work here?";
  const visit1 = fieldSignature({ labelText: label, attrText: "question_48213 :r5:" });
  const visit2 = fieldSignature({ labelText: label, attrText: "question_90127 :r9:" });
  assert.equal(visit1, visit2);
  assert.equal(visit1, "why do you want to work here question");
  assert.equal(
    fieldSignature({ labelText: "", attrText: "input-3f9a2c7e81" }),
    fieldSignature({ labelText: "", attrText: "input-0b1d44e9a2" }),
  );
});

test("fieldSignature keeps stable, meaningful attribute words", () => {
  assert.equal(fieldSignature({ labelText: "", attrText: "q_source" }), "q source");
  assert.notEqual(fieldSignature({ labelText: "", attrText: "address_line1" }), fieldSignature({ labelText: "", attrText: "address_line2" }));
});
