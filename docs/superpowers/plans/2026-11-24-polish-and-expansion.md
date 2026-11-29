# Decifra: visual design, realistic samples and wider coverage

Date: 2026-11-24. Contest deadline: 2026-11-30 (6 days). This plan has three workstreams. For each one it says what ships **before submission (P0)** and what waits **until after (P1)**.

## What the code looks like today

- **Design.** The web app has one 181-line `index.css` with sensible tokens (paper/ink/seal, Atkinson Hyperlegible + Source Serif) but no layout or visual identity beyond that. The pages are plain lists and stacked buttons. The iOS app ([`Theme.swift`](../../../ios/Decifra/UI/Theme.swift)) copies the colours and uses default SwiftUI `List`/`Form`. Neither app has illustration, motion or hierarchy on the letter screen.
- **Samples.** Six `samples/letters/*.txt` files are rendered by [`render-samples.mjs`](../../../web/scripts/render-samples.mjs) into clean Helvetica PDFs that carry a text layer. A sample therefore goes through pdf.js text extraction, and OCR never runs. Nothing looks like a letter someone actually photographed.
- **Scope is hard-coded to Portugal, Finanças and AIMA** in these places:
  - `case-file.schema.json`: `agency` enum `financas|aima|other`, and `currency` enum `EUR`
  - the `readLetter` prompt ("immigrants in Portugal… Finanças… AIMA") and the `reply` prompt ("European Portuguese")
  - `redaction-rules.json`: `PT50` IBAN, NIF/NISS formats, Portuguese labels
  - `deadline/holidays.ts`: `PT_HOLIDAYS`
  - OCR: Tesseract `por` only (`ocr.ts`, `copy-tesseract.mjs`), and Vision `pt-PT` only (`Capture.swift`)
  - `detectLanguage` defaults to `pt`
  - `SAMPLES` / `Copy.samples` / `KIND_LABEL`, `catalogue.json`, and the home hero copy and README
- **Gap found while reading:** `extractPdf` returns empty pages for an image-only (scanned) PDF, because there is no OCR fallback. Most real PDFs an expat receives by email are scans. This has to be fixed before the realistic samples.

---

## 1. Visual design (web and iOS)

**Goal.** Someone holding a scary letter should feel calmer within five seconds. The look should be trustworthy, warm and clearly "official paper decoded", not a generic SaaS page.

### Direction
- **Concept: "the letter, annotated."** The original letter sits on a paper sheet, and the case file reads like margin notes and highlighter over it. The existing seal blue becomes a wax-seal or stamp motif. Urgency uses a three-step colour scale (act now / soon / info) shown as a stamp, so colour is not the only signal.
- One token set shared by both apps. Add `shared/design/tokens.json` (colour, type scale, radius, spacing, elevation), generate CSS variables for the web, and hand-mirror it into `Theme.swift` the same way the brain is synced.
- Typography: keep Atkinson Hyperlegible for UI and Source Serif for the letter itself. Add a real type scale and tighter display headings.
- Motion: the "decoding" moment (OCR → redaction → read) becomes a visible step-by-step progression, and is the signature animation. Everything else stays quiet. Respect `prefers-reduced-motion` and Reduce Motion.

### Screens, in priority order
1. **Letter view (the money screen).** Put a hero card at the top: urgency stamp, the deadline countdown as a big number, the amount, and the agency chip. Below it go next steps as a checklist, then documents, then a glossary shown as inline highlight-on-tap over the original text. "Ask" and "Reply" become sticky actions. On iOS this replaces the `List` with custom cards.
2. **Home.** A hero with a small illustration (a letter with redaction bars) and a single primary action. Samples become a **gallery of letter thumbnails** (see §2) grouped by country and agency, not a link list. "Your letters" become cards with a deadline ring.
3. **Review gate.** This is the privacy proof, so make it beautiful: the redacted letter with placeholder chips styled as black-bar "sealed" tokens, a legend counting what was hidden, and one clear "Send redacted text" button.
4. **Add letter / capture.** Big drop zone or scan button, progress for OCR, and a thumbnail of the image being read.
5. Ask, Reply, Receipts and Settings get consistent card, empty-state and loading patterns.

### How to execute
- Run the `impeccable` (or `frontend-design`) skill on the web first, Letter view → Home → Gate. Port the same components to SwiftUI afterwards.
- Take before/after screenshots of each screen at phone width and desktop, in light and dark.
- Keep these unchanged, because they are judged: the "On this device / Cloud, redacted" badge on every answer, receipts, the "Not found in the letter" honesty, and accessibility (contrast AA, 44pt targets, VoiceOver labels on the sealed tokens).
- Existing UI tests (`flow.test.tsx`, `letter.test.tsx`, `SmokeUITests`) assert on text and roles. Keep the copy stable, or update the tests in the same change.

**P0:** Letter view, Home and Review gate on web and iOS, plus the shared tokens. **P1:** the remaining screens, the illustration set, and an onboarding sheet.

---

## 2. Realistic sample letters

> **Status (2026-11-29): done for the nine existing samples.** `web/scripts/render-sample-images.mjs` renders each `.txt` as a letterhead page in headless Chrome (invented crest, address window, reference table, barcode), then a phone photo (`*.photo.jpg`, perspective, fold, uneven light, grain) and an image-only scan (`*.scan.pdf`). Web reads scanned PDFs with pdf.js + Tesseract; iOS reads samples from the photos with Vision. The PII-after-OCR tests (`web/src/extract/ocr-samples.test.ts`, `ios/DecifraCore/Tests/DecifraCoreTests/OCRSampleTests.swift`) found real leaks, fixed in the shared redactor without loosening the tests: names at the end of a line (two-column OCR), near-match labels ("Data d imento:"), accent-insensitive labels, OCR'd IBAN check digits, lone reference lines, short code labels ("NIE: …"), and names after an honorific when no addressee is found. iOS OCR now groups Vision's pieces into lines and reads letterhead columns in order, and renders scans at 2× (Vision drops blocks when a scan is upscaled). Not done: §3a PT agencies, a DGT sample, handwritten/crumpled variants.


**Goal.** A sample starts from something that looks like a real photo or scan, and the real capture pipeline runs on it: OCR → redaction → gate → read. Judges then see the hard part working, not a shortcut.

### Assets
For each sample, generate three files from one source:
1. `*.html`: a letter template with a realistic layout. That means a fictional letterhead (institution name as text plus a **generic, invented crest**, never real logos, so the "no official branding" promise in the README holds), sender block, window-envelope address block, reference table, body, signature line, page footer and a barcode-like strip. Use one template per agency "family" with shared CSS.
2. `*.scan.pdf`: an image-only PDF. Render the HTML at 200–300 dpi, add slight skew, grey noise and toner speckle, and embed it as an image with **no text layer**.
3. `*.photo.jpg`: a phone photo. Apply a perspective warp, a soft shadow, paper texture or crease, uneven lighting, a table or background edge, and JPEG compression.

Pipeline: `scripts/render-sample-images.mjs`. Playwright (already available as a plugin; add it as a dev dependency) screenshots the HTML. The degradation uses `sharp` plus a small canvas warp, or ImageMagick. Pick one in the spike. The `.txt` stays the ground truth for tests.

### App changes
- **Fix the scanned-PDF gap first.** In `extractPdf`, when a page has no text items, render it to a canvas with pdf.js and run `extractImage`. On iOS, do the same check in the PDFKit path with Vision fallback.
- Home samples gallery: show the photo thumbnail. Tapping it opens the add flow **with that file preloaded**, so the user sees the image and the OCR progress, then the gate. Offer a choice of "photo" or "scanned PDF" per sample.
- iOS: bundle the `.photo.jpg` files in the app and feed them through `Capture`/Vision exactly like a camera image.

### Tests (privacy is the risk here)
OCR introduces errors: `O` for `0`, split lines, lost diacritics. A missed NIF would leave the device unredacted.
- Add a test that OCRs each `*.photo.jpg` (Tesseract in Node on web, Vision in an iOS unit test). It asserts that **every value in the `--- PII ---` footer ends up redacted**, and that no PII value appears in the cloud payload.
- If a value fails, widen the labelled-value tolerance (already done for NIF with `[\dOlI]`) or add a near-match pass. Never loosen the test.
- Record OCR character accuracy per sample in the test output, so a regression in degradation strength is visible.

**P0:** HTML templates for the existing 6 letters plus the new PT ones (§3a), the photo and scan variants, the PDF OCR fallback, the gallery, and the PII-after-OCR test. **P1:** handwritten annotations or stamps, multi-page photos, and a "crumpled" hard mode.

---

## 3. Wider coverage

### 3.0 Prerequisite: generalise the brain (do this once, before adding anything)
Turn "Portugal" into data. Introduce a **jurisdiction pack** in `shared/brain/`:

**Done 2026-11-24.** As built:

```
shared/brain/
  prompts.json            country-neutral templates: {{intro}}, {{agencyRule}}, {{letterOrigin}}, {{replyLanguage}}
  case-file.schema.json   agency enum and letterType description are replaced per pack at load time (web)
  routing.json
  jurisdictions/pt.json   id, country, currency, ocr {tesseract, vision}, agencies, letterTypes, promptVars, holidays, redaction
```

- Remote Config: new clients read `prompts_v2` and `jurisdictions`. The legacy `prompts`, `redaction_rules` and `case_file_schema` are still generated, resolved for Portugal, and are byte-identical to before, so builds already shipped keep working.
- Letters store `country` (missing means `pt`). Deadline estimates use that pack's holidays. OCR takes the pack's language. The validator takes the pack's agencies and currency.
- **Spain pack done 2026-11-24** (`jurisdictions/es.json`): AEAT, Seguridad Social, Extranjería, DGT; DNI/NIE/NUSS/ES IBAN rules with `samples/redaction-golden.es.json` matched on web and iOS; national holidays; `spa` OCR on web, `es-ES` Vision; 3 samples; Settings "Where you live" on both apps; samples carry their own country. Not done: photo/scan versions of the Spanish samples (§2), the Gemini Nano Spanish-input check, DGT sample, seeding the new catalogue entries to Firestore.
- Originally listed as still to do when Spain lands: a pack picker or auto-detect, `spa` traineddata in `copy-tesseract.mjs`, the iOS `@Guide(.anyOf(...))` agency list in `FirebaseModelClient.swift` (it lists every pack's agencies), the `"portuguese"` key in the reply JSON, and the PT-only `SAMPLES`, catalogue and home copy.

The original sketch below is kept for context:

```
shared/brain/
  common/  case-file.schema.json, prompts.json (country-neutral, with {{country}}, {{agencies}}, {{replyLanguage}})
  jurisdictions/
    pt/  agencies.json, redaction-rules.json, holidays.json, catalogue.json, samples/
    es/  ...
```

- Schema: `agency` becomes a free string, validated against the pack's `agencies.json` ids (plus `other`). Add `country` (ISO 3166). `currency` becomes ISO 4217 (still EUR for all first-wave countries, but no longer an enum).
- Prompts: the country, agency list, letter language and reply register are interpolated. Today's PT wording becomes the `pt` pack's values, and the output for PT letters must not change. Re-run the sample tests to prove it.
- Redaction: rules compose as `common` (email, IBAN for **all** countries with a mod-97 check, phone in E.164) plus the pack's rules. Keep the golden-file approach per country (`samples/<cc>/redaction-golden.json`), shared by web and iOS as today.
- Deadlines: `holidays.json` per pack, and the PT shortcut comment stays valid. For countries with regional holidays (DE by state, ES by community), use national holidays only, and the "Estimate — confirm with the agency" label already covers this. Keep that label.
- OCR: lazy-load Tesseract traineddata per pack (`spa`, `deu`, `nld`, `fra`, `ita`). Each is 2–4 MB, so download it on first use, not at startup. On iOS, set Vision `recognitionLanguages` from the pack.
- Country selection: a "Where do you live?" setting (default from locale), plus a cross-check with `detectLanguage`. If they disagree, ask the user and don't guess. A letter from an unknown country gets common redaction only and the review gate. It is never read on device without the gate.
- Remote Config: the brain is one template today. Check the template size limit before multiplying it by N countries. Fallback: Remote Config serves the common brain and per-country pack ids, and the packs ship in the app bundle and Hosting.
- UI copy: "Finanças or AIMA" → "Understand the official letter you got". Agency chips come from the pack. Rewrite the README intro.

This is the largest refactor in the plan and touches web, iOS and Remote Config at once. Do it in one branch, with the existing 133 web and 81 iOS tests green before adding new data.

### 3a. More Portuguese institutions

> **Status (2026-11-29): P0 done.** Segurança Social (`seguranca_social`), road-traffic fines (`ansr`, also PSP/GNR) and the courts (`tribunal`) are in the PT pack, with letter types, catalogue entries, one sample each (txt, digital PDF, photo, scan) and redaction for number plates (new `PLATE` seal), court process numbers, "Auto n.º" and payment references. A court letter is forced to `act_now` with a "talk to a lawyer / legal aid" first step by the validator (`alwaysActNow` in the pack), tested on web and iOS. The legacy Remote Config prompts for builds before packs stay frozen to the Finanças/AIMA wording. **P1 done the same day:** IMT (`imt`), Câmara Municipal (`camara_municipal`), SNS (`sns`) and IRN (`irn`), with one sample each, catalogue entries, and new `LICENCE` (driving licence) and `UTENTE` (SNS user number) seals. The not-a-letter notice now reads "a Portuguese public service".
Ordered by how often expats get letters, and how scary they are:

| Agency | Typical letters | New redaction / data needs |
|---|---|---|
| **Segurança Social** | contribution debt (dívida de contribuições), self-employed quarterly declaration, benefit decisions, NISS assignment | NISS already exists; add "Referência de pagamento", "Entidade" |
| **ANSR / PSP / GNR** (traffic) | speeding fine (auto de contraordenação), right to defend in 15 days | number plate (`AA-00-AA` and its variants), case number |
| **IMT** | foreign driving licence exchange, convocation, refusal | licence number, IMT process number |
| **Tribunais / Justiça** (incl. IRN) | court citação/notificação, IRN nationality process, registry requests | court process number (`1234/25.6T8LSB`), IRN process |
| **Câmara Municipal** | municipal fees, works licence, waste/water bills, residence certificate (atestado de residência) | Câmara process numbers; address already exists |
| **SNS / Centro de Saúde** | utente registration, user fees debt, appointment | Número de utente (9 digits, like a NIF, so label-anchored) |

For each one, add catalogue entries (title, typical documents, official link), 1–2 samples (txt + HTML + photo), redaction rules with golden cases, and prompt glossary hints. A court citação must always come out `act_now`, with a "talk to a lawyer" next step and no advice. Add a test for this.

**P0:** Segurança Social, ANSR traffic fines and Tribunais (the three with the highest stakes). **P1:** IMT, Câmara, SNS, IRN.

### 3b. More countries
**Selection criteria:** a large foreign-resident population that often doesn't speak the language, bureaucracy that runs on paper letters, and EU membership so the EUR and GDPR assumptions hold.

| Wave | Country | Why | First agencies | ID formats to redact |
|---|---|---|---|---|
| 1 | **Spain** | ~7M foreign residents; huge UK, LatAm, Moroccan and Ukrainian communities; heavy letter bureaucracy | Agencia Tributaria, Seguridad Social, Extranjería / Policía (NIE, TIE), DGT fines, Ayuntamiento | DNI/NIE (with check letter), NUSS, Spanish IBAN, matrícula |
| 1 | **Germany** | the largest absolute foreign population in the EU; "Behördendeutsch" is famously hard; letters are the default channel | Finanzamt, Ausländerbehörde, Jobcenter / Agentur für Arbeit, Rundfunkbeitrag, Krankenkasse, Bußgeldstelle | Steuer-ID (11 digits, checksum), Steuernummer, Aktenzeichen, Sozialversicherungsnummer, Beitragsnummer |
| 2 | **Netherlands** | large English-speaking expat base that doesn't read Dutch; Belastingdienst letters are a known pain | Belastingdienst / Toeslagen, IND, Gemeente, CJIB fines, DUO | BSN (9 digits, 11-proof check) |
| 2 | **France** | large immigrant population; préfecture and CAF letters | DGFiP (impôts), Préfecture / ANEF, CAF, CPAM, URSSAF | NIR (15 digits + key), numéro fiscal (13), numéro allocataire |
| 3 | **Italy** | growing foreign population; Questura and Agenzia delle Entrate | Agenzia delle Entrate, Questura / Prefettura, INPS, Comune | codice fiscale (16-character checksum) |

**Hybrid bonus to check:** `routing.json` already lists `es`, `de`, `fr` in `chromeLocalLanguages`. If Gemini Nano really reads Spanish, German and French input, those letters could be **read on device in Chrome**, behind the same gate logic. Portuguese letters can't do that today. That makes the "hybrid" story stronger for the contest. Check it in a spike against Chrome 148's language support before promising it. Do the same check for Apple's on-device model coverage of each language (Dutch especially).

Per country, the same checklist as 3a: pack, agencies, catalogue, redaction rules with golden cases (web and iOS byte-for-byte), holidays, OCR language, 3+ samples (txt, HTML, photo, scan), reply register (German "Sie", Spanish "usted", French "vous"), and the README.

**P0 (decided 2026-11-24):** Spain, end to end, as proof that the pack architecture works. That means Agencia Tributaria, Seguridad Social and Extranjería/Policía (NIE/TIE), with DGT fines if time allows, plus DNI/NIE/NUSS redaction with golden cases on web and iOS, national holidays, `spa` OCR, 3 samples (photo and scan) and replies in the "usted" register. If Spain's redaction tests aren't green on both platforms by Nov 28, it ships hidden behind the pack switch, not half-on. **P1:** Germany, then wave 2 and 3.

---

## Schedule (6 days)

| Day | Work |
|---|---|
| Nov 24–25 | §3.0 brain generalisation (PT-only, no behaviour change), PDF OCR fallback, sample HTML templates and the degradation script |
| Nov 25–26 | Design tokens, then the Letter view, Home (with the gallery) and Review gate on web |
| Nov 26–27 | Same three screens on iOS; PII-after-OCR tests; PT agencies: Segurança Social, ANSR, Tribunais |
| Nov 27–28 | Spain pack: agencies, catalogue, redaction and golden cases (web and iOS), holidays, `spa` OCR, 3 samples, reply register. Nano Spanish-input spike on Nov 27 morning |
| Nov 29 | Remote Config deploy, Hosting deploy, TestFlight build 4, new screenshots, README and demo-script update |
| Nov 30 | Buffer only. No features. |

You can run §1 (design) and §2 (sample assets) in parallel in separate worktrees, because they touch different files. §3.0 blocks §3a and §3b, and §2's samples for new agencies depend on §3a.

## Risks
- **Privacy regressions from OCR or new ID formats.** These are the core promise. No country or agency is enabled without golden redaction tests and the PII-after-OCR test passing on both platforms.
- **Scope creep against the deadline.** Spain is in P0, which makes Nov 27–28 the tightest days. If §3.0 slips past Nov 25, cut the P1 PT agencies before cutting Spain's tests. Germany plus wave 2 are realistically post-submission. Don't half-ship a country, because a pack without tested redaction must stay off.
- **Legal tone.** Court and police letters carry higher stakes. Keep "not legal advice", and point to a lawyer or the free legal-aid route (apoio judiciário) rather than suggesting actions.
- **Branding.** Realistic is fine, impersonation is not. Use invented crests and the text-only institution names that the letters themselves contain.
- **Remote Config size** with N packs. Verify before §3b.

## Open questions for you
1. ~~Spain in P0?~~ Yes (decided 2026-11-24).
2. Should country be picked by the user, auto-detected, or both? (The plan says both, and asks when they disagree.)
3. Are you OK adding `sharp` and Playwright as **dev-only** dependencies for the sample pipeline?
