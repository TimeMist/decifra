# Decifra — Web App and Shared Firebase Brain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A hosted Chrome web app that turns a photo or PDF of a Finanças/AIMA letter into a plain-English case file, with identity redacted on the device, follow-ups answered on the device, Portuguese reply drafts, and a receipt for every cloud call; plus the Firebase project and the shared "brain" (prompts, schema, redaction and routing rules) that the iOS app will reuse.

**Architecture:** Static Vite + React + TypeScript SPA on Firebase Hosting. All private work (text extraction, redaction, restore, storage, on-device inference) runs in the browser. Cloud inference goes through Firebase AI Logic hybrid models with App Check. The brain lives as JSON in `shared/brain/`, is compiled into a Remote Config template, and is bundled as in-app defaults.

**Tech Stack:** Vite, React 19, TypeScript, `firebase@^13` (`firebase/ai`, `firebase/app-check`, `firebase/auth`, `firebase/remote-config`, `firebase/firestore`), `pdfjs-dist`, `tesseract.js` (`por`), `idb-keyval`, Vitest, @testing-library/react, jsdom, fake-indexeddb. Firebase CLI for deploys.

**Spec:** `docs/specs/2026-11-18-letter-decoder-design.md` (read it before any task). The iOS app is a separate plan, written after Task 12.

## Global Constraints

- Firebase JS SDK ≥ 12.5.0 (use `^13`); cloud model name comes from Remote Config, default `gemini-3.5-flash-lite`.
- **Unredacted text is only ever sent with `InferenceMode.ONLY_ON_DEVICE`. Anything sent with a cloud-capable mode (`ONLY_IN_CLOUD`) must be redacted. Never use `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD`**: their silent fallback could send real identifiers to the cloud.
- The route badge shows the actual `result.response.inferenceSource` (`"on_device"` → "On this device", `"in_cloud"` → "Cloud, redacted"), never the requested route.
- Chrome on-device: ~9,216 tokens per request, single-turn, no Portuguese (en, ja, es, de, fr only). `initializeDeviceModel()` only from a user gesture.
- App Check required on every AI call (reCAPTCHA Enterprise in production, debug provider in dev). Debug tokens never committed.
- Anonymous Auth only; no profile. Firestore holds only the public letter-type catalogue; no user data ever written to Firestore.
- Letters, case files, placeholder maps and receipts live only in IndexedDB.
- Fixed copy: disclaimer "This is an explanation, not legal advice. Check with the agency." · missing field "Not found in the letter" · deadline estimate label "Estimate — confirm with the agency" · badges "On this device" / "Cloud, redacted".
- No real letters, real personal data or official logos/branding anywhere in the repo. Sample letters are fictional and marked "SAMPLE".
- Repo public, Apache-2.0 `LICENSE` at root, Firebase AI Logic imported and called in `web/src/ai/`.
- UI language English. Supports Chrome desktop; any other browser gets the cloud path only (still redacted, still gated).

## Review Focus

1. **OCR damages a NIF** (one digit misread, checksum now fails): a 9-digit number next to a NIF label ("NIF", "Contribuinte", "N.º de contribuinte") is still redacted. → Task 3 test `redacts labelled NIF even when checksum fails`.
2. **The model invents or paraphrases a deadline/amount:** if its `sourceQuote` isn't found in the redacted letter text, the field becomes null and the UI shows "Not found in the letter". → Task 6 test `drops deadline whose quote is not in the letter`.
3. **The on-device model disappears mid-session** (download not finished, quota, unsupported hardware): a follow-up that would have run locally goes to the cloud using only the redacted case file, never the restored one. → Task 6 test `follow-up falls back to cloud with redacted case file only`.
4. **The name recurs in a different form** ("JOÃO SILVA" in the header, "Sr. João Silva" and "Silva" in the body): every form is redacted, case- and accent-insensitively. → Task 3 test `redacts recurring name in any case and accent form`.
5. **Not a letter at all** (receipt photo, blank page, a letter in another language): the app still produces a case file with `letterType: "other"` and the UI says "This doesn't look like an official letter from Finanças or AIMA." → Task 6 test `marks non-letters as other` and Task 10 test `shows not-a-letter notice`.

---

## File Structure

```
decifra/
  LICENSE                          Apache-2.0
  README.md                        value prop, how AI Logic is used, setup, samples
  firebase.json  .firebaserc  firestore.rules  firestore.indexes.json
  shared/brain/                    one brain for web + iOS
    prompts.json                   { readLetter, followUp, reply }
    case-file.schema.json          JSON Schema of CaseFile
    redaction-rules.json           patterns + labels + salutations
    routing.json                   RoutingRules
  scripts/build-remote-config.mjs  shared/brain → remoteconfig.template.json
  scripts/seed-catalogue.mjs       samples/catalogue.json → Firestore
  samples/letters/*.txt            fictional letters (fixtures + demo)
  samples/letters/*.pdf|png        rendered versions for the demo
  samples/catalogue.json           public letter-type catalogue
  spike/                           Task 0 throwaway
  docs/spike-notes.md              Task 0 findings
  web/
    src/types.ts                   shared types (below)
    src/firebase.ts                app, App Check, anon auth
    src/brain.ts                   load brain from Remote Config with bundled defaults
    src/extract/pdf.ts  ocr.ts  ocr.worker.ts  pages.ts
    src/redact/redact.ts  nif.ts  restore.ts
    src/route/route.ts  language.ts
    src/ai/models.ts  readLetter.ts  followUp.ts  reply.ts  validate.ts
    src/deadline/deadline.ts  holidays.ts
    src/store/letters.ts  receipts.ts
    src/catalogue.ts
    src/ui/...                     screens and components (Tasks 9–11)
    test/fixtures.ts               loads samples/letters/*.txt
```

### Shared types (`web/src/types.ts`, created in Task 1, used everywhere)

```ts
export type PlaceholderKind = 'NIF'|'NISS'|'IBAN'|'POSTCODE'|'PHONE'|'EMAIL'|'PROCESS'|'DOCREF'|'DOB'|'NAME'|'ADDRESS'|'CUSTOM';
export interface Span { placeholder: string; kind: PlaceholderKind; start: number; end: number } // offsets in redacted text
export interface Redaction { redacted: string; map: Record<string, string>; spans: Span[] }       // placeholder → real value
export type Route = 'local' | 'cloud_redacted';
export interface RouteDecision { route: Route; reason: string }
export type Deadline =
  | { kind: 'absolute'; date: string; sourceQuote: string }                                       // YYYY-MM-DD
  | { kind: 'relative'; count: number; unit: 'business_days'|'calendar_days'; from: string; sourceQuote: string };
export interface CaseFile {
  agency: 'financas'|'aima'|'other'; letterType: string; summary: string;
  urgency: 'act_now'|'soon'|'info_only'; deadline: Deadline|null;
  amount: { value: number; currency: 'EUR'; sourceQuote: string }|null;
  explanation: string; nextSteps: string[]; documents: string[];
  glossary: { term: string; meaning: string }[]; consequencesIfIgnored: string; confidenceNotes: string;
}
export interface QA { question: string; answer: string; source: 'on_device'|'in_cloud'; at: number }
export interface Letter {
  id: string; createdAt: number; title: string; pages: string[]; originalText: string;
  redaction: Redaction; caseFile: CaseFile; /* redacted; restore at render */ caseSource: 'on_device'|'in_cloud';
  receivedOn?: string; doneSteps: number[]; qa: QA[];
}
export interface Receipt { id: string; letterId: string; at: number; kind: 'read'|'followup'|'reply'; model: string; sentText: string }
export interface RedactionRules {
  patterns: { kind: PlaceholderKind; regex: string; flags: string }[];
  labelled: { kind: PlaceholderKind; labels: string[]; value: string }[];   // value = regex for the token after the label
  salutations: string[];                                                    // regexes that open the addressee block
  postcode: string;
}
export interface RoutingRules { chromeLocalLanguages: string[]; onDeviceMaxTokens: number; charsPerToken: number }
export interface Brain {
  prompts: { readLetter: string; followUp: string; reply: string };
  caseFileSchema: object; redaction: RedactionRules; routing: RoutingRules; cloudModel: string;
}
```

---

### Task 0: Day-1 spike (throwaway)

Answers three questions the design depends on. No tests; findings drive `routing.json` defaults.

**Files:** Create `spike/index.html`, `spike/main.ts`, `docs/spike-notes.md`

- [ ] **Step 1:** In a throwaway Vite page using `firebase/ai` with a dev Firebase project and App Check debug token, call `initializeDeviceModel()` on a button click and log progress.
- [ ] **Step 2:** With `ONLY_ON_DEVICE`, send `samples/letters/financas-liquidacao.txt` (from Task 3; a 10-line stand-in is fine today) asking for a 3-sentence English summary. Try (a) `onDeviceParams.createOptions.expectedInputs: [{type:'text', languages:['pt']}]` and (b) `languages:['en']`. Record: throws? output quality?
- [ ] **Step 3:** Confirm `result.response.inferenceSource` is `"on_device"` / `"in_cloud"` for `ONLY_ON_DEVICE` / `ONLY_IN_CLOUD`.
- [ ] **Step 4:** Confirm structured output on-device and in cloud with one small schema: record the exact config path that works for each (cloud: `inCloudParams.generationConfig.responseMimeType/responseSchema`; on-device: check whether the SDK maps `responseSchema` or needs `onDeviceParams.promptOptions.responseConstraint`).
- [ ] **Step 5:** Write `docs/spike-notes.md` with the four answers and the exact config snippets. If Portuguese worked well with (b), note "pt local on Chrome: candidate", but `routing.json` keeps `chromeLocalLanguages: ["en","es","de","fr","ja"]` unless the user approves changing it.
- [ ] **Step 6:** Commit `spike/` and `docs/spike-notes.md`.

### Task 1: Repo, Firebase project, app shell

**Files:** Create `LICENSE`, `.gitignore`, `firebase.json`, `.firebaserc`, `firestore.rules`, `web/` (Vite React TS), `web/src/types.ts`, `web/src/firebase.ts`, `web/src/main.tsx`, `web/src/App.tsx`; Test `web/src/App.test.tsx`

**Interfaces:**
- Produces: all types above; `initFirebase(): { app: FirebaseApp; ai: AI; db: Firestore }` (idempotent; initializes App Check — debug provider when `import.meta.env.DEV`, `ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_KEY)` otherwise — then `signInAnonymously`); `getAI(app, { backend: new GoogleAIBackend() })`.

- [ ] **Step 1:** Scaffold `web/` with Vite React TS; add Vitest + jsdom + @testing-library/react; `npm test` runs Vitest. Copy the spec and this plan into `docs/`.
- [ ] **Step 2: Write the failing test** `renders app name`: `render(<App/>)`; `expect(screen.getByRole('heading',{name:'Decifra'})).toBeInTheDocument()`.
- [ ] **Step 3:** Run `npm test` → FAIL.
- [ ] **Step 4:** Implement `App` heading, `types.ts`, `firebase.ts`. `firestore.rules`: `match /catalogue/{doc=**} { allow read: if true; allow write: if false; }` and deny everything else. `firebase.json`: hosting `public: web/dist`, SPA rewrite to `/index.html`, firestore rules, `remoteconfig.template: remoteconfig.template.json`.
- [ ] **Step 5:** Run `npm test` → PASS. Run `npm run build` → succeeds.
- [ ] **Step 6:** In the Firebase console: create project, enable AI Logic (Gemini Developer API), App Check (reCAPTCHA Enterprise for web, enforcement on for AI Logic), Anonymous Auth, Firestore. Record project id in `.firebaserc` only (no secrets in repo; `.env.local` gitignored).
- [ ] **Step 7:** Commit: `chore: scaffold Decifra web app and Firebase project`.

### Task 2: Shared brain and Remote Config

**Files:** Create `shared/brain/{prompts,case-file.schema,redaction-rules,routing}.json`, `scripts/build-remote-config.mjs`, `web/src/brain.ts`; Test `web/src/brain.test.ts`

**Interfaces:**
- Consumes: `initFirebase()`.
- Produces: `defaultBrain: Brain` (imports the four JSON files); `loadBrain(): Promise<Brain>` (Remote Config `fetchAndActivate` with `minimumFetchIntervalMillis` 1h; params `prompts`, `case_file_schema`, `redaction_rules`, `routing`, `cloud_model`, each a JSON string; any param missing or unparseable → that part of `defaultBrain`); `parseBrain(values: Record<string,string>): Brain` (pure, used by `loadBrain`).

- [ ] **Step 1: Write failing tests:**
  - `parseBrain falls back per param`: `parseBrain({ cloud_model: 'gemini-x', routing: '{bad json' })` → `.cloudModel === 'gemini-x'`, `.routing` deep-equals `defaultBrain.routing`.
  - `default routing`: `defaultBrain.routing` equals `{ chromeLocalLanguages: ['en','es','de','fr','ja'], onDeviceMaxTokens: 6000, charsPerToken: 4 }`.
  - `schema requires every CaseFile key`: `defaultBrain.caseFileSchema.required` contains all 13 `CaseFile` keys.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Write the JSON files. `case-file.schema.json` mirrors `CaseFile` exactly (enums for `agency`, `urgency`, deadline `kind`/`unit`). `prompts.json`: wording is the builder's; each prompt must state its inputs as `{{redactedLetter}}`, `{{caseFile}}`, `{{question}}`, `{{intent}}`, require placeholders like `[NIF_1]` to be copied verbatim, require `sourceQuote` to be an exact substring of the letter, and say "use null when not stated". `redaction-rules.json` is filled in Task 3. `build-remote-config.mjs` writes `remoteconfig.template.json` with each file as a JSON-string parameter plus `cloud_model: "gemini-3.5-flash-lite"`.
- [ ] **Step 4:** Implement `parseBrain`, `loadBrain`. Run → PASS.
- [ ] **Step 5:** `node scripts/build-remote-config.mjs && firebase deploy --only remoteconfig` → template visible in console.
- [ ] **Step 6:** Commit: `feat: shared brain served via Remote Config`.

### Task 3: Sample letters and redaction

**Files:** Create `samples/letters/` (6 letters), `web/test/fixtures.ts`, `web/src/redact/{nif,redact,restore}.ts`, fill `shared/brain/redaction-rules.json`; Test `web/src/redact/redact.test.ts`

**Interfaces:**
- Consumes: `RedactionRules`, `Redaction`, `Span`.
- Produces: `isValidNif(digits: string): boolean`; `redact(text: string, rules: RedactionRules): Redaction`; `addCustomRedaction(r: Redaction, phrase: string): Redaction` (redacts every occurrence of `phrase` in `r.redacted`, accent/case-insensitive, as `CUSTOM_n`); `restore(s: string, map: Record<string,string>): string`; `restoreDeep<T>(value: T, map): T` (restores every string in an object).

- [ ] **Step 1:** Write six fictional letters (UTF-8 text, each headed "SAMPLE — fictional letter"): `financas-liquidacao.txt` (IRS assessment, amount, absolute deadline), `financas-coima.txt` (fine, "15 dias úteis a contar da notificação"), `financas-falta-entrega.txt` (missing declaration), `aima-convocatoria.txt` (appointment summons, date, documents list), `aima-documentos.txt` (missing documents request, "10 dias"), `aima-renovacao.txt` (renewal notice). Each has an addressee block opened by a salutation, a NIF (some with valid checksum, one labelled with an invalid checksum), and at least one of NISS, IBAN, phone, email, process number, date of birth; one letter repeats the name as "Sr. <Name>" and the surname alone in the body. `fixtures.ts` exports `letter(name): string` and `piiOf(name): string[]` (the real values each letter contains, listed in a `--- PII ---` footer that `letter()` strips).
- [ ] **Step 2: Write failing tests** (all with `defaultBrain.redaction`):
  - `isValidNif`: `'123456789'` → true; `'123456780'` → false.
  - `no PII survives` (per sample): for every value in `piiOf(name)`, `redact(letter(name)).redacted` doesn't contain it (whitespace-normalized).
  - `redacts labelled NIF even when checksum fails`: `'NIF: 123456780'` → redacted contains `[NIF_1]`, not the digits.
  - `does not redact unlabelled 9-digit number with invalid checksum`: `'Montante 123456780'` is unchanged.
  - `redacts recurring name in any case and accent form`: addressee `JOÃO SILVA`, body `Sr. João Silva` and `silva` → no form of the name remains; every occurrence maps to `[NAME_1]` (full) or the same placeholder per token.
  - `keeps amounts, dates and agency names`: `'€ 1.234,56'`, `'até 15/12/2026'`, `'Autoridade Tributária'` unchanged.
  - `same value same placeholder`: a NIF appearing twice → both `[NIF_1]`.
  - `addCustomRedaction redacts every occurrence`.
  - `restore round-trip`: `restore(r.redacted, r.map) === original` for every sample.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implement. Rules: NIF = 9 digits with valid checksum anywhere, or any 9 digits after a NIF label; NISS = 11 digits starting 1|2; IBAN = `PT50` + 21 digits with optional spaces; postcode `\d{4}-\d{3}`; phone `(\+351\s?)?[29]\d{2}\s?\d{3}\s?\d{3}`; email; labelled PROCESS/DOCREF/DOB ("Processo", "N.º de processo", "Título de residência", "Autorização de residência", "Referência", "Data de nascimento"). Addressee block: first line matching a salutation (e.g. `Ex\.?m[oa]s?\.?(\s*\(a\))?\s*(Sr|Senhor)`, `Destinatário:`, `Nome:`) → the name (rest of that line, else next non-empty line) is `NAME_1`; following lines up to and including the first postcode line are `ADDRESS_1`. Then redact the full name and each name token of ≥ 4 letters as whole words, matching on accent-folded lowercase. Overlaps: earliest-longest match wins.

  NIF checksum (the only algorithm the tests don't pin):
  ```ts
  const s = [...d.slice(0, 8)].reduce((a, c, i) => a + +c * (9 - i), 0) % 11;
  return +d[8] === (s < 2 ? 0 : 11 - s);
  ```
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6:** Commit: `feat: on-device redaction with sample letters`.

### Task 4: Text extraction

**Files:** Create `web/src/extract/{pdf,ocr,ocr.worker,pages}.ts`, render `samples/letters/*.pdf` and one multi-page `.png` pair; Test `web/src/extract/extract.test.ts`

**Interfaces:**
- Produces: `extractPdf(file: File): Promise<string[]>` (one string per page, pdf.js text layer, lines joined by `\n`); `extractImage(file: File, onProgress?: (p: number) => void): Promise<string>` (Tesseract.js `por`, in a Web Worker, language data self-hosted under `web/public/tesseract/`); `joinPages(pages: string[]): string` (`pages.join('\n\n--- page break ---\n\n')`).

- [ ] **Step 1: Write failing tests:** `extractPdf reads each page` on `samples/letters/aima-convocatoria.pdf` (2 pages) → length 2, page 1 contains "Convocatória"; `joinPages keeps order`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Manual check:** in Chrome, OCR `samples/letters/financas-coima-p1.png` → text contains "dias úteis"; time < 15 s on the dev Mac. Record time in `docs/spike-notes.md`.
- [ ] **Step 6:** Commit: `feat: PDF and on-device OCR extraction`.

### Task 5: Routing and language

**Files:** Create `web/src/route/{route,language}.ts`; Test `web/src/route/route.test.ts`

**Interfaces:**
- Produces: `detectLanguage(text: string): Promise<string>` (Chrome `LanguageDetector` when present; else `'pt'`); `estimateTokens(text: string, r: RoutingRules): number` (`Math.ceil(text.length / r.charsPerToken)`); `routeRead(i: { language: string; tokens: number; deviceReady: boolean }, r: RoutingRules): RouteDecision`; `routeFollowUp(i: { tokens: number; deviceReady: boolean }, r: RoutingRules): RouteDecision`; `deviceStatus(): Promise<'ready'|'downloadable'|'downloading'|'unavailable'>` (wraps `LanguageModel.availability()`; `'unavailable'` when the global is missing).

- [ ] **Step 1: Write failing tests** (default routing):
  - `Portuguese letter goes to cloud`: `{language:'pt', tokens:800, deviceReady:true}` → `cloud_redacted`, reason `"Portuguese isn't supported by this browser's on-device model"`.
  - `English letter stays local`: `{language:'en', tokens:800, deviceReady:true}` → `local`.
  - `device not ready`: `{language:'en', tokens:800, deviceReady:false}` → `cloud_redacted`, reason `"The on-device model isn't available on this computer"`.
  - `too long for device`: `{language:'en', tokens:7000, deviceReady:true}` → `cloud_redacted`, reason `"Too long for the on-device model"`.
  - `follow-up local when it fits`, `follow-up cloud when too long`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: on-device routing rules`.

### Task 6: AI layer

**Files:** Create `web/src/ai/{models,validate,readLetter,followUp,reply}.ts`; Test `web/src/ai/ai.test.ts`

**Interfaces:**
- Consumes: `Brain`, `Redaction`, `restoreDeep`, `routeRead`, `routeFollowUp`, `CaseFile`, `Receipt`.
- Produces:
  - `localModel(brain): GenerativeModel` (`ONLY_ON_DEVICE`, English in/out) and `cloudModel(brain): GenerativeModel` (`ONLY_IN_CLOUD`, `inCloudParams.model = brain.cloudModel`), structured-output config per `docs/spike-notes.md`.
  - `validateCaseFile(cf: CaseFile, letterText: string): CaseFile` — nulls `deadline`/`amount` whose `sourceQuote` isn't a whitespace-normalized substring of `letterText`; coerces unknown enum values to `'other'`/`'info_only'`.
  - `readLetter(text: string, red: Redaction, decision: RouteDecision, brain): Promise<{ caseFile: CaseFile; source: 'on_device'|'in_cloud'; receipt?: Omit<Receipt,'id'|'letterId'|'at'> }>` — local: prompt with original `text`, `localModel`; cloud: prompt with `red.redacted`, `cloudModel`, returns a receipt whose `sentText` is the exact prompt. Returned `caseFile` is always the redacted form (local results are re-redacted by applying `red.map` in reverse).
  - `askFollowUp(question: string, letter: Letter, decision: RouteDecision, brain): Promise<{ qa: QA; receipt? }>` — local: restored case file; cloud: redacted case file only, answer restored before return.
  - `draftReply(intent: 'more_time'|'send_documents'|'dispute'|'question', note: string, letter: Letter, brain): Promise<{ portuguese: string; english: string; receipt }>` — always cloud, redacted inputs, outputs restored.
  - `source` is always taken from `result.response.inferenceSource`.

- [ ] **Step 1: Write failing tests** with `vi.mock('firebase/ai')` returning a fake model that records prompts and returns fixed JSON:
  - `cloud read sends only redacted text`: for every sample, recorded prompt contains no value from `piiOf(name)`; receipt `sentText` equals the recorded prompt.
  - `local read uses ONLY_ON_DEVICE`, `cloud read uses ONLY_IN_CLOUD` (assert the `mode` passed to `getGenerativeModel`); no call ever uses a PREFER mode.
  - `drops deadline whose quote is not in the letter`: fake returns `deadline.sourceQuote: 'até amanhã'` → `caseFile.deadline === null`.
  - `keeps deadline whose quote is in the letter`.
  - `follow-up falls back to cloud with redacted case file only`: decision `cloud_redacted` → prompt has placeholders, no PII; `qa.answer` has real values restored.
  - `marks non-letters as other`: fake returns `agency:'zzz'` → `'other'`.
  - `source follows inferenceSource`: fake response `inferenceSource:'in_cloud'` on a local request → `source === 'in_cloud'`.
  - `reply draft restored locally`: fake returns `"[NAME_1] solicita…"` → `portuguese` contains the real name.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Manual check** against the real project (dev, debug App Check token): read `financas-coima.txt` via cloud → valid case file with relative deadline `count: 15, unit: 'business_days'`.
- [ ] **Step 6:** Commit: `feat: hybrid AI layer with redacted cloud calls`.

### Task 7: Deadlines

**Files:** Create `web/src/deadline/{deadline,holidays}.ts`; Test `web/src/deadline/deadline.test.ts`

**Interfaces:**
- Produces: `PT_HOLIDAYS: Set<string>` (2026 and 2027 national holidays, YYYY-MM-DD); `estimateDeadline(d: Extract<Deadline,{kind:'relative'}>, receivedOn: string): string`; `daysLeft(dateISO: string, today: string): number`.

- [ ] **Step 1: Write failing tests:**
  - `15 business days skips weekends and holidays`: from `'2026-11-20'` → `'2026-12-15'` (skips Dec 1 and Dec 8).
  - `10 calendar days`: from `'2026-11-20'` → `'2026-11-30'`.
  - `calendar deadline on a weekend moves to next business day`: 8 calendar days from `'2026-11-20'` → `'2026-11-30'`.
  - `daysLeft('2026-12-15','2026-11-20') === 25`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Counting starts the day after `receivedOn`. Holidays: 2026-01-01, 04-03, 04-25, 05-01, 06-04, 06-10, 08-15, 10-05, 11-01, 12-01, 12-08, 12-25; 2027-01-01, 03-26, 04-25, 05-01, 05-27, 06-10, 08-15, 10-05, 11-01, 12-01, 12-08, 12-25. Comment: `// shortcut: national holidays 2026–27 only, no municipal holidays; compute Easter-based dates before 2028.`
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit: `feat: relative deadline estimates`.

### Task 8: Local storage and catalogue

**Files:** Create `web/src/store/{letters,receipts}.ts`, `web/src/catalogue.ts`, `samples/catalogue.json`, `scripts/seed-catalogue.mjs`; Test `web/src/store/store.test.ts`

**Interfaces:**
- Produces: `saveLetter(l: Letter)`, `getLetter(id)`, `listLetters(): Promise<Letter[]>` (newest first), `deleteLetter(id)` (also deletes its receipts), `deleteEverything()`; `addReceipt(r: Receipt)`, `listReceipts(letterId)`; `getCatalogueEntry(agency, letterType): Promise<{ title: string; typicalDocuments: string[]; officialUrl: string } | null>` (Firestore `catalogue/{agency}_{letterType}`, cached in memory).

- [ ] **Step 1: Write failing tests** (fake-indexeddb): `list newest first`; `deleteLetter removes its receipts`; `deleteEverything empties both stores`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `idb-keyval` (two `createStore`s). **Step 4:** Run → PASS.
- [ ] **Step 5:** Write `samples/catalogue.json` (one entry per sample letter type, official URLs to portaldasfinancas.gov.pt / aima.gov.pt pages, text only, no logos); `node scripts/seed-catalogue.mjs` seeds it (admin credentials from a local, gitignored service-account file); `firebase deploy --only firestore:rules`.
- [ ] **Step 6:** Commit: `feat: local letter store and public catalogue`.

### Task 9: Home, add a letter, review gate

**Files:** Create `web/src/ui/{Home,AddLetter,ReviewGate,Processing,ModelStatus,RouteBadge}.tsx`, router in `App.tsx`; Test `web/src/ui/flow.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–8.
- Produces: routes `/`, `/add`, `/letter/:id`, `/letter/:id/ask`, `/letter/:id/reply`, `/letter/:id/receipts`; `<RouteBadge source="on_device"|"in_cloud" reason?: string />`.

Behaviour: Home lists letters and shows `ModelStatus` (ready / downloading with % / "Get on-device AI" button that calls `initializeDeviceModel` / unavailable with reason). Add accepts multiple images or one PDF, shows pages in order with editable extracted text, then shows the decision. When the route is `cloud_redacted`, `ReviewGate` shows the redacted text with placeholders highlighted, lets the user tap a word to redact it (`addCustomRedaction`), and only "Send" proceeds. `Processing` shows steps "Reading", "Removing your details", "Explaining", then saves the letter (+ receipt) and navigates to `/letter/:id`.

- [ ] **Step 1: Write failing tests** (AI layer mocked):
  - `cloud read waits for Send`: after extraction, `readLetter` not called until the "Send" button is clicked.
  - `tapping a word redacts it before sending`: click a word → the `Redaction` passed to `readLetter` has it in `map` and not in `redacted`.
  - `local read skips the gate` when decision is `local`.
  - `RouteBadge shows "Cloud, redacted"` for `in_cloud`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: add-letter flow with review gate`.

### Task 10: Letter view

**Files:** Create `web/src/ui/{LetterView,DeadlineCard,Glossary,OriginalText}.tsx`; Test `web/src/ui/letter.test.tsx`

Behaviour: renders the restored case file: urgency banner, `DeadlineCard` (absolute → date + days left; relative → quoted phrase + "When did you receive this letter?" date input → estimate with label; null → "Not found in the letter"), amount (same null rule), summary, explanation, checkable next steps (persisted in `doneSteps`), documents checklist merged with catalogue `typicalDocuments`, glossary, consequences, original text side by side with glossary terms highlighted (tap → meaning), disclaimer line, route badge, "Delete this letter".

- [ ] **Step 1: Write failing tests:** `shows disclaimer`; `missing deadline shows "Not found in the letter"`; `relative deadline shows no date until received date entered`, then shows `15 Dec 2026` and "Estimate — confirm with the agency" for received `2026-11-20`; `shows not-a-letter notice` when `agency === 'other'`; `shows real values, not placeholders`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: letter explanation view`.

### Task 11: Ask, reply, receipts, delete everything

**Files:** Create `web/src/ui/{Ask,Reply,Receipts,Settings}.tsx`; Test `web/src/ui/actions.test.tsx`

Behaviour: Ask: question box, answers listed with `RouteBadge`; route from `routeFollowUp` with live `deviceStatus()`. Reply: four intents + optional note → passes through `ReviewGate` (it contains letter text) → Portuguese draft, English back-translation, Copy button. Receipts: every cloud call for the letter, newest first, `sentText` with placeholders highlighted, model name, time. Settings: "Delete everything" with confirm.

- [ ] **Step 1: Write failing tests:** `follow-up answer shows its badge`; `reply waits for Send`; `receipts list shows exact sent text`; `delete everything clears the list` (after confirm).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `feat: follow-ups, replies, receipts`.

**If web work is late on day 7 (spec §6.10):** defer, in order, (1) Chrome-local English/es/de/fr letters (set `chromeLocalLanguages: []` in Remote Config; no code removed), (2) glossary tap-through in `OriginalText`, (3) reply intents other than `question`. Record what was deferred in the README; resume after the iOS plan.

### Task 12: Ship the web app

**Files:** Modify `README.md`; Create `docs/demo-script.md`

- [ ] **Step 1:** `npm run build && firebase deploy --only hosting,firestore:rules,remoteconfig` with production reCAPTCHA Enterprise key → hosted URL loads.
- [ ] **Step 2: Manual checks on the hosted URL:** (a) Chrome with Nano: each sample letter end to end; follow-ups show "On this device". (b) Chrome without Nano (or a guest profile): same flow fully works on cloud with banner "The on-device model isn't available on this computer". (c) DevTools Network: no request body contains any `piiOf()` value for any sample. (d) Firebase console AI monitoring shows only cloud calls.
- [ ] **Step 3:** README: one-paragraph value proposition, the privacy architecture diagram (device → redact → cloud → restore → device), where `firebase/ai` is called (`web/src/ai/`), every Firebase product used and why, Chrome requirements and flags, how to run locally, sample letters, what was built during the contest period, license.
- [ ] **Step 4:** `docs/demo-script.md`: a ≤ 3-minute outline that opens with "your identity never leaves your device", shows the receipt, an on-device follow-up, and the non-Nano fallback.
- [ ] **Step 5:** Commit and push: `docs: README and demo script`.
