# Chrome Web Store submission kit

Everything the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole)
asks for, in the order it asks. Copy/paste from here.

## 0. Before you start

- [ ] One-time developer registration fee paid ($5) and contact email verified.
- [ ] `npm run assets` (only if you changed the icon or UI) and `npm run package`
      → upload `dist/form-autofill-<version>.zip`.
- [ ] Privacy policy hosted at a public URL (see §4).
- [ ] Replace `[your contact email]` in [PRIVACY.md](PRIVACY.md).
- [ ] Bump `version` in `extension/manifest.json` for every re-upload.

## 1. Package

Upload `dist/form-autofill-1.0.0.zip` (built by `npm run package`).

## 2. Store listing tab

**Name** (from manifest): Form Autofill

**Summary** (from manifest, max 132 chars):
> Fill any web form in one click from a profile stored only in your browser. Never submits for you.

**Description:**
```
Stop typing the same details into every form.

Form Autofill fills sign-ups, registrations, checkouts, contact forms and job applications in one click, using a profile you keep in your own browser.

HOW IT WORKS
• Save your details once: name, email, phone, date of birth, address, company, job title and links.
• On any form, click the toolbar icon → "Fill this page".
• Fields are matched by their autocomplete attributes, labels and names, then filled and outlined in green so you can see exactly what changed.
• Review everything, then submit yourself. Form Autofill never submits a form for you.

REMEMBERS YOUR OWN ANSWERS
Forms ask site-specific questions ("How did you hear about us?", "T-shirt size"). With record mode on, type the answer once and it's filled automatically next time on that site (outlined in blue). Every remembered answer is listed in Options, where you can delete it. Passwords, card numbers, one-time codes and ID numbers are never remembered.

WORKS WITH
• Text fields, text areas, dropdown menus and date pickers
• Forms embedded from other sites (e.g. booking or application widgets)
• Billing/shipping address sections

PRIVATE BY DESIGN
• Your profile lives only in chrome.storage on your device. No account, no server, no analytics; the extension makes no network requests.
• It only touches a page when you click "Fill this page".
• Export/import your profile as JSON for backup.

Open source and dependency-free.
```

**Category:** Productivity → Tools
**Language:** English

**Graphic assets** (all in [store/assets/](assets/)):

| Dashboard field | File | Size |
|---|---|---|
| Store icon | `store-icon-128.png` | 128×128 |
| Screenshots (upload in this order) | `screenshot-1-fill.png`, `screenshot-2-profile.png`, `screenshot-3-checkout.png` | 1280×800 |
| Small promo tile | `promo-small-440x280.png` | 440×280 |
| Marquee promo tile (optional) | `promo-marquee-1400x560.png` | 1400×560 |

**Official URL / Homepage URL:** your GitHub repo URL (optional).
**Support URL:** your repo's Issues page or a support email (optional).

## 3. Privacy practices tab

**Single purpose description:**
```
Fills in web forms on the current page with information the user has saved in the extension's local profile, when the user clicks "Fill this page".
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Saves the user's profile, settings and record-mode answers locally in chrome.storage.local so forms can be filled from them. Nothing is synced or sent off the device. |
| `activeTab` | When the user clicks "Fill this page", grants temporary access to the current tab only, so the fill script can read the form fields and enter the user's details. |
| `scripting` | Injects the form-filling scripts (field-map.js, content.js, bundled in the package) into the current tab via chrome.scripting.executeScript, only in response to the user clicking "Fill this page". No content scripts run automatically. |
| Host permission `<all_urls>` (optional) | Requested at runtime, with Chrome's permission prompt, the first time the user clicks "Fill this page". Many forms (booking widgets, job application forms, payment/address forms) are embedded in iframes from a different domain than the page, and activeTab doesn't cover cross-origin iframes. Used only to inject the same fill script into those frames on the user's click; never in the background. Declining still fills the main frame. |

**Remote code:** No, I am not using remote code. (All JavaScript is in the package; nothing is fetched or eval'd.)

**Data usage:** tick
- [x] **Personally identifiable information** (name, address, email, phone, date of birth, gender)
- [x] **Website content** (record mode saves text the user types into form fields on a site)

Leave everything else unticked (no health, financial/payment, authentication,
personal communications, location, web history or user activity collection).
The data is stored only on the device; ticking these is the transparent
choice because the extension does handle them.

Certify all three:
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** a public URL serving [PRIVACY.md](PRIVACY.md). Options:
- If the repo is public on GitHub: `https://github.com/<you>/<repo>/blob/main/store/PRIVACY.md`
- Or paste it into a GitHub Gist, Google Doc ("Publish to web"), or GitHub Pages / any static host.

## 4. Distribution tab

- **Visibility:** Public, or *Unlisted* for a soft launch (only people with the link can install).
- **Regions:** All regions.
- **Pricing:** Free.

## 5. Review notes (optional "Test instructions" field)

```
No account or login needed. 1) Click the toolbar icon → "Edit profile", enter any details, Save. 2) Open any page with a form (e.g. https://www.w3.org/WAI/tutorials/forms/ examples, or any sign-up page). 3) Click the icon → "Fill this page". Matched fields are filled and outlined; nothing is submitted. The optional all-sites permission prompt only appears so the fill can reach forms embedded in cross-origin iframes.
```

Expect a longer review than average: the optional `<all_urls>` host
permission triggers an in-depth review. Removing it from the manifest (and the
`chrome.permissions.request` call in popup.js) would speed review up at the
cost of not filling forms inside cross-origin iframes.
