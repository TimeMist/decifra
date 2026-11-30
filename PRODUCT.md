# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

The web app (React + Vite, `web/`) and a native SwiftUI iPhone app (iOS 26, `ios/`) share one brain and one visual system. The web follows web conventions; the iPhone app follows iOS conventions.

## Users

Primary: immigrants and expats living in Portugal or Spain who do not read the local language well. They have just received a formal letter from a public agency (Finanças, AIMA, Agencia Tributaria, Seguridad Social, Extranjería, DGT…) and are anxious: they don't know what it says, whether it is urgent, or what happens if they ignore it. They are often on a phone, holding the paper letter or a PDF from an official portal.

Secondary: #BuildHybridAI 2026 judges, who see the same product in a short demo and look for the hybrid on-device/cloud story and Firebase AI Logic use. Expats come first; the judge sees the real product, not a separate pitch.

## Product Purpose

Turn a scary official letter into a calm, plain-English case file: what it is, how urgent it is, the deadline, the amount, what to do next, what to bring, and a formal reply draft in the letter's language. Success: within seconds the person knows whether to worry and what to do, and trusts that their identity did not leave the device.

## Positioning

Privacy by construction, shown rather than claimed. Personal details are redacted on the device before anything reaches the cloud; the user sees and approves exactly what is sent (the review gate); every answer is labelled with where it ran ("On this device" / "Cloud, redacted"); every cloud call leaves a receipt with the exact prompt. Deadlines and amounts must quote the letter word for word, or the app says "Not found in the letter".

## Operating Context

- Input: a photo or scan of a paper letter, a PDF, or pasted text. OCR (Tesseract on web, Vision on iOS) runs on the device.
- Flow: add letter → decoding steps (read text → seal personal details → review gate → explain) → letter view (case file beside the original text) → ask follow-ups, draft a reply, view receipts.
- Data stays in the browser (IndexedDB) or on the phone. Firestore holds only a public letter-type catalogue.
- Jurisdiction packs (Portugal, Spain) choose agencies, OCR language, holidays and redaction rules. More countries are planned.

## Capabilities and Constraints

- Must keep: the route badge on every answer, receipts, the review gate before any cloud call, "Not found in the letter" honesty, deadline estimates labelled as estimates, the "not legal advice" disclaimer.
- Accessibility: WCAG AA contrast, 44pt touch targets, screen-reader labels on sealed placeholders, `prefers-reduced-motion` / Reduce Motion respected.
- UI tests assert on visible text and roles (`web/src/ui/*.test.tsx`, `ios/DecifraUITests/SmokeUITests.swift`): copy changes must update them.
- Fonts in use: Gothic A1 (headings), Atkinson Hyperlegible Next (UI) and Tinos (letter text). Not a binding brand commitment; see DESIGN.md.
- Deadline: contest submission 2026-11-30.

## Brand Commitments

- Name: Decifra ("decipher" in Portuguese). No logo beyond the wordmark yet.
- Sample letters are fictional, with made-up people and no official agency branding. Never imitate real agency logos or letterheads.
- Voice: plain, calm, direct English. No hype, no legalese, no gamification.

## Evidence on Hand

- Sixteen fictional sample letters (thirteen PT, three ES) in `samples/letters/`, each as .txt, digital .pdf, phone photo and scan.
- Hosted app: https://decifra-app.web.app. iPhone builds go to internal TestFlight only (no public link); others build from source, see the README.
- No testimonials, user counts or press exist. Do not invent any.

## Product Principles

1. Calm first: the first thing a frightened reader sees answers "how worried should I be, and by when?"
2. Show the privacy, don't assert it: what was hidden and what was sent are always visible.
3. Never invent a fact from the letter; absence is stated plainly.
4. The letter stays the source of truth; every explanation points back to its words.
5. One product on two platforms: same brain, same system, native manners.

## Accessibility & Inclusion

Readers are non-native speakers under stress: short sentences, plain words, high legibility (Atkinson Hyperlegible chosen for this). WCAG AA, 44pt targets, VoiceOver/screen-reader labels on sealed tokens, reduced motion honoured.
