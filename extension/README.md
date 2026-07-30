# Autofill extension (POC)

A Chrome extension that fills job-application form fields using a profile
stored locally in the browser (`chrome.storage.local`). No separate
automated browser, no re-login — it runs in whatever tab you're already
signed into.

## Load it

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.

## Set up your profile

1. Click the extension icon → **Edit profile** (or right-click the icon →
   Options).
2. Fill in the form directly, or click **Import JSON** and select a JSON
   file shaped like:
   ```json
   {
     "personal": { "firstName": "...", "lastName": "...", "email": "...", "phone": "...", "city": "...", "state": "...", "country": "..." },
     "links": { "linkedin": "...", "github": "...", "portfolio": "...", "website": "..." }
   }
   ```
   (all fields optional — only what you provide gets filled). Use **Export
   JSON** any time to back up or move your profile to another machine.
3. Click **Save**.

## Fill a form

1. Navigate to a job application page and get the form on screen (e.g. click
   "Easy Apply" yourself first if the site needs it).
2. Click the extension icon → **Fill this page**.
3. Fields get outlined by where the value came from — see colors below. The
   popup shows counts for each.
4. Review and submit manually — the extension never clicks Submit.

## How field matching works

For each input on the page, the content script ([content.js](content.js),
using the taxonomy in [field-map.js](field-map.js)) tries, in order:

1. **Profile match** (green outline) — the standard `autocomplete` attribute
   (e.g. `autocomplete="given-name"`) if the site sets it correctly,
   otherwise the associated `<label>`/`aria-label` text, otherwise the
   `name`/`id`/`placeholder` attributes — matched against a fixed set of
   known fields (name, email, phone, address, links) and filled from your
   profile.
2. **Learned match** (blue outline) — see Record mode below.
3. Otherwise left untouched rather than guessed at.

## Record mode

The profile above only covers a fixed set of common fields. Anything else —
a company-specific question, a field the site names oddly — has nothing to
match against. Record mode fills that gap: when you manually type a value
into a field with no profile match, it's remembered (keyed by website +
that field's label/name signature) so next time an equivalent field shows
up, it's recalled and filled automatically (blue outline, "recalled"), and
you'll see a brief purple outline confirming something new was just saved
("recorded").

- On by default; toggle it off on the Options page if you'd rather it never
  captures anything you type.
- Everything it's learned is listed on the Options page, grouped by
  website, with per-entry delete and a "clear all" button — nothing is
  captured invisibly.
- Scoped per-hostname: a value learned on one site is never recalled on a
  different site.

## Known limitations (POC scope)

- Text/textarea fields only — no `<select>`, radio, or checkbox support yet.
- No resume file upload: browsers don't allow scripts to set the value of a
  `<input type="file">`, so attach your resume manually.
- Record mode is scoped by hostname, not by company/form — on multi-tenant
  ATS domains (e.g. many companies hosted under the same Greenhouse/Lever
  domain), a learned value could be recalled on a different company's form
  if the field's label/name text happens to match exactly.
- Fields with no identifying label/name/id/placeholder text at all can't be
  reliably learned or recalled (there'd be no way to tell them apart), so
  they're always left untouched.
