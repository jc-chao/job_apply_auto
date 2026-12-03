# Form Autofill extension

A Chrome extension that fills web form fields (sign-ups, checkouts, contact
forms, registrations, job applications, ...) using a profile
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
     "personal": {
       "firstName": "...", "middleName": "...", "lastName": "...",
       "email": "...", "phone": "...", "birthday": "YYYY-MM-DD", "gender": "...",
       "addressLine1": "...", "addressLine2": "...", "city": "...", "state": "...",
       "postalCode": "...", "country": "..."
     },
     "work": { "company": "...", "jobTitle": "..." },
     "links": { "website": "...", "linkedin": "...", "github": "...", "portfolio": "..." }
   }
   ```
   (all fields optional — only what you provide gets filled). Use **Export
   JSON** any time to back up or move your profile to another machine.
3. Click **Save**.

## Fill a form

1. Navigate to a page with a form and get the form on screen (e.g. open the
   sign-up dialog or click "Apply" yourself first if the site needs it).
2. Click the extension icon → **Fill this page**.
3. **The first time you do this, Chrome will show a one-time permission
   prompt** ("Allow this extension to read and change all your data on all
   websites?"). This is needed because many sites (booking widgets, job
   boards like Greenhouse, and others) embed the actual form in an iframe from a different
   domain than the page you're on, and Chrome requires an explicit
   permission grant to reach into those — the tab-scoped permission the
   extension normally runs on doesn't cover them. If you decline, the
   extension still fills whatever's in the page's main frame, just not
   inside cross-origin iframes.
4. Fields get outlined by where the value came from — see colors below. The
   popup shows aggregated counts across the whole page (main frame + any
   iframes).
5. Review and submit manually — the extension never clicks Submit.

## How field matching works

For each input on the page, the content script ([content.js](content.js),
using the taxonomy in [field-map.js](field-map.js)) tries, in order:

1. **Profile match** (green outline) — the standard `autocomplete` attribute
   (e.g. `autocomplete="given-name"`) if the site sets it correctly,
   otherwise the associated `<label>`/`aria-label` text, otherwise the
   `name`/`id`/`placeholder` attributes (snake_case/camelCase split into
   words), otherwise the input `type` (`email`, `tel`) — matched against a
   fixed set of known fields (name, email, phone, birthday, gender, address,
   company, job title, links) and filled from your profile.
   - `<select>` dropdowns get the option whose value or text matches the
     profile value (e.g. state `OR` or `Oregon`). Values under 4 characters
     only match exactly, so `CA` never lands on "Canada". A select already
     set to a real option is left alone.
   - Birthdays are stored as `YYYY-MM-DD`; `<input type="date">` gets that
     directly, and text fields whose placeholder says `MM/DD/YYYY` or
     `DD.MM.YYYY` (etc.) get it reformatted to match.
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
- Editing a field again (including correcting a recalled value) replaces
  what's remembered for it.
- Only fields on the page when you click "Fill this page" are watched. On
  multi-step forms, click it again on each step.
- Auto-generated ids (e.g. `input-4821`, React's `:r5:`) are left out of a
  field's signature, so values still recall after the page reloads.
- Never captures password fields, or anything that looks like a payment
  card, CVV/expiry, one-time/verification code, SSN/tax/passport ID, or bank
  account number.

## Known limitations

- Cross-origin iframe forms (e.g. Greenhouse's embed) require the one-time
  "all sites" permission grant described above; without it, only the page's
  main frame gets filled.
- Text, textarea, `<select>` and date fields only — no radio buttons or
  checkboxes yet (e.g. a gender question shown as radio buttons is skipped).
- No file uploads: browsers don't allow scripts to set the value of a
  `<input type="file">`, so attach files manually.
- Record mode is scoped by hostname, not by form — on multi-tenant domains
  (e.g. many companies hosted under the same Greenhouse/Lever or form-builder
  domain), a learned value could be recalled on a different company's form
  if the field's label/name text happens to match exactly.
- Fields with no identifying label/name/id/placeholder text at all can't be
  reliably learned or recalled (there'd be no way to tell them apart), so
  they're always left untouched.
