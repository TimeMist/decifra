# Decifra — design

Name: **Decifra** ("decipher" in Portuguese). No app with that name found on Nov 18; trademark and domain not checked.
Entry for #BuildHybridAI 2026 (Devpost, Firebase AI Logic hybrid inference). Submission deadline: **Nov 30, 2026, 2:00 PM PT**. Judging criteria, equally weighted: technical use of hybrid inference, complete product design, credible impact, non-obvious idea.

## 1. Intent

Immigrants in Portugal receive formal letters from **Finanças** (tax authority) and **AIMA** (immigration and residence agency) in bureaucratic European Portuguese. Many can't read them; many Portuguese speakers (e.g. Brazilians) still struggle with the formal register. Missing a deadline can mean fines, a lapsed residence application, or a cancelled appointment.

Decifra explains a letter in plain English: what it is, how urgent, the deadline, what to do next, which documents to bring, and drafts a reply in Portuguese. It does this **without the person's identity leaving their device**.

Later expansion (not in this build): the same flow for other countries (Finanzamt in Germany, CAF in France). The design keeps the country/agency as data, not code.

## 2. Why hybrid is the point (the pitch)

Hybrid isn't a fallback here; it's the privacy architecture:

1. **Device strips identity** from the letter (NIF, NISS, IBAN, permit/process numbers, names, addresses).
2. **Cloud reads the hard part once**: the redacted Portuguese letter → a structured English **case file**.
3. **Device restores identity and owns the conversation**: real values are put back locally, the case file is stored only on the device, and every follow-up question is answered on-device (the case file is English, which on-device models handle).
4. A **"what left your device" receipt** shows the exact redacted text that was sent, for every cloud call.

On iPhone, Apple's on-device model reads Portuguese, so short letters can be explained with **no cloud call at all**.

**Competition:** BriefAI (iOS, "Scan Official Letters") and Letterbeaver already explain official letters with deadlines and reply drafts. Neither, from its listing, redacts on-device or shows what was sent, and neither targets Portuguese agencies. The Devpost text and video lead with "your identity never leaves your device", not with "explains letters".

## 3. Goals, non-goals, anti-goals

**Goals (must be in the demo)**
- Add a letter: photo (camera or upload) or PDF.
- Explanation: letter type, sender, one-line summary, urgency, deadline, amount (if any), plain-English explanation, "what to do next" steps, document checklist, glossary of the formal terms used.
- Follow-up questions about the letter, answered on-device when possible.
- Draft a reply in European Portuguese (cloud, redacted, identity restored locally).
- Privacy receipt per cloud call.
- Route indicator on every answer: "on this device" or "cloud, redacted", plus the reason. There is no unredacted cloud route. *(Builder-check call: removed the plain "cloud" badge; nothing raw ever leaves the device.)*
- Multi-page letters: several photos or a multi-page PDF per letter, concatenated in page order. *(Builder-check call.)*
- Works on Web (Chrome desktop) and iOS.

**Non-goals (this build)**
- Paying, booking AIMA appointments, submitting anything to a government portal.
- Tracking a whole residence process across many letters over time (a list of saved letters is fine; linking them into a case timeline is not).
- Countries other than Portugal; agencies other than Finanças and AIMA (other Portuguese letters may still work, unlabelled).
- Output languages other than English (other languages are a stretch goal, cloud-only).
- Accounts, sync between devices, Android.

**Anti-goals (failure even if it works)**
- Any personal identifier reaching the cloud without the user seeing it in the receipt.
- Sounding like legal advice. Every explanation carries a short "this is an explanation, not legal advice; check with the agency" line, and the app never tells the user to ignore a letter.
- Inventing deadlines or amounts. Anything the model can't find in the text is shown as "not found in the letter", never guessed.
- Using real letters, real personal data, or official logos/branding anywhere in the repo, demo or video (contest rules ban third-party trademarks and PII).

## 4. Constraints (verified Nov 14–17, 2026)

| | Chrome (Gemini Nano, Prompt API) | iOS (Apple Foundation Models) |
|---|---|---|
| Firebase SDK | JS SDK ≥ 12.5.0, `firebase/ai` hybrid | Swift ≥ 12.13.0, **SPM only**, `HybridModel` |
| Input on-device | text, text + JPEG/PNG | text only |
| Languages on-device | en, ja, es, de, fr — **no Portuguese** | includes pt-PT; requires device system language to be supported (check `supportedLanguages` at runtime) |
| Structured output | yes | yes |
| Multi-turn chat on-device | no (single-turn) | yes (`GenerativeModelSession`) |
| Request limit | ~9,216 tokens | 4,096 tokens |
| Hardware | Chrome 148+ for web pages, 16 GB RAM, >4 GB VRAM, 22 GB free disk; model download after a user gesture (`initializeDeviceModel()`) | Apple Intelligence–capable iPhone, Apple Intelligence enabled; app in foreground |
| Monitoring | no on-device data in Firebase console | same |

Other constraints:
- Firebase AI Logic requires **App Check** (debug tokens accepted for submission).
- Hybrid mode doesn't support server prompt templates or count tokens; prompts live client-side (served via Remote Config).
- Repo must be public, open source (Apache-2.0), with Firebase AI Logic imported and called at runtime.
- Demo video ≤ 3 minutes, English, on YouTube; hosted web URL strongly encouraged.
- Judges may run Chrome on hardware without Nano: the cloud-only path must look complete, not broken.
- Solo builder; 12 working days left.

**Open risk to test first (day 1 spike):** whether Chrome's Nano rejects Portuguese input outright or accepts it with poor quality when the language isn't declared. The design below assumes it can't read Portuguese; if the spike shows usable quality, short letters on Chrome could also go fully local, but the design doesn't depend on it.

## 5. Approaches considered

- **A. Web app + native iOS app, one Firebase project (chosen).** React web app on Firebase Hosting as the main demo; SwiftUI iOS app with a narrower scope. Strongest Grand Prize case (multi-platform is explicitly favoured). Trade-off: two codebases solo; if iOS slips, web still stands for Best Web/Chrome.
- **B. Web only, deeper.** Lower risk, adds multi-letter tracking and better redaction. Rejected: gives up multi-platform consideration, which the user is targeting.
- **C. iOS first, web as companion.** Best on-device story (Apple reads Portuguese), but least familiar stack, judges can't easily try it, demo depends on one phone. Rejected.
- Next.js rejected for the web app: nothing private may run on a server, so there's no server work; a static Vite + React SPA is simpler on Firebase Hosting.

## 6. The design

### 6.1 Pipeline (both platforms)

```
letter (photo/PDF)
  → text extraction (on device)
  → redaction (on device)            → placeholder map stays on device
  → route decision (on device, rules from Remote Config)
      ├─ LOCAL:  on-device model reads letter → case file           (iOS, short pt letters)
      └─ CLOUD:  redacted text → cloud model → case file (English)  (Chrome always; iOS when long/unsupported)
  → restore identifiers into case file (on device)
  → store case file locally
  → follow-up Q&A over case file (on device, English)
  → reply draft (cloud, redacted case file + user's intent → Portuguese draft → restored locally)
```

### 6.2 Text extraction
- **Web:** PDFs via pdf.js text layer; photos via Tesseract.js with the `por` language pack, run in a Web Worker, fully in-browser.
- **iOS:** Vision `VNRecognizeTextRequest` with `pt-PT`; PDFs via PDFKit text.
- User can see and correct the extracted text before processing (OCR errors on NIFs or dates matter).

### 6.3 Redaction (deterministic everywhere; model pass on iOS only)
*(Builder-check call.)* Chrome's model can't read Portuguese and may be missing, so web redaction is rules only. On iOS, after the rules run, the on-device model is asked to list any remaining personal names or identifiers in the redacted text; hits are added to the placeholder map. If the Chrome spike shows usable Portuguese, the same pass may be added on web, but nothing depends on it.

**Review gate (always on, not a setting):** before any cloud call that contains letter text (the first read and reply drafts), the user sees the redacted text with placeholders highlighted and must tap "Send". They can tap any word to redact it too. Follow-ups that send only the already-redacted case file don't need the gate but still get a receipt. This gate is what makes rules-level redaction acceptable. *(Builder-check call.)*

- **Pattern rules** (shared JSON spec served via Remote Config, implemented on both platforms): NIF (9 digits with check digit), NISS (11 digits), IBAN (PT50…), Portuguese postcodes (`\d{4}-\d{3}`), phone numbers, emails, AIMA/SEF process and permit numbers, document reference numbers, dates of birth.
- **Layout rules:** the addressee block (name + address lines near the top) is redacted as a unit.
- **Names elsewhere in the body:** names found in the addressee block are also replaced wherever they recur.
- Each match becomes a typed placeholder (`[NIF_1]`, `[NAME_1]`, `[ADDRESS_1]`); the map lives only in memory/local storage on the device.
- Amounts, deadlines and agency names are **not** redacted; the cloud needs them.

### 6.4 Case file (structured output, one JSON schema for both platforms, served via Remote Config)
Fields: `agency`, `letterType` (from catalogue, or `other`), `summary`, `urgency` (`act_now` / `soon` / `info_only`), `deadline` (date + quoted source phrase, or null), `amount` (value + quoted source phrase, or null), `explanation`, `nextSteps[]`, `documents[]`, `glossary[]` (term, meaning), `consequencesIfIgnored`, `confidence` notes. Deadlines and amounts must quote the phrase they came from; the UI shows the quote so the user can check it.

**Relative deadlines** ("15 dias úteis a contar da notificação"): the case file stores the rule (`kind: relative`, count, business/calendar days, starting event) rather than a date. The UI shows the quoted phrase and asks "When did you receive this letter?"; only after the user answers does it show an **estimated** date (business days skip weekends and Portuguese national holidays), labelled "estimate — confirm with the agency". No answer, no countdown. *(Builder-check call.)*

### 6.5 Routing (rules in Remote Config, decided on device)
- Chrome: Portuguese letter → CLOUD (redacted). English/es/de/fr letters → LOCAL (supports expansion story).
- iOS: Portuguese letter within token budget and model available → LOCAL; otherwise CLOUD (redacted).
- Model not downloaded / unsupported device → CLOUD (redacted), with a banner explaining why.
- Follow-ups: LOCAL when available; otherwise CLOUD with the **redacted** case file only.
- Every answer shows its route and the reason in one line.

### 6.6 Firebase usage
- **AI Logic hybrid inference** on both platforms; cloud model default (`gemini-3.5-flash-lite`), overridable via Remote Config.
- **App Check** (reCAPTCHA Enterprise on web, App Attest / debug provider on iOS).
- **Remote Config:** prompts, case-file schema, redaction rules, routing thresholds, cloud model name — one shared "brain" for both apps, tunable without a release.
- **Anonymous Auth:** for App Check pairing and abuse limits only; no profile.
- **Firestore:** public, read-only catalogue of letter types per agency (e.g. Finanças "notificação de liquidação", AIMA "convocatória") with typical documents and official links. **No user data in Firestore.**
- **Hosting:** the web app.

### 6.7 Web app screens
1. **Home:** saved letters (local), big "Add a letter" button, on-device model status (ready / downloading / unavailable + why).
2. **Add:** camera/upload/PDF → extracted text (editable).
3. **Processing:** steps shown live (reading → removing your details → explaining) with route badge.
4. **Letter view:** urgency banner + deadline countdown, summary, next steps (checkable), documents checklist, glossary (tap a highlighted Portuguese term in the original), consequences, original text side by side.
5. **Ask:** follow-up questions, route badge per answer.
6. **Reply:** pick intent (ask for more time, send documents, dispute, ask a question) → Portuguese draft + English back-translation, copy button.
7. **Receipt:** for each cloud call, exactly what was sent, with placeholders highlighted.

Storage: IndexedDB; a "delete this letter" and "delete everything" action.

### 6.8 iOS app (narrower)
Photo or PDF → explanation (LOCAL for short Portuguese letters) → follow-ups via on-device chat session → receipt for any cloud call. Reply drafting and the glossary tap-through are stretch goals on iOS.

### 6.9 Demo assets
Five or six realistic **sample letters written by us**: unbranded, fictional names, invalid-checksum NIFs, plausible wording for typical Finanças and AIMA letters (tax assessment with payment deadline, missing-document request, AIMA appointment summons, residence renewal notice, a fine). Kept in the repo as text and as rendered images/PDFs, clearly marked as samples.

### 6.10 Schedule (12 days)
- Day 1: Firebase project, App Check, Remote Config; Chrome Portuguese spike; confirm the web and iOS SDKs report which backend served each request (the route badge depends on it; if not, the app records the route it requested and the mode it forced); sample letters.
- Days 2–7: web pipeline and screens end to end; redaction tests.
- Day 8: web polish, hosting, fallback path on non-Nano hardware.
- Days 9–11: iOS app.
- Day 12: README, demo video, Devpost text, buffer.

**If time runs short (user decision):** protect the iOS days (9–11). All web features stay in scope and are built in the normal order; only if web work is running late by day 7 are these deferred, in this order, until after iOS is done or dropped from the submission:
1. Chrome reading English/es/de/fr letters locally.
2. Glossary tap-through on the original letter.
3. Reply drafting reduced from four intents to one ("ask a question").
Deferred items return to the plan as soon as time frees up; none is removed from the design.

## 7. Left to the builder
- Exact prompt wording, schema field names, visual design and component library.
- Tesseract.js vs a lighter OCR if bundle size hurts.
- How the deadline countdown handles business days.
- Final app name.
