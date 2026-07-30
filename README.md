# apply-job-auto

A browser extension that fills job application form fields from a profile
stored locally in your browser — no server, no separate automated browser,
no re-login. It runs in your own already-logged-in tab and **never clicks
submit for you.**

See **[extension/README.md](extension/README.md)** for setup, usage, and
how the field-matching works.

## Why it works this way

- **Human always confirms submission.** Autofilled answers can be wrong, and
  some platforms (LinkedIn in particular) prohibit automated form
  submission in their ToS. The extension fills fields; it never submits.
- **Unmapped fields are flagged, not guessed.** If a field can't be
  confidently matched to your profile, it's left untouched and reported as
  skipped instead of filled with something plausible-but-wrong.
- **Runs in your real, already-logged-in browser tab.** No separate
  automated browser profile to log into, and no risk of hitting Google's
  block on OAuth sign-in from automation-driven browsers, since nothing
  here is automation from the site's point of view.

## Quick start

```bash
# chrome://extensions -> enable Developer mode -> Load unpacked -> select extension/
```

Then open the extension's **Options** page to enter your profile, navigate
to a job application form, and click **Fill this page**.

Two sources fill a field: your **profile** (name/email/phone/address/links —
edited on the Options page) for fields it recognizes, and **record mode**
for everything else — type a value once into an unrecognized field and it's
remembered per-site for next time. See
[extension/README.md](extension/README.md#record-mode) for details.

## Project layout

```
extension/
  manifest.json             MV3 manifest
  field-map.js               canonical field taxonomy + matching + signature logic
  content.js                  injected on demand to scan, fill, recall, and record
  popup.html / popup.js        toolbar "Fill this page" trigger
  options.html / options.js     profile editor, JSON import/export, record-mode + learned-fields management
  README.md                      full setup/usage docs
```

## Current scope / known limitations

- Text/textarea fields only — no `<select>`, radio, or checkbox support yet.
- No resume file upload: browsers don't allow scripts to set the value of a
  `<input type="file">`, so attach your resume manually.
- Record mode is scoped by hostname, not by company/form, so it can bleed
  across different companies hosted on the same multi-tenant ATS domain.
- Personal-use POC: loaded via "Load unpacked," not published to the Chrome
  Web Store.
