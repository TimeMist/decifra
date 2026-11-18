# Day-1 spike notes (plan Task 0)

Run on 2026-11-18 with `web/spike.html`, Firebase JS SDK 13.4.0, project `decifra-app`.

## 1. Can Chrome's on-device model take Portuguese?
- Declaring Portuguese is rejected outright: `LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: ['pt'] }] })` → `"unavailable"` on the dev Mac's Chrome, while the same call with `['en']` → `"downloadable"`.
- So with `languages: ['pt']` the SDK throws `AI/api-not-enabled` in `ONLY_ON_DEVICE`.
- Open: quality when Portuguese text is sent with `languages: ['en']` declared. Needs the model downloaded (pending user approval of the multi-GB download).
- Decision unchanged: Portuguese letters on Chrome go cloud, redacted. `routing.chromeLocalLanguages` stays `["en","es","de","fr","ja"]`.

## 2. Which backend answered?
- `result.response.inferenceSource` is `"in_cloud"` for an `ONLY_IN_CLOUD` call (verified). Docs and SDK types give `"on_device"` for on-device.

## 3. Structured output
- Cloud (verified, valid JSON returned in ~2 s):
  ```ts
  inCloudParams: { model, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema } }
  ```
  `responseJsonSchema` takes plain JSON Schema, so `shared/brain/case-file.schema.json` can be passed as is.
- On-device (from SDK source, `ChromeAdapterImpl`): the SDK passes `onDeviceParams.promptOptions` straight to `session.prompt()`, so structured output is
  ```ts
  onDeviceParams: { createOptions: { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] },
                    promptOptions: { responseConstraint: schema } }
  ```
  Not yet run on a real model (download pending).

## 4. SDK behaviour worth knowing
- `ONLY_ON_DEVICE` with availability `downloadable`/`downloading` waits for the download promise; with `unavailable` it throws `AI/api-not-enabled`. The app only routes locally when `LanguageModel.availability()` is `"available"`.
- The app's built-in preview browser exposes `LanguageModel` but reports `unavailable`: a good stand-in for judges without Nano.
- The cloud model echoed `deadlinePhrase: "15 dias úteis"`, a substring of the letter, so the quote check in `validateCaseFile` is workable.

## 5. OCR (Task 4)
- Tesseract.js 7 with `por`, in the app's preview browser on the dev Mac: `financas-coima-p1.png` (1413×2000) read in **2.5 s** after the language data was cached; "dias úteis" and the NIF digits came out exact.
- OCR output separates lines with blank lines; redaction now skips blank lines inside the addressee block.
