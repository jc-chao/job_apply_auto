# Testing Form Autofill

How to check that the extension works, from the automated suite to a hands-on
pass in Chrome. Run the automated tests on every change. Run the manual pass
before a release, and after any change to `content.js`, `field-map.js`,
`popup.js` or `options.js`.

| Layer | What it covers | Time |
| --- | --- | --- |
| [1. Automated tests](#1-automated-tests) | Field matching, signatures, fill/recall/record logic in jsdom | ~1 s |
| [2. Manual setup](#2-manual-setup) | Load the extension, serve the test page, import a profile | 5 min |
| [3. Manual test cases](#3-manual-test-cases) | Real Chrome: popup, options page, permissions, iframes, storage | 20 min |
| [4. Real-site smoke test](#4-real-site-smoke-test) | A live job board, without submitting | 10 min |
| [5. Release check](#5-release-check) | The packaged zip works the same as the unpacked folder | 5 min |

---

## 1. Automated tests

```bash
npm install   # once: installs jsdom (dev only)
npm test      # runs tests/*.test.mjs with node --test
```

**Expected:** `fail 0`. Tests and what they cover:

| File | Covers |
| --- | --- |
| `tests/field-map.test.mjs` | `matchField()` on real Greenhouse field shapes; `fieldSignature()` is stable, distinguishes questions, and ignores auto-generated ids |
| `tests/content.test.mjs` | Full fill run on a Greenhouse fixture; record mode (blur/change, re-edits, empty blur); recall; no profile error; clicking Fill twice |
| `tests/generic-forms.test.mjs` | Checkout/sign-up shapes: selects, dates, pre-filled fields, select recording |

The tests load the extension files as real `<script>` tags (see
`tests/helpers.mjs`), the way Chrome injects them. Don't switch them to
`window.eval`: it gives each file its own `const` scope and hides bugs where
re-injecting a file throws.

What the automated tests **can't** cover (so the manual pass does): the
popup UI, the Options page, Chrome's permission prompt, cross-origin iframes,
real `chrome.storage`, and real typing/focus behaviour.

---

## 2. Manual setup

### 2.1 Load the extension

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder.
4. Pin the extension (puzzle icon → pin) so the toolbar button is visible.

After any code change, click the **reload** icon on the extension's card,
then **reload the test page too**. Old content scripts stay in tabs that were
open before the reload.

### 2.2 Serve the test page

The test page has to be served over http. Chrome won't inject into
`file://` pages unless you turn on "Allow access to file URLs".

```bash
cd tests/manual
python3 -m http.server 8000
```

Open **http://localhost:8000/form.html**. Its iframe (section F) loads from
`127.0.0.1:8000`, a different origin, which is how the cross-origin case is
tested without a second server.

Test files:

| File | Purpose |
| --- | --- |
| `tests/manual/form.html` | Main page; sections A–F map to the cases below |
| `tests/manual/iframe-form.html` | Embedded cross-origin form |
| `tests/manual/profile.sample.json` | Fake profile the expected results below assume |

### 2.3 Start from a clean state

1. Right-click the extension icon → **Options**.
2. Click **Clear all learned fields**. The list shows "None yet."
3. Make sure **Record mode** is checked.
4. Click **Import JSON** and pick `tests/manual/profile.sample.json`. The
   form fills in and shows "Imported."

To inspect raw storage at any point: on the Options page, open DevTools
(right-click → Inspect) and run:

```js
chrome.storage.local.get(null).then(console.log)
```

To revoke the "all sites" permission (needed for case 3.6): `chrome://extensions`
→ the extension's **Details** → **Site access** → "On click".

---

## 3. Manual test cases

Outline colours: **green** = filled from profile, **blue** = recalled from
a learned value, **purple** = just recorded.

### 3.1 Options page

| # | Steps | Expected |
| --- | --- | --- |
| O1 | Change **City** to `Salem`, click **Save**, reload the Options page | "Saved." appears briefly; `Salem` is still there after reload |
| O2 | Click **Export JSON** | A `profile.json` downloads with the current profile |
| O3 | Click **Import JSON** and pick a file that isn't valid JSON | "Import failed: …" and the profile is unchanged |
| O4 | Re-import `profile.sample.json` | City is back to `Portland` |
| O5 | Uncheck **Record mode**, reload the Options page | Still unchecked. **Re-check it before continuing.** |

### 3.2 Filling from the profile (sections A and B)

1. Open http://localhost:8000/form.html, click the extension → **Fill this page**.
2. The first time, Chrome asks for access to all sites. Click **Allow**.

| # | Field | Expected |
| --- | --- | --- |
| F1 | First name, Last name (autocomplete attr) | `Jane`, `Tester`, green |
| F2 | Email (type=email), Phone number (type=tel) | Profile email and phone, green |
| F3 | City (label) | `Portland`, green |
| F4 | Unlabelled `name="postal_code"` | `97201`, green |
| F5 | State select | **Oregon** selected (profile has `OR`), green |
| F6 | Country select | **United States of America** (profile has `United States`), green |
| F7 | Date of birth (date input) | `04/18/1992` shown by the date picker (stored `1992-04-18`), green |
| F8 | Birthday (text, placeholder MM/DD/YYYY) | `04/18/1992`, green |
| F9 | Company, LinkedIn profile | Profile values, green |
| F10 | Email (already filled) | Still `keep.me@example.com`, no outline |
| F11 | Phone (disabled) | Empty, no outline |
| F12 | Middle name | Empty, no outline |
| F13 | Unlabelled input in section B | Empty, no outline |
| F14 | Popup text | `Filled from profile (14)`: first name, last name, email, phone, city, postal code, state, country, birthday, company, linkedin. `Recalled from memory (0)`. `Skipped, no data (1): middle name`. (14 = 12 on the page + 2 in the iframe.) |
| F15 | Watch the page | **Nothing is submitted**: no "SUBMITTED" alert |

### 3.3 Record mode (section C)

Continue on the same page after 3.2.

| # | Steps | Expected |
| --- | --- | --- |
| R1 | Type `LinkedIn` into **How did you hear about us?**, press Tab | Purple outline |
| R2 | Pick **M** in **T-shirt size** | Purple outline |
| R3 | Click into **Why do you want to work here?**, click away **without typing**. Then click back in, type `Great team`, Tab out | Purple outline after typing. (Regression check: the empty blur used to stop this field ever recording.) |
| R4 | Change How did you hear about us? to `Referral`, Tab out | Purple again; the saved value is now `Referral` |
| R5 | Open the Options page **in another tab and leave it open** while doing R1–R4 | The "Learned fields" list updates live under `localhost` with three entries, without reloading |
| R6 | Note the **Current id** shown under the textarea (e.g. `question_418686`). On the Options page its learned entry reads `why do you want to work here question question: Great team` | The key has no number in it: the random id is left out |

### 3.4 Recall

| # | Steps | Expected |
| --- | --- | --- |
| C1 | Reload form.html (the textarea gets a **new** random id), click **Fill this page** | The 3 section C fields fill in, **blue**. Popup: `Recalled from memory (3)` |
| C2 | Change T-shirt size to **L** | Purple. Options page now shows `L` (correcting a recalled value updates it) |
| C3 | Reload, Fill again | T-shirt size recalls **L** |
| C4 | Open **http://127.0.0.1:8000/form.html** (a different hostname), Fill | Section C is **not** filled: learned values are scoped per hostname |

### 3.5 Sensitive fields and record-mode off (section D)

| # | Steps | Expected |
| --- | --- | --- |
| S1 | On localhost, Fill, then type into Card number, Social Security Number, Verification code and Tab out of each | No purple outline. Nothing new on the Options page |
| S2 | Turn **Record mode** off on the Options page. Reload form.html, Fill, type into Years of experience (after clicking Next step) or into the iframe's Preferred pronouns | Nothing recorded. Learned values still **recall** (blue): turning record mode off only stops new captures |
| S3 | Turn **Record mode** back on | — |

### 3.6 Multi-step forms and clicking Fill twice (section E)

| # | Steps | Expected |
| --- | --- | --- |
| M1 | Reload, click **Fill this page** | Fills as in 3.2 |
| M2 | Click **Next step** (adds Years of experience and Earliest start date), then click **Fill this page** again | The popup shows a result again (it doesn't stay stuck on "Filling..."). Already-filled fields are left as they are, so it reports `Filled from profile (0)`: neither step 2 question is in the profile |
| M3 | Type `5` into Years of experience, Tab out | Purple. (Regression check: the second Fill used to crash, so step 2 fields were never watched) |
| M4 | Open the page's DevTools console during M2 | No `Identifier '…' has already been declared` error |
| M5 | Click Fill a third time, then edit Years of experience to `6` | Saved once per edit. In storage (see 2.3), the value is `6` |

### 3.7 Cross-origin iframe (section F)

| # | Steps | Expected |
| --- | --- | --- |
| I1 | With the all-sites permission **granted**: reload, Fill | Iframe First name and Email address fill green |
| I2 | Type `she/her` into the iframe's **Preferred pronouns**, Tab out | Purple. Options page lists it under **127.0.0.1** (the iframe's host), not localhost |
| I3 | Revoke the permission (see 2.3), reload, Fill, and click **Deny** on the prompt | The main page still fills. The iframe stays empty. No error in the popup |
| I4 | Grant it again: Fill and click **Allow** | Iframe fills again |

### 3.8 Edge cases

| # | Steps | Expected |
| --- | --- | --- |
| E1 | In DevTools on the Options page run `chrome.storage.local.remove("profile")`, then Fill on form.html | Popup: "No profile saved yet. Open the extension's options page first." Nothing filled. Re-import the profile afterwards |
| E2 | Click Fill on `chrome://extensions` or the Chrome Web Store | Popup: "Couldn't fill this page: …" (Chrome blocks injection there). No crash |
| E3 | On an Options-page learned entry, click **×** | Only that entry disappears. The host heading goes once its last entry is removed |
| E4 | Click **Clear all learned fields** | "None yet." Recall no longer happens on reload + Fill |
| E5 | Toggle the OS between light and dark mode | Popup and Options page stay readable in both |

---

## 4. Real-site smoke test

Run this on one or two real job boards. **Never click Submit.** Use the
fake sample profile, not your real details, unless you mean to apply.

1. Open a public job posting on a Greenhouse board (or Lever, Ashby, Workday)
   and get the application form on screen.
2. Click **Fill this page**.
3. Check:
   - Name, email, phone and LinkedIn fill green. Spot-check that each value is in the right box.
   - Nothing is filled with an obviously wrong value (e.g. email in a phone box).
   - File upload, checkbox and radio questions are left alone (known limitation).
   - Answer one free-text question, reload, and click Fill. It comes back blue.
4. On Workday (multi-page): fill page 1, go to the next page, click Fill
   again. Page 2 fills, and the popup isn't stuck on "Filling...".
5. Open the page's DevTools console and check there are no errors from the extension.
6. Leave the page without submitting. Afterwards, delete the learned entries
   for that site on the Options page.

If a field is matched wrong, save the field's HTML (right-click → Inspect →
Copy outerHTML) and add it as a case in `tests/field-map.test.mjs`.

---

## 5. Release check

```bash
npm run package    # runs npm test first, then writes dist/form-autofill-<version>.zip
```

1. Confirm the version in `extension/manifest.json` was bumped.
2. Unzip the file into a new folder. `manifest.json` should be at its top
   level, and there should be no `README.md` or dotfiles.
3. Remove the unpacked development copy from `chrome://extensions`, then
   **Load unpacked** the unzipped folder.
4. Repeat 3.2 (F1–F15), R1, C1 and M2. If those pass, the package is good.

---

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Nothing happens after a code change | The extension or the tab wasn't reloaded (see 2.1) |
| Popup stuck on "Filling..." | A script error in the page. Open the page's DevTools console |
| Fills on localhost but not file:// | Expected. Use the http server |
| Learned value not recalled | Different hostname, the field wasn't empty when you clicked Fill, or the label text changed. Compare the key on the Options page with the field's label |
| Iframe not filled | The all-sites permission was denied or revoked (3.7) |

## Recording results

Copy this into the PR or release notes:

```
Tested: <date>, Chrome <version>, extension <version>, <macOS/Windows>
npm test:      pass / fail (<n> tests)
Options:       O1-O5   pass / fail
Profile fill:  F1-F15  pass / fail
Record:        R1-R6   pass / fail
Recall:        C1-C4   pass / fail
Sensitive:     S1-S3   pass / fail
Multi-step:    M1-M5   pass / fail
Iframe:        I1-I4   pass / fail
Edge cases:    E1-E5   pass / fail
Real site:     <site>  pass / fail
Notes:
```
