---
version: 1
slug: "web-src-ui-letterview-tsx"
primary_target: "web/src/ui/LetterView.tsx"
related_targets: []
---

# Letter view (web: web/src/ui/LetterView.tsx; iOS: LetterView.swift)

Mode: Operate. Audience: an anxious expat who just received this letter (PRODUCT.md). Task: know how worried to be, by when, and what to do; trust that personal details stayed on the device.

Approved comp: .impeccable/mocks/comp-c.png (comp C, "Letter with pinned notes"), with the user's steer: keep the highlights on the important information and the sealed (redacted) details, but make the to-do clearer, like comp B's checklist.

## Direction contract

THESIS: The letter itself is the interface. Decifra annotates the real letter: highlighter on the phrases that matter, notes pinned in its margin, personal details sealed. It refuses the category default of a summary dashboard that hides the source.

OWN-WORLD: Office paper sheet (#f2f2ee family) with a serif letter face; carbon-ink navy (#1c2333) for UI ink and the summary strip; violet rubber-stamp ink (#5b3fa8) for urgency stamps; highlighter yellow (#ffe14d) only on quoted facts; seal blue (#2440c9) for sealed personal-detail tokens and the primary action. Notes are small paper tabs with a pin dot, linked to their highlight.

STORY: In one glance the reader sees ACT NOW · 12 working days and the due date; scrolling, they read their own letter with the deadline and amount highlighted and explained in the margin; their name and numbers are sealed; a ticked checklist tells them exactly what to do; Ask and Draft a reply stay within thumb reach.

FIRST VIEWPORT: Top bar (Decifra / Your data). Navy summary strip, full width: violet ACT NOW stamp left, title and "12 working days left · Due ~1 Dec 2026 (estimate)" right. Below, the paper sheet of the original letter fills the width; the header and sealed name/tax-number tokens are visible; the first highlight with its pinned Deadline note sits at the fold. Sticky bottom bar: filled "Ask about this letter", outlined "Draft a reply".

FORM: The letter, annotated (IMPECCABLE'S PICK, #1 on my grounded list), composition C with B's checklist; seed key c2e6fb4f.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Decision after the hero gate (2026-11-28)

Hero scored 62% against comp C (bar 72%). Asked "Can comp C be a guide rather than an exact spec for those two things?" (the checklist above the letter, and the real letter text), the user answered "Yes, guide only". The B-style checklist stays above the letter and the sheet shows the user's real letter; strip, stamp, seals, highlights, pinned notes and dock follow comp C. The build-phase `--force` checker refused this wording, so the hero phase is left open in `.impeccable/build/state.json`; the build continued and goes to the finish review with this note.
