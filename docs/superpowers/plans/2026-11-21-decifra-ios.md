# Decifra — iPhone App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A SwiftUI iPhone app that does what the web app does. Short Portuguese letters are explained **entirely on the device** by Apple's on-device model. Longer or unsupported cases go to the cloud after the same on-device redaction and review gate. Follow-up questions run as a multi-turn on-device chat.

**Architecture:**
- All logic that must behave exactly like the web app lives in a pure-Swift package, `ios/DecifraCore`, with no Firebase: redaction, sealing, routing, validation, deadlines, brain parsing, and the letter service behind a `ModelClient` protocol. It is tested with `swift test` against the web's golden redaction fixtures and the same sample letters.
- The app target, `ios/Decifra`, adds Firebase and the UI: the Firebase AI Logic system and cloud models, Remote Config, App Check, Auth and Firestore, plus Vision OCR, VisionKit scanning and PDFKit.

**Tech Stack:** Swift 6.4, Xcode 27, iOS 26 deployment, SwiftUI, Observation. Firebase Apple SDK ≥ 12.13 through SPM: `FirebaseAILogic`, `FirebaseAppCheck`, `FirebaseRemoteConfig`, `FirebaseAuth`, `FirebaseFirestore`. Vision, VisionKit, PDFKit. XcodeGen 2.47 generates the project from `ios/project.yml`.

**Spec:** `docs/specs/2026-11-18-letter-decoder-design.md` (§6.8 iOS; plus everything in §3–§6 that the web plan implements). Web reference implementation: `web/src/**`. Spike findings: `docs/spike-notes.md`.

## Global Constraints

- Firebase Apple SDK **≥ 12.13.0 via SPM only** (hybrid needs SPM). On-device inference is text-only, **≤ 4,096 tokens per request**, foreground only, and needs Apple Intelligence enabled.
- **Unredacted text only ever goes to `FirebaseAI.SystemLanguageModel.default` alone.** Cloud calls use a session on `ai.geminiModel(name: brain.cloudModel)` alone, with text that has been through `Redactor.sealKnown`. **Never `HybridModel`**: its silent fallback could send real identifiers to the cloud.
- The route badge comes from `response.rawResponse.modelVersion` (`"apple-foundation-models-system-language-model"` means on device; anything else means cloud). It never comes from the requested route.
- The brain (prompts, schema, redaction rules, routing, cloud model) comes from the **same Remote Config parameters** as the web app, merged over bundled copies of `shared/brain/*.json`. Each parameter falls back on its own, and a remote object is merged over its default.
- Redaction output must be **byte-identical to the web's** for every case in `samples/redaction-golden.json`. Offsets and folding work on UTF-16 units, as in JavaScript.
- App Check on every Firebase call: the debug provider in Debug builds (token from a gitignored `Debug.xcconfig`), App Attest in Release. Anonymous Auth only. Firestore reads only the public catalogue.
- Letters, maps, case files and receipts are stored only in the app sandbox, as JSON files written with `.completeFileProtection`.
- Fixed copy is the same as on the web: "This is an explanation, not legal advice. Check with the agency." · "Not found in the letter" · "Estimate — confirm with the agency" · "On this device" / "Cloud, redacted" · "We couldn't find your name automatically…".
- No real letters, personal data or official logos. Only the fictional samples in `samples/letters/`.
- `GoogleService-Info.plist` and `Debug.xcconfig` are gitignored; an `.example` of each is committed.

## Review Focus

1. **Apple Intelligence off, model still downloading, or a device language the model doesn't support.** Reading goes to the cloud, redacted and gated, with a one-line reason; nothing is attempted on device. → Task 4 test `routeRead cloud when apple model unavailable or language unsupported`.
2. **Foundation Models guardrails or a context overflow reject an on-device read** (legal text can trip safety filters). The app must not fall back silently: the letter goes to the review gate with the reason "The on-device model couldn't read this letter". → Task 5 test `local read failure returns needsReview, never calls cloud`.
3. **Swift and JavaScript regex or Unicode differences.** Accented names, decomposed accents, emoji before a NIF, or `º` read as `o` must redact identically on both platforms. → Task 2 adds these cases to the golden file; Task 3 asserts byte equality.
4. **App sent to background during on-device inference.** The request fails, the letter isn't lost, and "Try again" works. → Task 5 test `failed read leaves nothing saved and is retryable`; manual check in Task 9.
5. **Case file plus chat history grows past 4,096 tokens on device.** The next follow-up goes to the cloud with the sealed case file only, and history isn't sent. → Task 5 test `follow-up switches to cloud when the on-device context is full`.

---

## File Structure

```
ios/
  project.yml                         XcodeGen: app target + local package dependency
  Debug.xcconfig.example              APPCHECK_DEBUG_TOKEN placeholder (real file gitignored)
  Decifra/GoogleService-Info.plist.example
  DecifraCore/                        Swift package, no Firebase
    Package.swift
    Sources/DecifraCore/
      Models.swift                    Redaction, CaseFile, Deadline, QA, Letter, Receipt, RouteDecision, InferenceSource
      Brain.swift                     Brain, RedactionRules, RoutingRules, Brain.parse(values:defaults:)
      Resources/brain/*.json          copied from shared/brain by scripts/sync-brain.sh
      Fold.swift                      UTF-16 fold + findWord (mirror of web fold/findWord)
      Redactor.swift                  redact, sealKnown, addCustom, restore, restoreDeep(CaseFile)
      Validator.swift                 validateCaseFile (mirror of web validate.ts)
      Deadlines.swift                 estimate, daysLeft, ptHolidays
      Router.swift                    routeRead, routeFollowUp, estimateTokens
      ModelClient.swift               protocol ModelClient + ModelReply
      LetterService.swift             readLetter, askFollowUp, extraNamePass, prompt filling, JSON parsing
    Tests/DecifraCoreTests/
      GoldenRedactionTests.swift  SampleLetterTests.swift  ValidatorTests.swift
      DeadlineTests.swift  RouterTests.swift  BrainTests.swift  LetterServiceTests.swift  FakeModelClient.swift
  Decifra/                            app target
    DecifraApp.swift                  Firebase + App Check + Auth bootstrap
    Firebase/FirebaseModelClient.swift  BrainLoader.swift  Catalogue.swift
    Capture/Scanner.swift  OCR.swift  PDFText.swift
    Store/LetterStore.swift
    UI/HomeView.swift  AddLetterView.swift  ReviewGateView.swift  LetterView.swift  AskView.swift
       ReceiptsView.swift  YourDataView.swift  RouteBadge.swift  SealedText.swift  ModelStatusView.swift
    Resources/Samples/*.pdf
  DecifraUITests/SmokeUITests.swift
scripts/sync-brain.sh                 shared/brain → DecifraCore resources
samples/redaction-golden.json         written by the web golden test
docs/spike-notes-ios.md
```

### Swift interfaces (Task 1 creates the types; every later task uses these names)

```swift
public struct Redaction: Codable, Equatable, Sendable { public var redacted: String; public var map: [String: String] }
public enum Route: String, Codable, Sendable { case local, cloudRedacted }
public struct RouteDecision: Equatable, Sendable { public var route: Route; public var reason: String }
public enum InferenceSource: String, Codable, Sendable { case onDevice = "on_device", inCloud = "in_cloud" }
public enum Deadline: Codable, Equatable, Sendable {          // JSON: {"kind":"absolute",...} | {"kind":"relative",...}
  case absolute(date: String, sourceQuote: String)
  case relative(count: Int, unit: String, from: String, sourceQuote: String)
}
public struct Amount: Codable, Equatable, Sendable { public var value: Double; public var currency: String; public var sourceQuote: String }
public struct GlossaryEntry: Codable, Equatable, Sendable { public var term: String; public var meaning: String }
public struct CaseFile: Codable, Equatable, Sendable {        // same JSON keys as web CaseFile
  public var agency, letterType, summary, urgency: String
  public var deadline: Deadline?; public var amount: Amount?
  public var explanation: String; public var nextSteps, documents: [String]; public var glossary: [GlossaryEntry]
  public var consequencesIfIgnored, confidenceNotes: String
}
public struct QA: Codable, Equatable, Sendable { public var question, answer: String; public var source: InferenceSource; public var at: Date }
public struct Receipt: Codable, Equatable, Sendable { public var id: UUID; public var letterId: UUID; public var at: Date; public var kind: String; public var model: String; public var sentText: String }
public struct Letter: Codable, Equatable, Identifiable, Sendable {
  public var id: UUID; public var createdAt: Date; public var title: String; public var pages: [String]; public var originalText: String
  public var redaction: Redaction; public var caseFile: CaseFile; public var caseSource: InferenceSource
  public var receivedOn: String?; public var doneSteps: [Int]; public var qa: [QA]
}
public struct ModelReply: Sendable { public var text: String; public var source: InferenceSource }
public protocol ModelClient: Sendable {
  /// `.local` = system model only; `.cloudRedacted` = Gemini only. `history` is the on-device chat so far (local only).
  func respond(_ prompt: String, route: Route, history: [QA]) async throws -> ModelReply
}
public enum ReadOutcome: Sendable {
  case done(caseFile: CaseFile, redaction: Redaction, source: InferenceSource, receipt: Receipt?)
  case needsReview(reason: String)                  // local failed: send to gate, never auto-cloud
}
```

---

### Task 0: iPhone spike (throwaway, on the physical iPhone)

**Files:** Create `ios/Spike/` (temporary Xcode target in `project.yml`, removed after), `docs/spike-notes-ios.md`

- [ ] **Step 1:** Register the iOS app in Firebase: `firebase apps:create IOS "Decifra iOS" --bundle-id <bundle id> --project decifra-app`. Download the `GoogleService-Info.plist` with `firebase apps:sdkconfig`. Register an App Check debug token through the REST API, as was done for the web.
- [ ] **Step 2:** On the iPhone, print `FirebaseAI.SystemLanguageModel.default.availability` and Foundation Models' `SystemLanguageModel.default.supportedLanguages`. Record whether `pt-PT` is listed and what the device language is.
- [ ] **Step 3:** With a session on the system model only, send the `financas-coima` prompt with **real** text (it's local), using `shared/brain/prompts.json` readLetter. Record the latency, `rawResponse.modelVersion`, and whether the output is valid case-file JSON. Then try the same through `@Generable` structured output, if `FirebaseAILogic` exposes `respond(to:generating:)` for system models. Record which works.
- [ ] **Step 4:** Send the AIMA summons to check for guardrail refusals; record any error type and message.
- [ ] **Step 5:** Run Vision `VNRecognizeTextRequest` with `recognitionLanguages = ["pt-PT"]`, `.accurate`, on `samples/letters/financas-coima-p1.png`. Record the time and whether the NIF and "dias úteis" come out exact.
- [ ] **Step 6:** Write `docs/spike-notes-ios.md` with these answers and the exact code that worked. Decide JSON-in-prompt or `@Generable`, and record it as a Ruling. Commit, then delete the Spike target.

### Task 1: Project scaffold and core types

**Files:** Create `ios/project.yml`, `ios/DecifraCore/Package.swift`, `Sources/DecifraCore/Models.swift`, `ios/Decifra/DecifraApp.swift` (placeholder view), `scripts/sync-brain.sh`, `ios/Debug.xcconfig.example`, `ios/Decifra/GoogleService-Info.plist.example`; Modify `.gitignore`; Test `Tests/DecifraCoreTests/ModelsTests.swift`

**Interfaces:** Produces all the Swift types above.

- [ ] **Step 1:** `brew install xcodegen`. Write `project.yml`:
  - an app target `Decifra` (iOS 26, bundle id from Task 0) with SPM `firebase-ios-sdk` from 12.13.0, products `FirebaseAILogic`, `FirebaseAppCheck`, `FirebaseRemoteConfig`, `FirebaseAuth`, `FirebaseFirestore`;
  - a local package `DecifraCore`;
  - a UI test target `DecifraUITests`;
  - Debug configuration file `Debug.xcconfig`.
  Then `scripts/sync-brain.sh` copies `shared/brain/*.json` into `Sources/DecifraCore/Resources/brain/`, and the package declares `.copy("Resources")`.
- [ ] **Step 2: Write failing tests:**
  - `caseFileDecodesWebJSON`: decode the `caseFile()` JSON from `web/src/ai/ai.test.ts` (copy it as a fixture string) into `CaseFile`; the `deadline` is `.relative(count: 15, …)`.
  - `deadlineRoundTripsKind`: encode `.absolute(date:"2026-12-15", sourceQuote:"x")`; the JSON has `"kind":"absolute"`.
  - `letterRoundTrips`.
- [ ] **Step 3:** `cd ios/DecifraCore && swift test` → FAIL.
- [ ] **Step 4:** Implement `Models.swift` (custom `Codable` for `Deadline` on the `kind` key) → `swift test` PASS.
- [ ] **Step 5:** `cd ios && xcodegen && xcodebuild -scheme Decifra -destination 'platform=iOS Simulator,name=iPhone 18 Pro' build` → BUILD SUCCEEDED.
- [ ] **Step 6:** Commit: `chore(ios): scaffold app, core package and shared types`.

### Task 2: Golden redaction fixtures from the web

**Files:** Create `web/src/redact/golden.test.ts`, `samples/redaction-golden.json`

**Interfaces:** Produces `samples/redaction-golden.json`: `{ cases: [{ name, input, redacted, map }], seal: [{ name, input, known, redacted, map }] }`.

- [ ] **Step 1: Write the test** `golden file matches current redaction`. It builds cases from:
  - every sample letter;
  - every input string used in `web/src/redact/redact.test.ts`;
  - the extra parity cases: decomposed accents (`"José Silva"`), an emoji before a NIF (`"📄 NIF: 245789111"`), and `"N.o de contribuinte: 245789111"`;
  - the `sealKnown` cases.
  It runs `redact` and `sealKnown`. With `UPDATE_GOLDEN=1` it writes the file; otherwise it deep-equals the committed file.
- [ ] **Step 2:** `npx vitest run src/redact/golden.test.ts` → FAIL (file missing).
- [ ] **Step 3:** `UPDATE_GOLDEN=1 npx vitest run src/redact/golden.test.ts` writes the file; review it by eye; rerun without the flag → PASS.
- [ ] **Step 4:** Commit: `test: golden redaction fixtures shared with iOS`.

### Task 3: Swift redaction port

**Files:** Create `Sources/DecifraCore/Fold.swift`, `Redactor.swift`; Test `GoldenRedactionTests.swift`, `SampleLetterTests.swift`

**Interfaces:**
- Consumes `RedactionRules`.
- Produces:
  - `Redactor.redact(_ text: String, rules: RedactionRules) -> Redaction`
  - `Redactor.sealKnown(_ text: String, known: [String: String], rules: RedactionRules) -> Redaction`
  - `Redactor.addCustom(_ r: Redaction, phrase: String) -> Redaction`
  - `Redactor.restore(_ s: String, map: [String: String]) -> String`
  - `Redactor.restore(_ cf: CaseFile, map:) -> CaseFile`
  - `Redactor.seal(_ cf: CaseFile, known:rules:) -> (CaseFile, [String: String])`

- [ ] **Step 1: Write failing tests:**
  - `goldenRedactMatchesWeb`: for each case in `../../samples/redaction-golden.json`, `redact(input).redacted == redacted` and `map == map`.
  - `goldenSealMatchesWeb`: the same for `seal`.
  - `noSamplePIISurvives`: reads `samples/letters/*.txt` and their PII footers, as in the web `fixtures.ts`.
  - `restoreRoundTrips`.
- [ ] **Step 2:** `swift test` → FAIL.
- [ ] **Step 3:** Port `web/src/redact/redact.ts` line by line on `NSString`/UTF-16 offsets with `NSRegularExpression`:
  - JS flags `i`/`u` map to `.caseInsensitive`; ICU already has Unicode classes.
  - Named group `v` is read with `range(withName:)`.
  - Same hit priorities, the same earliest-longest selection, and the same placeholder numbering keyed by kind and exact value.
  - `fold` maps each UTF-16 unit to the first unit of its NFD form, lowercased, keeping length (mirror of web `fold`).
  - Record any regex that ICU parses differently as a Ruling, with the rewritten pattern working on both engines. If a rule string must change, change it in `shared/brain/redaction-rules.json` and regenerate the golden file.
- [ ] **Step 4:** `swift test` → PASS. Commit: `feat(ios): redaction identical to web`.

### Task 4: Core rules: brain, routing, validation, deadlines

**Files:** Create `Brain.swift`, `Router.swift`, `Validator.swift`, `Deadlines.swift`; Modify `shared/brain/routing.json` (add `"appleOnDeviceMaxTokens": 3000`), `web/src/types.ts` (`RoutingRules.appleOnDeviceMaxTokens?: number`, unused on web); Tests `BrainTests`, `RouterTests`, `ValidatorTests`, `DeadlineTests`

**Interfaces:**
- `Brain.parse(values: [String: String], defaults: Brain) -> Brain`
- `Brain.bundled: Brain`
- `Router.routeRead(language: String, tokens: Int, appleModel: AppleModelState, rules: RoutingRules) -> RouteDecision`, where `enum AppleModelState { case ready, notEnabled, notReady, notEligible, languageUnsupported }`
- `Router.routeFollowUp(tokens: Int, appleModel: AppleModelState, rules:) -> RouteDecision`
- `Router.estimateTokens(_:rules:) -> Int`
- `Validator.validate(_ cf: CaseFile, letterText: String) -> CaseFile`
- `Deadlines.estimate(_ deadline: Deadline, receivedOn: String) -> String?` (nil unless relative and counted from arrival, as in the web `DeadlineCard` rule)
- `Deadlines.daysLeft(_:today:) -> Int`

- [ ] **Step 1: Write failing tests,** porting the web tests one for one, with identical values:
  - From `brain.test.ts`: `parse` merges over defaults and ignores wrong types.
  - From `route.test.ts`: plus `routeRead cloud when apple model unavailable or language unsupported`, which checks each `AppleModelState` reason string. Portuguese stays local when `.ready` and under 3,000 tokens.
  - From the validator tests in `ai.test.ts`.
  - From `deadline.test.ts`: `15 business days from 2026-11-20 is 2026-12-15`, and the others.
  - `estimate is nil when counted from another event`.
- [ ] **Step 2:** `swift test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `swift test` → PASS. Run `npm test` in `web/` → still 131 passing. Run `scripts/sync-brain.sh` and `node scripts/build-remote-config.mjs && firebase deploy --only remoteconfig`.
- [ ] **Step 5:** Commit: `feat(ios): routing, validation, deadlines and brain parsing`.

### Task 5: Letter service behind `ModelClient`

**Files:** Create `ModelClient.swift`, `LetterService.swift`; Test `LetterServiceTests.swift`, `FakeModelClient.swift`

**Interfaces:**
- `LetterService(model: ModelClient, brain: Brain)` with:
  - `func read(text: String, redaction: Redaction, decision: RouteDecision) async -> ReadOutcome`
  - `func askFollowUp(_ q: String, letter: Letter, appleModel: AppleModelState) async throws -> (QA, Receipt?)`
  - `func extraNamePass(_ r: Redaction) async -> Redaction`: local only. It asks the system model to list remaining personal names in the redacted text as JSON `["…"]`, then applies `Redactor.addCustom` for each one that occurs in the text. On any error it returns `r` unchanged.
- `FakeModelClient` records every `(prompt, route, history)` and returns scripted replies or errors.

- [ ] **Step 1: Write failing tests:**
  - `cloud read sends only sealed text`, for each sample: the recorded cloud prompt contains no PII value, and the receipt's `sentText` equals the prompt.
  - `local read uses .local with original text and no receipt`.
  - `local read result is stored sealed`: a reply with "OLEKSANDR KOVALENKO" stores placeholders, and `restore` gives the original back.
  - `local read failure returns needsReview, never calls cloud`: the fake throws on `.local`; the outcome is `.needsReview("The on-device model couldn't read this letter")`; no `.cloudRedacted` call was recorded.
  - `failed read leaves nothing saved and is retryable`: the service is stateless, so a second `read` after an error succeeds.
  - `source comes from the reply`: a scripted `.inCloud` reply on a local request gives `.inCloud`.
  - `follow-up local passes history and the restored case file`.
  - `follow-up switches to cloud when the on-device context is full`: estimated tokens of case file, history and question > `appleOnDeviceMaxTokens` → a `.cloudRedacted` call with empty history, a sealed prompt, and the answer restored.
  - `follow-up retries in the cloud once when local throws`.
  - `extraNamePass seals names the model finds and ignores names not in the text`.
  - `extraNamePass returns input unchanged on error`.
- [ ] **Step 2:** `swift test` → FAIL.
- [ ] **Step 3:** Implement:
  - prompt filling with `{{…}}`, using the same prompts as the web;
  - JSON parsing that strips code fences, or `@Generable` per the spike Ruling;
  - `Validator`, then `Redactor.seal` for local reads;
  - `Redactor.sealKnown` over every cloud prompt right before `respond`.
- [ ] **Step 4:** `swift test` → PASS. Commit: `feat(ios): letter service with on-device-first reads and sealed cloud calls`.

### Task 6: Firebase layer

**Files:** Create `Decifra/Firebase/FirebaseModelClient.swift`, `BrainLoader.swift`, `Catalogue.swift`; Modify `DecifraApp.swift`

**Interfaces:**
- `FirebaseModelClient: ModelClient`. `.local` uses a session on `FirebaseAI.SystemLanguageModel.default`, kept per letter for multi-turn and replaying `history` on the first use. `.cloudRedacted` uses a new session on `ai.geminiModel(name:)` for each call. Source = `rawResponse.modelVersion == "apple-foundation-models-system-language-model" ? .onDevice : .inCloud`.
- `AppleModel.state() -> AppleModelState`: maps `FirebaseAI.SystemLanguageModel.default.availability`, plus a check that Foundation Models' `supportedLanguages` contains the letter language. The language comes from `NLLanguageRecognizer`.
- `BrainLoader.load() async -> Brain`: Remote Config `fetchAndActivate` (1-hour interval) → `Brain.parse`.
- `Catalogue.entry(agency:letterType:) async -> CatalogueEntry?`: Firestore `catalogue/{agency}_{letterType}`, only when the id matches `^[a-z_]+$`.
- `DecifraApp.init`:
  - App Check provider factory: `AppCheckDebugProviderFactory` in Debug, with the token from `Debug.xcconfig` set through the `FIRAAppCheckDebugToken` environment variable; `AppAttestProvider` in Release;
  - then `FirebaseApp.configure()`;
  - then `Auth.auth().signInAnonymously()`.

- [ ] **Step 1:** Implement (thin wrappers; the logic is already tested in the core).
- [ ] **Step 2: Manual check on the iPhone,** with a debug screen behind a long-press on the title in Debug builds:
  - (a) a local read of `financas-coima` shows `onDevice`;
  - (b) a cloud read shows `inCloud`, and the Firebase console's AI monitoring shows the call;
  - (c) the catalogue entry loads with App Check enforced.
  Record the results in `docs/spike-notes-ios.md`.
- [ ] **Step 3:** Commit: `feat(ios): Firebase AI Logic, Remote Config, App Check, Auth, catalogue`.

### Task 7: Capturing letters

**Files:** Create `Capture/Scanner.swift` (`VNDocumentCameraViewController` wrapper, multi-page), `Capture/OCR.swift`, `Capture/PDFText.swift`; Test `DecifraUITests` (none here; logic is thin)

**Interfaces:**
- `OCR.text(from image: CGImage) async throws -> String`: Vision, `.accurate`, `recognitionLanguages: ["pt-PT"]`, lines joined with `\n` in reading order.
- `PDFText.pages(from url: URL) -> [String]`.
- `Scanner` returns `[CGImage]`.
- Pages are joined with the web's page-break string `"\n\n--- page break ---\n\n"`.

- [ ] **Step 1:** Implement the three entry points: scan, photo library (`PhotosPicker`, multiple) and Files (`.fileImporter` for PDF). Also add "Try a sample", which loads the bundled sample PDFs.
- [ ] **Step 2: Manual check:** scan a printed sample letter on the iPhone, and confirm the NIF and dates come out exact and that time per page is under 3 s. Record the results.
- [ ] **Step 3:** Commit: `feat(ios): scan, photo and PDF capture with on-device OCR`.

### Task 8: Screens

**Files:** Create the `UI/*.swift` files listed above and `Store/LetterStore.swift`; Test `DecifraUITests/SmokeUITests.swift`

**Interfaces:**
- `LetterStore` (`@Observable`) with `letters: [Letter]`, `save(_:)`, `delete(_:)`, `deleteEverything()`, and receipts by letter. Files go under `Application Support/Letters/{id}.json` with `.completeFileProtection`.

Behaviour mirrors the web screens:
- **Home:** the letter list sorted by urgency, the model status line, add, and samples.
- **Add:** capture, then editable text, then the routing decision.
  - On `.local`: `extraNamePass` is not needed. Read on device with steps "Reading on this device" and "Explaining on this device".
  - On `.cloudRedacted` or `.needsReview`: run `extraNamePass` first, then the **review gate**: sealed text, tap a word to hide it, a "hide a phrase" field, the no-name warning, and "Send redacted letter".
- **Letter view:** urgency, summary, route badge, the deadline card (with the arrival-date input only when the count starts on arrival), amount, explanation, checkable steps, documents merged with the catalogue, consequences, original text with tappable glossary terms, disclaimer, and delete.
- **Ask:** a chat on the on-device session, with a route badge per answer and the cloud fallback.
- **Receipts:** the sent text of each cloud call, with seals.
- **Your data:** the same copy as the web, and delete everything with a confirmation.
- Accessibility: Dynamic Type, VoiceOver labels on seals ("hidden: your name"), and 44 pt tap targets.

- [ ] **Step 1: Write a failing UI test** `sampleLetterReachesReviewGate`:
  - launch with the argument `-uiTestCloudOnly`, which makes `AppleModel.state()` return `.notEnabled` and swaps in a `FakeModelClient` returning a fixed case file;
  - tap "Try a sample", then "Fine for a late tax return (Finanças)", then "Continue";
  - assert the "Check what leaves your device" heading and the "Send redacted letter" button;
  - tap Send; assert "Cloud, redacted" and "Not found in the letter" or the deadline quote.
- [ ] **Step 2:** `xcodebuild test -scheme Decifra -destination 'platform=iOS Simulator,name=iPhone 18 Pro'` → FAIL.
- [ ] **Step 3:** Implement the screens.
- [ ] **Step 4:** Run the same command → PASS. Take screenshots of every screen in the simulator at the default size and the largest Dynamic Type, and check them by eye.
- [ ] **Step 5:** Commit: `feat(ios): screens`.

### Task 9: Ship the iPhone app

**Files:** Modify `README.md`, `docs/demo-script.md`

- [ ] **Step 1: Manual checks on the iPhone:**
  - (a) every sample end to end; at least `aima-renovacao` and `financas-coima` read **on device** with no receipt;
  - (b) a long letter (`aima-convocatoria`, 2 pages) or Apple Intelligence turned off: the gate, then the cloud, with a receipt;
  - (c) backgrounding during an on-device read shows the retry message and nothing is lost;
  - (d) the Ask chat holds context over 3 turns on device.
- [ ] **Step 2:** If the user has an Apple Developer account: archive, upload to TestFlight, and enable a public link. External beta review can take up to 48 hours, so this step must start **by Nov 27**. Otherwise judges are pointed to the video and the source.
- [ ] **Step 3:** README: an iOS section covering setup (XcodeGen, `GoogleService-Info.plist`, debug token), what runs on device on iPhone versus Chrome, and the TestFlight link if any. Update the demo script so it shows an on-device read on the iPhone.
- [ ] **Step 4:** Commit and push.
