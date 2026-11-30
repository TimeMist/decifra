<img src="web/public/favicon.svg" alt="" width="96" height="96">

# Decifra

**Understand the official letter you got in Portugal or Spain, without handing over your identity.**

Immigrants in Portugal get formal letters from Finanças (the tax authority), AIMA (the immigration agency), Segurança Social, the road-traffic authority (ANSR, PSP, GNR), the courts, IMT, the town council (Câmara Municipal), the health service (SNS) and the civil registry (IRN), in bureaucratic European Portuguese; in Spain they come from the Agencia Tributaria, the Seguridad Social, Extranjería and the DGT. Each country is a jurisdiction pack in [`shared/brain/jurisdictions/`](shared/brain/jurisdictions): its agencies, prompt wording, identity-number redaction rules, holidays and OCR language. Missing a deadline can mean fines or a closed residence application. Decifra explains each letter in plain English: what it is, how urgent it is, the deadline, the amount, what to do next, which documents to bring. It can also draft a reply in the letter's language, in the formal register.

Built for [#BuildHybridAI 2026](https://firebasehybridaihackathon.devpost.com/) with Firebase AI Logic hybrid inference.

[Watch the demo video](https://youtu.be/OFtyrYpSvgk) (2:34) or [try it live](https://decifra-app.web.app).

## Why hybrid is the point

The on-device model is the privacy layer, and the cloud model is used once, for the hard part.

```
photo or PDF ──► text (on device: pdf.js / Tesseract)
              ──► redaction (on device): NIF, NISS, IBAN, names, address… → [NIF_1], [NAME_1]
              ──► you check exactly what will be sent, and tap any word to hide it
              ──► cloud Gemini reads the redacted letter once → structured English case file
              ──► real values restored on device; case file stored only in this browser
              ──► follow-up questions answered by Gemini Nano on device (English case file)
```

- **Nothing unredacted ever reaches the cloud.** Unredacted text is only sent with `InferenceMode.ONLY_ON_DEVICE`. Cloud calls use `ONLY_IN_CLOUD` and get redacted text only. The app never uses the `PREFER_*` modes, because their silent fallback could send real identifiers to the cloud.
- **Every answer says where it ran**, read from `response.inferenceSource`: "On your device" (on the iPhone, "On your iPhone") or "Online, details hidden".
- **A receipt for every cloud call** shows the exact prompt that left the device.
- **Deadlines and amounts are never invented.** Each must quote the letter word for word, or the app shows "Not found in the letter". A relative deadline ("15 dias úteis a contar da notificação") becomes a date only after you say when the letter arrived, and it's labelled as an estimate (weekends and Portuguese holidays skipped).

## Where Firebase AI Logic is used

| What | Where |
|---|---|
| Hybrid models (`getGenerativeModel` with `ONLY_ON_DEVICE` / `ONLY_IN_CLOUD`, `inferenceSource`) | [`web/src/ai/models.ts`](web/src/ai/models.ts) |
| Reading a letter → structured case file (`responseJsonSchema` in the cloud, `responseConstraint` on device) | [`web/src/ai/readLetter.ts`](web/src/ai/readLetter.ts) |
| Follow-up questions, on device with cloud fallback | [`web/src/ai/followUp.ts`](web/src/ai/followUp.ts) |
| Reply drafting in European Portuguese (cloud, redacted) | [`web/src/ai/reply.ts`](web/src/ai/reply.ts) |
| On-device model download from a user gesture (`initializeDeviceModel`) | [`web/src/ui/ModelStatus.tsx`](web/src/ui/ModelStatus.tsx) |
| iPhone: Apple's on-device model (`generativeModelSession` with `SystemLanguageModel`) and Gemini (`geminiModel`), with `@Generable` case files on both | [`ios/Decifra/Firebase/FirebaseModelClient.swift`](ios/Decifra/Firebase/FirebaseModelClient.swift) |
| iPhone: routing, redaction, validation and deadlines (a Swift port that matches the web byte for byte on [`samples/redaction-golden.json`](samples/redaction-golden.json) and [`redaction-golden.es.json`](samples/redaction-golden.es.json)) | [`ios/DecifraCore/`](ios/DecifraCore) |

Other Firebase products:

- **App Check** protects the AI Logic calls: reCAPTCHA Enterprise on the web, App Attest on the iPhone.
- **Remote Config** serves one shared "brain" for every client: the prompts, the case-file JSON Schema, the redaction rules, the routing thresholds and the cloud model name ([`shared/brain/`](shared/brain), compiled by [`scripts/build-remote-config.mjs`](scripts/build-remote-config.mjs)). Tuning needs no release.
- **Anonymous Authentication** gives each visitor an identity for App Check and quota, with no profile.
- **Firestore** holds a public, read-only catalogue of letter types, with typical documents and official links. **No user data is ever written to Firestore** ([`firestore.rules`](firestore.rules)).
- **Hosting** serves the web app.

## Try it

- **Hosted app: https://decifra-app.web.app**
- No letter at hand? The home page has sixteen **fictional sample letters** (thirteen Portuguese, three Spanish) ([`samples/letters/`](samples/letters)), each as a **phone photo** (the default), an **image-only scanned PDF** and a digital PDF. A sample goes through the same on-device OCR, redaction and review gate as a letter you photograph. They use made-up people and an invented crest, no official branding. `node web/scripts/render-sample-images.mjs` rebuilds the photos and scans from the `.txt` sources.
- **On-device AI** needs Chrome 148+ on desktop with Gemini Nano (16 GB RAM, more than 4 GB of VRAM, 22 GB free disk). On other browsers or computers, everything still works through the redacted cloud path.
- **iPhone app:** see [iPhone](#iphone) below.

## iPhone

A native SwiftUI app (iOS 26) with the same brain, the same redaction rules and the same review gate as the web app.

**What runs where.** Chrome's built-in model doesn't officially support Portuguese yet, so on the web Portuguese letters are read in the cloud (redacted) and follow-up questions run on device. Spanish letters can be read on device when Gemini Nano is ready. Apple's on-device model does read Portuguese, so on an iPhone with Apple Intelligence:

| | Chrome with Gemini Nano | iPhone with Apple Intelligence |
|---|---|---|
| Text from a photo or PDF | pdf.js, Tesseract | VisionKit document scanner, Vision OCR, PDFKit |
| Reading a Portuguese letter | Cloud, redacted, after the review gate | **On device**, no gate, no receipt (cloud only for letters over about 3,000 tokens) |
| Follow-up questions | On device; otherwise cloud, redacted | On device, with chat history; otherwise cloud, redacted, after the review gate |
| Reply in Portuguese | Cloud, redacted | Cloud, redacted |

Without Apple Intelligence (turned off, still downloading, an unsupported device or language) the iPhone uses the same redacted, gated cloud path as the web, and says why in one line. If the on-device model fails, the letter goes to the review gate; it never falls back to the cloud silently.

**Run it.**

```bash
brew install xcodegen
cp ios/Decifra/GoogleService-Info.plist.example ios/Decifra/GoogleService-Info.plist   # your Firebase iOS app config
cp ios/Debug.xcconfig.example ios/Debug.xcconfig   # an App Check debug token registered in the Firebase console
cd ios && xcodegen generate && open Decifra.xcodeproj
```

Debug builds use the App Check debug provider with the token from `Debug.xcconfig`. Release builds use App Attest and contain no debug token. Apple's on-device model needs a real iPhone with Apple Intelligence; the simulator always takes the cloud path.

```bash
cd ios/DecifraCore && swift test   # 93 tests: redaction (golden file shared with the web), OCR privacy (every sample photo and scan read by Vision must have its personal details sealed), routing, validation, deadlines, letter service
```

## Run locally

```bash
cd web
npm install
cp .env.example .env.local   # fill in your Firebase web config and reCAPTCHA Enterprise key
npm run dev
```

In development, App Check uses a debug token. Set `VITE_APPCHECK_DEBUG_TOKEN` to a token registered in the Firebase console, or leave it unset and copy the one printed in the browser console.

```bash
npm test            # 219 tests: redaction, OCR privacy (every sample photo and scan read by Tesseract must have its personal details sealed), routing, AI layer (mocked), deadlines, storage, UI flows
node ../scripts/build-remote-config.mjs && firebase deploy --only remoteconfig
```

## Built during the contest

Everything in this repository was written between 18 and 30 November 2026, starting from an empty folder. Third-party libraries: Firebase JS SDK, React, Vite, pdf.js, Tesseract.js, idb-keyval, pdf-lib (sample rendering) and Vitest on the web; the Firebase Apple SDK and XcodeGen on the iPhone.

## Not legal advice

Decifra explains letters. It is not legal advice; always confirm with the agency.

## License

[Apache-2.0](LICENSE)
