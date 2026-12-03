# Form Autofill

A Chrome extension that fills web forms — sign-ups, registrations,
checkouts, contact forms, job applications — from a profile stored locally in
your browser. No server, no separate automated browser, no re-login. It runs
in your own already-logged-in tab and **never clicks submit for you.**

See **[extension/README.md](extension/README.md)** for setup, usage, and
how the field-matching works.

## Why it works this way

- **Human always confirms submission.** Autofilled answers can be wrong, and
  some platforms prohibit automated form submission in their ToS. The
  extension fills fields; it never submits.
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
to any form, and click **Fill this page**.

Two sources fill a field: your **profile** (name, contact, birthday, address,
work, links — edited on the Options page) for fields it recognizes, and
**record mode** for everything else — type a value once into an unrecognized
field and it's remembered per-site for next time. See
[extension/README.md](extension/README.md#record-mode) for details.

## Development

```bash
npm install       # jsdom, for tests only
npm test          # unit + DOM tests (node --test)
npm run assets    # re-render icons + store images from store/src (needs Chrome)
npm run package   # test, then zip extension/ into dist/form-autofill-<version>.zip
```

See **[TESTING.md](TESTING.md)** for the full test plan, including the manual
pass in Chrome against `tests/manual/form.html`.

## Publishing to the Chrome Web Store

`npm run package` produces the upload zip. Everything else the dashboard asks
for — listing copy, screenshots, promo tiles, permission justifications,
privacy disclosures — is in **[store/LISTING.md](store/LISTING.md)**, and the
privacy policy to host is **[store/PRIVACY.md](store/PRIVACY.md)**.

## Project layout

```
extension/                 the extension itself (this folder is what gets zipped)
  manifest.json              MV3 manifest
  field-map.js               canonical field taxonomy + matching + signature logic
  content.js                 injected on demand to scan, fill, recall, and record
  popup.html / popup.js      toolbar "Fill this page" trigger
  options.html / options.js  profile editor, JSON import/export, record-mode + learned-fields management
  styles.css                 shared popup/options styles (light + dark)
  icons/                     16/32/48/128 px icons (generated)
  README.md                  full setup/usage docs
store/
  LISTING.md                 Chrome Web Store submission kit (copy/paste)
  PRIVACY.md                 privacy policy to host publicly
  assets/                    store icon, screenshots, promo tiles (generated)
  src/                       HTML/SVG sources for icons and store images
scripts/
  build-assets.mjs           renders icons + store images with headless Chrome
  package.sh                 builds the upload zip in dist/
tests/                       node --test suites (jsdom)
```

## Current scope / known limitations

- Text, textarea, `<select>` and date fields — no radio buttons or
  checkboxes yet.
- No file uploads: browsers don't allow scripts to set the value of an
  `<input type="file">`, so attach files manually.
- Record mode is scoped by hostname, not by form, so it can bleed across
  different forms hosted on the same multi-tenant domain.
