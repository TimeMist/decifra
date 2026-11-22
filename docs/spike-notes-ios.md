# iPhone spike notes (iOS plan Task 0)

Run on 2026-11-21 on the physical iPhone (iOS 26, Apple Intelligence on), Firebase iOS SDK 12.13, `FirebaseAILogic`.

## Availability and language

- `FirebaseAI.SystemLanguageModel.default.availability` → `available`.
- `SystemLanguageModel.default.supportedLanguages` includes `pt` and `pt-PT` (also da, de, en, es, fr, it, ja, ko, nb, nl, sv, tr, vi, zh…).
- Device language: `en-PT`.
- Unlike Chrome's Nano, Portuguese is a declared language, so Portuguese letters can be read on device without a workaround.

## Reading a letter on device

Session: `ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default)`; `rawResponse.modelVersion` = `apple-foundation-models-system-language-model` in every run.

| Run | financas-coima | aima-convocatoria |
|---|---|---|
| `respond(to:)` with the readLetter prompt (JSON asked for in the prompt) | 7.3 s, **Markdown, not JSON** | 12.4 s, **Markdown, not JSON** |
| `respond(to:generating: GenCaseFile.self)` (`@Generable`) | 6.9 s, valid struct | 12.3 s, valid struct |

- No guardrail refusal on the AIMA summons (or the fine).
- JSON-in-prompt is unusable: the model ignores "return only JSON" and writes a Markdown case file (two runs, both samples).
- `@Generable` always decodes, but field quality is uneven:
  - coima: `letterType` came back `"coima, falta_entrega"`, `deadlineCount` nil, and `deadlineFrom` was the Portuguese quote rather than English.
  - AIMA: `deadlineDate` 2026-12-09 is right, but `deadlineQuote` was `"no prazo de 10 dias"`, which does not contain that date, and `amountQuote` was the string `"null"`.

  The existing validation rules (the date must match its quote, `letterType` must match `^[a-z_]{1,40}$`, every quote must appear in the letter) reject exactly these cases.

Working code:

```swift
@Generable struct GenCaseFile {
  @Guide(.anyOf(["financas", "aima", "other"])) var agency: String
  @Guide(description: "notificacao_liquidacao, coima, …") var letterType: String
  var summary: String
  @Guide(.anyOf(["act_now", "soon", "info_only"])) var urgency: String
  @Guide(.anyOf(["absolute", "relative", "none"])) var deadlineKind: String
  @Guide(description: "YYYY-MM-DD when deadlineKind is absolute, else empty") var deadlineDate: String
  var deadlineCount: Int?
  @Guide(.anyOf(["business_days", "calendar_days", "none"])) var deadlineUnit: String
  var deadlineFrom: String
  @Guide(description: "Exact Portuguese words from the letter that state the deadline") var deadlineQuote: String
  var amountValue: Double?
  var amountQuote: String
  var explanation: String
  var nextSteps: [String]
  var documents: [String]
  var glossary: [GenGlossary]
  var consequencesIfIgnored: String
  var confidenceNotes: String
}
let response = try await session.respond(to: prompt, generating: GenCaseFile.self)
```

Flat fields are used because a `@Generable` enum with associated values, which would model the `anyOf` deadline, is not needed: the app maps the flat struct to `CaseFile.deadline`.

## OCR

`VNRecognizeTextRequest`, `.accurate`, `["pt-PT"]` on `financas-coima-p1.png`: 356 ms; both "dias úteis" and the NIF `123456780` came out exact.

## Ruling

On-device structured output uses `@Generable` (a flat `GenCaseFile` in the app target, mapped to `DecifraCore.CaseFile`), never JSON-in-prompt. The mapped case file goes through the same `validate` as cloud output. A validation failure on the local route becomes `needsReview`, and the user can send the redacted letter to the cloud from there. The prompt stays in the shared brain; only the output shape is Swift.
- **Cost if wrong:** the local route on iPhone produces more `needsReview` outcomes than expected, and the demo leans on the cloud route for the case file, with follow-ups still answered on device.

## Firebase layer on the iPhone (iOS plan Task 6)

Debug check screen (long-press the title, or launch with `-fbcheck`), run on 2026-11-21:

- Remote Config brain loaded (`cloud_model` gemini-3.5-flash-lite, `appleOnDeviceMaxTokens` 3000). `NLLanguageRecognizer` → `pt`; `AppleModel.state` → `ready`.
- (a) Local read of `financas-coima`: source `onDevice` (from `modelVersion`), 8.1 s, deadline `relative 15 business_days` with an exact quote, amount €150; no receipt.
- (b) Cloud read: source `inCloud`, 4.3 s, same deadline and amount, receipt holds the sealed prompt. Gemini sometimes answers 500 "high demand", so the client retries a cloud call once after 2 s.
- (c) Catalogue `financas_coima` loads with App Check enforced (debug provider, token from `Debug.xcconfig`).
- The simulator can't run on-device reads (`SensitiveContentAnalysisML error 15`: the guardrail asset is missing), so on-device checks need the phone.

`@Generable` tuning that made (a) work: optional `deadlineCount`/`amountValue` were left nil by the model. They are now required numbers (0 = none, mapped to nil), and each quote field comes before the number read from it (property order is generation order).

## Capture on the iPhone (iOS plan Task 7)

Run on 2026-11-22 with the `-fbcheck` screen:

- Vision OCR (`RecognizeTextRequest`, `.accurate`, pt-PT) on `financas-coima-p1.png`: **271 ms**; NIF `123456780`, "dias úteis" and "150,00" exact.
- PDF text layer (`aima-convocatoria.pdf`, 2 pages): 6 ms.
- OCR of a PDF page rendered at 3× (the fallback for scanned PDFs): **118 ms**; process number `AIMA-2026/0458812` and "9 de dezembro de 2026" exact.
- Same run: local read 8.3 s (`onDevice`, deadline found), cloud read 3.4 s (`inCloud`).
- Not yet done: scanning a printed letter with the camera (needs paper; the scanner is VisionKit's, and OCR is the same code path as above).
