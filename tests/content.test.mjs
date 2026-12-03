// fillForm() behavior against a fixture that reproduces the real DOM shape
// of the Greenhouse embed on https://www.thoughtworks.com/careers/jobs/7907615
// (job-boards.greenhouse.io/embed/job_app), captured live via Playwright.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runContentScript, reinjectContentScript } from "./helpers.mjs";

const PROFILE = {
  personal: { firstName: "Jane", lastName: "Doe", email: "jane.doe@example.com", phone: "+1-555-123-4567", city: "San Francisco", state: "CA", country: "USA" },
  links: { linkedin: "https://linkedin.com/in/janedoe" },
};

// A representative subset of the real form: standard fields, a second
// independent "Country" question, two file uploads, a required consent
// checkbox, two unmatched free-text questions, and the international-phone
// widget's signal-less helper input.
const GREENHOUSE_FIXTURE = `
  <form>
    <label for="first_name">First Name*</label><input id="first_name" autocomplete="given-name" />
    <label for="last_name">Last Name*</label><input id="last_name" autocomplete="family-name" />
    <label for="email">Email*</label><input id="email" autocomplete="email" />
    <label for="country">Country*</label><input id="country" autocomplete="off" />

    <input type="text" />
    <input type="search" id="iti-0__search-input" placeholder="Search" />
    <label for="phone">Phone*</label><input id="phone" type="tel" autocomplete="off" />

    <label for="resume">Attach</label><input id="resume" type="file" />
    <label for="cover_letter">Attach</label><input id="cover_letter" type="file" />

    <label for="q_city">City*</label><input id="q_city" aria-label="City" />
    <label for="q_state">State*</label><input id="q_state" aria-label="State" />
    <label for="q_country2">Country*</label><input id="q_country2" aria-label="Country" />

    <label for="q_source">How did you hear about this opportunity?*</label><input id="q_source" />
    <label for="q_worked_before">Have you ever worked for Thoughtworks before?*</label><input id="q_worked_before" autocomplete="off" />

    <label for="consent">Acknowledged</label><input id="consent" type="checkbox" name="question_x[]" required />
  </form>
`;

test("fills standard fields matched by autocomplete/label", async () => {
  const { document, sentMessages } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });

  assert.equal(document.getElementById("first_name").value, "Jane");
  assert.equal(document.getElementById("last_name").value, "Doe");
  assert.equal(document.getElementById("email").value, "jane.doe@example.com");
  assert.equal(document.getElementById("phone").value, "+1-555-123-4567");
  assert.equal(document.getElementById("q_city").value, "San Francisco");
  assert.equal(document.getElementById("q_state").value, "CA");

  const [result] = sentMessages;
  assert.ok(result.filled.includes("firstName"));
  assert.ok(result.filled.includes("lastName"));
  assert.ok(result.filled.includes("email"));
  assert.ok(result.filled.includes("phone"));
  assert.ok(result.filled.includes("city"));
  assert.ok(result.filled.includes("state"));
});

test("both independent 'Country' fields get filled (no cross-DOM dedupe)", async () => {
  const { document } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });
  assert.equal(document.getElementById("country").value, "USA");
  assert.equal(document.getElementById("q_country2").value, "USA");
});

test("file inputs (resume, cover letter) are never touched", async () => {
  const { document, sentMessages } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });
  assert.equal(document.getElementById("resume").value, "");
  assert.equal(document.getElementById("cover_letter").value, "");
  const [result] = sentMessages;
  assert.ok(!result.filled.includes("resume"));
  assert.ok(!result.skipped.includes("resume"));
});

test("required consent checkbox is never touched (documented limitation)", async () => {
  const { document } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });
  assert.equal(document.getElementById("consent").checked, false);
});

test("zero-signal phone-widget helper input is never filled and never wired for record-mode", async () => {
  const { document, storageSetCalls, window } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });
  const helper = document.querySelector('input[type="text"]:not([id]):not([autocomplete])');
  assert.ok(helper, "fixture's signal-less helper input should exist");
  assert.equal(helper.value, "");

  // Even if something types into it and it loses focus, no listener should
  // have been attached (fieldSignature() is "" for it, and content.js only
  // calls watchForRecording() when the signature is truthy).
  helper.value = "some typed value";
  helper.dispatchEvent(new window.Event("blur"));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(storageSetCalls.length, 0);
});

test("unmatched free-text questions get watched and recorded on blur", async () => {
  const { document, window, store } = await runContentScript(GREENHOUSE_FIXTURE, { profile: PROFILE });
  const sourceField = document.getElementById("q_source");

  sourceField.value = "LinkedIn";
  sourceField.dispatchEvent(new window.Event("blur"));
  await new Promise((r) => setTimeout(r, 20));

  const hostLearned = store.learnedFields["job-boards.greenhouse.io"];
  assert.ok(hostLearned, "expected a learnedFields entry for this hostname");
  const values = Object.values(hostLearned);
  assert.ok(values.includes("LinkedIn"));
});

test("a previously learned value is recalled and auto-filled, not left for record-mode", async () => {
  // Compute the real signature the same way field-map.js would, using the
  // fixture's own label text (mirrors what a prior run would have stored).
  const { loadFieldMap } = await import("./helpers.mjs");
  const { fieldSignature } = loadFieldMap();
  // attrText must match what getSignals() would compute for #q_source in the
  // fixture: [name, id, placeholder] filtered — only id="q_source" is set.
  const signature = fieldSignature({ labelText: "How did you hear about this opportunity?*", attrText: "q_source" });

  const { document, sentMessages } = await runContentScript(GREENHOUSE_FIXTURE, {
    profile: PROFILE,
    learnedFields: { "job-boards.greenhouse.io": { [signature]: "Referral" } },
  });

  assert.equal(document.getElementById("q_source").value, "Referral");
  const [result] = sentMessages;
  assert.ok(result.recalled.length > 0);
});

test("with no profile saved yet, fillForm reports an error and touches nothing", async () => {
  const { document, sentMessages } = await runContentScript(GREENHOUSE_FIXTURE, { profile: undefined });
  assert.equal(document.getElementById("first_name").value, "");
  assert.equal(sentMessages[0].error, "No profile saved yet. Open the extension's options page first.");
});

const QUESTION = `<label for="q_why">Why do you want to work here?</label><input type="text" id="q_why" />`;

test("focusing a field and leaving it empty doesn't stop it recording later", async () => {
  const { document, window, store } = await runContentScript(QUESTION, { profile: PROFILE });
  const field = document.getElementById("q_why");

  field.dispatchEvent(new window.Event("blur"));
  field.value = "Great team";
  field.dispatchEvent(new window.Event("change"));
  await new Promise((r) => setTimeout(r, 20));

  assert.deepEqual(Object.values(store.learnedFields["job-boards.greenhouse.io"]), ["Great team"]);
});

test("editing a field again replaces the learned value", async () => {
  const { document, window, store } = await runContentScript(QUESTION, { profile: PROFILE });
  const field = document.getElementById("q_why");

  for (const v of ["First answer", "Second answer"]) {
    field.value = v;
    field.dispatchEvent(new window.Event("change"));
    await new Promise((r) => setTimeout(r, 20));
  }

  assert.deepEqual(Object.values(store.learnedFields["job-boards.greenhouse.io"]), ["Second answer"]);
});

test("clicking Fill again on the same page re-runs instead of throwing", async () => {
  const { window, sentMessages } = await runContentScript(QUESTION, { profile: PROFILE });
  const errors = await reinjectContentScript(window);

  assert.deepEqual(errors, []);
  assert.equal(sentMessages.length, 2);
});

test("a second Fill doesn't attach a duplicate recording listener", async () => {
  const { document, window, storageSetCalls } = await runContentScript(QUESTION, { profile: PROFILE });
  await reinjectContentScript(window);

  const field = document.getElementById("q_why");
  field.value = "Once";
  field.dispatchEvent(new window.Event("change"));
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(storageSetCalls.length, 1);
});
