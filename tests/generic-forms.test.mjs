// Generic (non-job-application) forms: sign-up, checkout and contact-style
// fields, <select> dropdowns, date fields, and fields record mode must never
// capture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadFieldMap, runContentScript } from "./helpers.mjs";

const { matchField } = loadFieldMap();
const key = (signals) => matchField({ autocomplete: "", labelText: "", attrText: "", ...signals })?.def.key;

const PROFILE = {
  personal: {
    firstName: "Jordan",
    middleName: "Lee",
    lastName: "Rivera",
    email: "jordan@example.com",
    phone: "555-0142",
    birthday: "1992-04-18",
    gender: "Female",
    addressLine1: "742 Evergreen Terrace",
    addressLine2: "Apt 3B",
    city: "Portland",
    state: "OR",
    postalCode: "97205",
    country: "United States",
  },
  work: { company: "Lumen & Pine", jobTitle: "Product Designer" },
};

test("label matching covers the generic profile fields", () => {
  assert.equal(key({ labelText: "Middle initial" }), "middleName");
  assert.equal(key({ labelText: "Date of birth" }), "birthday");
  assert.equal(key({ labelText: "Gender" }), "gender");
  assert.equal(key({ labelText: "Street address" }), "addressLine1");
  assert.equal(key({ labelText: "Address*" }), "addressLine1");
  assert.equal(key({ labelText: "Apt, suite, unit (optional)" }), "addressLine2");
  assert.equal(key({ labelText: "ZIP code" }), "postalCode");
  assert.equal(key({ labelText: "Postcode" }), "postalCode");
  assert.equal(key({ labelText: "Company name" }), "company");
  assert.equal(key({ labelText: "Job title" }), "jobTitle");
  assert.equal(key({ labelText: "Name*" }), "fullName");
});

test("more specific labels win over broader ones", () => {
  assert.equal(key({ labelText: "Email address" }), "email");
  assert.equal(key({ labelText: "Company phone" }), "phone");
  assert.equal(key({ labelText: "Username" }), undefined);
  assert.equal(key({ labelText: "Name on card" }), undefined);
});

test("snake_case and camelCase name/id attributes are matched", () => {
  assert.equal(key({ attrText: "postal_code" }), "postalCode");
  assert.equal(key({ attrText: "addressLine1" }), "addressLine1");
  assert.equal(key({ attrText: "address2" }), "addressLine2");
  assert.equal(key({ attrText: "billing[zip]" }), "postalCode");
  assert.equal(key({ attrText: "lastName" }), "lastName");
});

test("autocomplete section/shipping/billing prefixes are ignored", () => {
  assert.equal(key({ autocomplete: "shipping postal-code" }), "postalCode");
  assert.equal(key({ autocomplete: "section-a billing address-line1" }), "addressLine1");
  assert.equal(key({ autocomplete: "organization" }), "company");
  assert.equal(key({ autocomplete: "bday" }), "birthday");
});

test("input type is a last-resort signal for email/tel", () => {
  assert.equal(key({ inputType: "email" }), "email");
  assert.equal(key({ inputType: "tel" }), "phone");
  assert.equal(key({ inputType: "text" }), undefined);
  // A matching label still wins over the type.
  assert.equal(key({ labelText: "Company", inputType: "email" }), "company");
});

const CHECKOUT = `
  <form>
    <label for="st">State</label>
    <select id="st"><option value="">Select a state</option><option value="CA">California</option><option value="OR">Oregon</option></select>
    <label for="ctry">Country</label>
    <select id="ctry"><option value="">Choose…</option><option value="CA">Canada</option><option value="US">United States of America</option></select>
    <label for="g">Gender</label>
    <select id="g"><option>-- Select --</option><option value="m">Male</option><option value="f">Female</option></select>
    <label for="pre">Country of residence</label>
    <select id="pre"><option value="NZ" selected>New Zealand</option><option value="US">United States</option></select>
    <label for="dob">Date of birth</label><input id="dob" type="date" />
    <label for="dob2">Birthday</label><input id="dob2" placeholder="MM/DD/YYYY" />
    <label for="dob3">DOB</label><input id="dob3" placeholder="dd.mm.yyyy" />
    <label for="a1">Address line 1</label><input id="a1" />
    <label for="a2">Address line 2</label><input id="a2" />
    <label for="zip">ZIP</label><input id="zip" name="zip" />
    <label for="co">Company</label><input id="co" />
    <label for="jt">Job title</label><input id="jt" />
  </form>
`;

test("fills generic text fields from the profile", async () => {
  const { document } = await runContentScript(CHECKOUT, { profile: PROFILE });
  assert.equal(document.getElementById("a1").value, "742 Evergreen Terrace");
  assert.equal(document.getElementById("a2").value, "Apt 3B");
  assert.equal(document.getElementById("zip").value, "97205");
  assert.equal(document.getElementById("co").value, "Lumen & Pine");
  assert.equal(document.getElementById("jt").value, "Product Designer");
});

test("selects pick the matching option by value, text, or prefix", async () => {
  const { document, sentMessages } = await runContentScript(CHECKOUT, { profile: PROFILE });
  assert.equal(document.getElementById("st").value, "OR");
  assert.equal(document.getElementById("ctry").value, "US", "'United States' should match 'United States of America'");
  assert.equal(document.getElementById("g").value, "f");
  assert.ok(sentMessages[0].filled.includes("state"));
});

test("a short value never fuzzy-matches a longer option ('CA' must not pick Canada)", async () => {
  const html = `<label for="c">Country</label><select id="c"><option value="">Select</option><option value="ca">Canada</option></select>`;
  const { document, sentMessages } = await runContentScript(html, { profile: { personal: { country: "Cal" } } });
  assert.equal(document.getElementById("c").value, "");
  assert.ok(sentMessages[0].skipped.includes("country"));
});

test("a select already on a real (non-placeholder) option is left alone", async () => {
  const { document } = await runContentScript(CHECKOUT, { profile: PROFILE });
  assert.equal(document.getElementById("pre").value, "NZ");
});

test("birthday is ISO for date inputs and follows the placeholder format otherwise", async () => {
  const { document } = await runContentScript(CHECKOUT, { profile: PROFILE });
  assert.equal(document.getElementById("dob").value, "1992-04-18");
  assert.equal(document.getElementById("dob2").value, "04/18/1992");
  assert.equal(document.getElementById("dob3").value, "18.04.1992");
});

test("select edits are recorded on change for record mode", async () => {
  const html = `<label for="t">T-shirt size</label><select id="t"><option value="">Pick one</option><option value="M">M</option></select>`;
  const { document, window, store } = await runContentScript(html, { profile: PROFILE });
  const select = document.getElementById("t");
  select.value = "M";
  select.dispatchEvent(new window.Event("change"));
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(Object.values(store.learnedFields["job-boards.greenhouse.io"]), ["M"]);
});

test("passwords and other sensitive fields are never filled or recorded", async () => {
  const html = `
    <label for="pw">Password</label><input id="pw" type="password" />
    <label for="cc">Card number</label><input id="cc" autocomplete="cc-number" />
    <label for="ssn">Social Security Number</label><input id="ssn" />
    <label for="otp">Verification code</label><input id="otp" />
  `;
  const { document, window, storageSetCalls } = await runContentScript(html, { profile: PROFILE });
  for (const id of ["pw", "cc", "ssn", "otp"]) {
    const el = document.getElementById(id);
    assert.equal(el.value, "");
    el.value = "secret-123";
    el.dispatchEvent(new window.Event("blur"));
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(storageSetCalls.length, 0);
});
