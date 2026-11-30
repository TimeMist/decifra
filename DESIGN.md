---
name: Decifra
description: The official letter you just got, annotated on your own device.
colors:
  ground: "#f6f6f3"
  sheet: "#fbfbf8"
  ink: "#1c2333"
  muted: "#4f5868"
  rule: "#dcdad3"
  strip: "#0d1b2e"
  strip-ink: "#ffffff"
  strip-muted: "#c9d1de"
  urgent-fill: "#b3261e"
  soon-fill: "#f2c14e"
  soon-ink: "#3d2a00"
  seal: "#2440c9"
  seal-ink: "#ffffff"
  mark: "#ffe14d"
  mark-line: "#e3b400"
  note: "#fbf5cf"
  note-edge: "#e7dfa6"
  action: "#1b2b66"
  action-ink: "#ffffff"
  urgent: "#b3261e"
  soon: "#8a5a00"
  local: "#1f7a4d"
  focus: "#2440c9"
  ground-dark: "#0f141c"
  sheet-dark: "#1a202b"
  ink-dark: "#ebebe6"
  muted-dark: "#a6aebb"
  rule-dark: "#2f3846"
  strip-dark: "#16223a"
  strip-muted-dark: "#b9c2d1"
  urgent-fill-dark: "#c62f26"
  soon-fill-dark: "#e5b65c"
  soon-ink-dark: "#2a1d00"
  seal-dark: "#8ea2ff"
  seal-ink-dark: "#0d1430"
  mark-dark: "#6b5a12"
  note-dark: "#2b2817"
  note-edge-dark: "#4a4422"
  action-dark: "#8ea2ff"
  action-ink-dark: "#0d1430"
  urgent-dark: "#ff8a80"
  soon-dark: "#e5b65c"
  local-dark: "#6fd3a0"
typography:
  display:
    fontFamily: "'Gothic A1', system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 5vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "'Gothic A1', system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Gothic A1', system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  lede:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
  caption:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
  letter:
    fontFamily: "'Tinos', 'Times New Roman', serif"
    fontSize: "clamp(0.9375rem, 2.6vw, 1.0625rem)"
    fontWeight: 400
    lineHeight: 1.6
  stamp:
    fontFamily: "'Gothic A1', system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.06em"
rounded:
  note: "2px"
  sheet: "3px"
  control: "10px"
  card: "14px"
  chip: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "12px 18px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.action}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "12px 18px"
    height: "48px"
  button-large:
    padding: "16px 24px"
  button-quiet:
    textColor: "{colors.seal}"
    height: "44px"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  seal:
    backgroundColor: "{colors.seal}"
    textColor: "{colors.seal-ink}"
    rounded: "{rounded.chip}"
    padding: "2px 12px 2px 9px"
  sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.letter}"
    rounded: "{rounded.sheet}"
  note:
    backgroundColor: "{colors.note}"
    textColor: "{colors.ink}"
    rounded: "{rounded.note}"
    padding: "28px 12px 12px"
  summary-strip:
    backgroundColor: "{colors.strip}"
    textColor: "{colors.strip-ink}"
    rounded: "{rounded.card}"
    padding: "14px 28px 14px 14px"
  card:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  badge-local:
    textColor: "{colors.local}"
    typography: "{typography.caption}"
    rounded: "{rounded.chip}"
    padding: "4px 12px"
---

# Design System: Decifra

## Overview

**Creative North Star: "The Letter, Annotated"**

The letter itself is the interface. Decifra never replaces the official letter with a dashboard; it sets the user's real letter on a sheet of office paper and works on it the way a careful friend would with a pen: highlighter on the phrases that matter, small paper notes in the margin tied to their highlight, personal details hidden under blue labels, and the urgency as a plain label on a carbon-navy strip above it. Everything around the sheet (checklist, facts, actions) is plain, calm, legible UI in carbon ink on a pale paper ground.

Density is moderate and reading-first: one column of content inside a 64rem frame, generous line height, short labels, numbers set tabular. The materials are physical but restrained: one paper texture (light mode only), soft two-layer paper shadows, no decorative stamps or pins. Motion is small and practical (a pulse on the active step, notes sliding to their highlight, sample cards lifting) and switches off entirely under reduced motion. Dark mode keeps every material; the sheet becomes a dark slate, the highlighter a dim olive band, the seal a pale periwinkle.

**Key Characteristics:**
- The original letter, typeset in Tinos, is the centre of every letter surface.
- Five materials, each with one job: paper sheet (the source), highlighter (quoted facts), blue label (hidden personal details), note card (explanation), urgency label (how soon to act).
- Carbon-navy summary strip carries how worried and by when, in one line.
- Gothic A1 bold for every heading; Atkinson Hyperlegible Next for every UI word.
- Primary actions stay docked within thumb reach.

## Colors

A paper-and-carbon palette: near-neutral warm grounds and navy ink, with four material accents that each mean exactly one thing.

### Primary
- **Carbon Action Navy** (action): filled primary buttons, the outlined secondary button's stroke and label, and the ticked checkbox. Dark mode flips it to Pale Periwinkle (action-dark) with dark ink.
- **Seal Blue** (seal): sealed personal-detail tokens, links, quiet buttons, and the focus ring (focus shares the value). Blue means "yours, kept on this device".

### Secondary
- **Urgency fills** (urgent-fill, soon-fill, soon-ink): the urgency label only. Red with white text for "Act now", amber with dark ink for "Act soon"; "For your information" is an outline in muted ink. Always words plus colour.
- **Highlighter Yellow** (mark): the marker band behind phrases quoted from the letter (deadline, amount). Its deeper **Marker Gold** (mark-line) draws the connectors from highlight to note.

### Tertiary
- **Note Paper** (note, edged by note-edge): margin notes and the glossary pop-over.
- **Carbon Strip** (strip, with strip-ink and strip-muted): the summary strip, and the iOS navigation bar.

### Neutral
- **Paper Ground** (ground): page background, and the translucent base of the sticky dock (94%).
- **Sheet White** (sheet): the letter sheet, cards, inputs, secondary buttons.
- **Carbon Ink** (ink): all text and the letterhead rule.
- **Pencil Grey** (muted): hints, meta lines, quotes, the glossary term's dotted underline.
- **Hairline** (rule): dividers, input borders, checklist separators, the dock's top edge.

### Status
- **Urgent Red** (urgent): errors and destructive actions. **Ochre** (soon): the "not an official letter" notice tint. **Device Green** (local): "On this device" badge, ready state, completed steps.

### Named Rules
**The One Material, One Meaning Rule.** Yellow is only ever a quoted phrase from the letter; blue fill is only ever a sealed personal detail; violet is only ever urgency. Never use them as decoration or generic accent. The logo is the one exception.

**The Mirrored Pair Rule.** Every color exists as a light and a dark value in shared/design/tokens.json; web reads the compiled CSS and iOS mirrors the same pairs. A new color is added to the token file first, in both modes.

## Typography

**Display Font:** Gothic A1 700 (with system-ui)
**Body Font:** Atkinson Hyperlegible Next 400 / 600 / 750 (with system-ui)
**Letter Font:** Tinos 400 / 700 / italic 400 (with Times New Roman)

**Character:** A sturdy grotesque for headings, a legibility-first sans for everything the user reads about the letter, and a plain office serif for the letter itself, so the source always looks like a document and Decifra's words never do.

### Hierarchy
- **Display** (700, clamp(1.75rem, 5vw, 2.75rem), 1.08, -0.025em): the home hero line only.
- **Headline** (700, 1.375rem, 1.2): section headings and the wordmark.
- **Title** (700, 1.25rem, 1.2): the strip title, "What to do", "Your letter"; note titles and fact values use the same face at body size and 1.625rem.
- **Body** (400, 1.0625rem, 1.55): all UI prose; the lede steps up to 1.1875rem with a 40rem measure.
- **Label** (600, 0.9375rem): buttons (1rem), form labels, hints at 400.
- **Caption** (600, 0.8125rem): badges, legend counts, the footer.
- **Letter** (400, clamp(0.9375rem, 2.6vw, 1.0625rem), 1.6): the sheet; justified with hyphenation from 600px, letterhead lines bold over a 1px ink rule.

### Named Rules
**The Two Voices Rule.** Tinos belongs to the letter and to quotes from it (italic, muted); Decifra's own words are never set in the serif.

**The Tabular Facts Rule.** Days left, dates and amounts use tabular numerals.

## Layout

A single centred column (max 64rem, 16px gutters) under a 56px top bar. The letter view stacks: summary strip, notice, checklist card, the annotated letter, then "What it means" (44rem measure) with a fact grid (auto-fit, 14rem minimum), and finally the dock. Vertical rhythm comes from the 4px-based spacing scale: 16px inside stacks, 24px between letter-view blocks, 48px between home sections.

- **Margin notes on wide screens.** Above 520px the annotated letter is a two-column grid: the sheet, and a notes column of clamp(118px, 25%, 16rem) overlapping it by 8px. Each note is positioned level with its highlight, pushed down so notes never overlap, and joined to the end of its highlight by a gold curve that leaves from the sheet's edge, never across the words.
- **Inline notes under 520px.** The sheet takes the full width and each note follows the paragraph holding its highlight, tilted -0.8deg; no connectors.
- **Sticky dock.** "Ask about this letter" (filled) and "Draft a reply" (outlined) sit in a sticky bottom bar on a 94% ground wash with a hairline top border and safe-area padding; two equal columns on phones, content-width with rounded top corners from 720px. The review gate uses the same sticky treatment for Send.
- **Strip bleed.** Below 720px the summary strip runs edge to edge; from 720px it sits inside the column with card radius.
- **Home.** From 860px the hero splits 1.1fr / 0.9fr: copy left, a tilted specimen sheet with a note right. Letters and samples are auto-fill grids (16rem and 9.5rem minimums).

## Elevation & Depth

Depth is physical and soft: paper lifts off the ground with a hairline contact shadow plus a long diffuse falloff, and notes sit slightly higher than the sheet. No hard offsets, no glows on surfaces.

### Shadow Vocabulary
- **Sheet** (`box-shadow: 0 1px 1px rgba(28, 35, 51, 0.06), 0 10px 28px -14px rgba(28, 35, 51, 0.35)`): the letter, cards, letter rows, sample cards, Q&A items.
- **Note** (`box-shadow: 0 2px 3px rgba(28, 35, 51, 0.10), 0 8px 16px -10px rgba(28, 35, 51, 0.45)`): notes and the glossary pop-over.
- **Seal lip** (`box-shadow: 0 1px 0 <seal 60% black>, 0 3px 8px -4px <seal>`): the raised edge of a sealed token.

### Named Rules
**The Paper Stack Rule.** Ground, sheet, note: three layers, in that order. Interactive chrome (buttons, inputs, dock) stays flat.

## Shapes

Paper is nearly square (sheet 3px, note 2px); controls are gently rounded (10px); containers that are UI rather than paper are softer (14px); seals and badges are full pills. Only paper tilts: the home specimen (-1.2deg sheet, 2deg note) and inline notes (-0.8deg). Labels and controls never tilt. The highlighter is an uneven marker stroke (asymmetric radii, slanted gradient edges, cloned across line breaks), never a box.

## Components

### Buttons
- **Shape:** gently rounded (10px), 48px minimum height, 1.5px border, Atkinson 600 at 1rem with an optional 20px stroke icon.
- **Primary:** Carbon Action Navy fill, white label (inverted in dark mode).
- **Secondary:** sheet fill, navy stroke and label. Large variant 16px 24px at 1.125rem for the hero and Send.
- **Quiet:** text-only in seal blue, 44px tall, underline on hover; a red variant for delete.
- **Hover / Active / Disabled:** fill mixes 7% action (secondary) or 12% ink (primary) over 160ms; press nudges 1px down; disabled at 50% opacity.

### Seal (signature)
A blue pill holding a 14px lock and the kind of detail ("your name", "tax number"), never the value. In the letter it is a toggle button: tapping reveals the value as an outlined, tinted pill in Tinos, labelled "shown on this device only"; its hit area is extended 9px above and below. In the review gate and the home specimen it is static.

### Highlight and Note (signature)
Highlighter on a quoted phrase; a note card (2px radius, note shadow, 14px padding), a Gothic A1 title, and a short Atkinson body. No pins. Notes link to the checklist where relevant. Glossary terms carry a dotted muted underline and open a note-paper definition at the top of the sheet.

### Urgency Label
A plain label, never rotated or textured: "Act now" in white on urgent-fill, "Act soon" in soon-ink on soon-fill, "For your information" as a 1.5px outline in muted ink (strip-muted on the navy strip). 6px radius, Atkinson 700. Letter cards on Home carry a small version (caption size).

### Country Tabs and Sample Preview
Home's samples sit under Portugal | Spain tabs (a segmented control on iOS) that also set which country the user's own letters are read as. A sample card opens a preview: the letter large, a Phone photo | Scan switch, and one "Explain this letter" button that reads the version shown.

### Official Pages
A curated list per country (`documentLinks` in the jurisdiction pack, URLs checked live) matched against the case file and the letter: shown as "Official pages" on the letter screen and under each Ask answer. Links come only from the pack, never from the AI.

### Summary Strip
Carbon strip, urgency label on the left, title and "N working days left · Due date" on the right, the "(estimate)" qualifier at caption size.

### Checklist Card
Sheet card at 14px radius; rows 48px minimum with hairline separators; custom 24px square boxes (2px ink border) that fill with action navy and a white tick when done, striking through the step in muted ink.

### Inputs / Fields
Sheet fill, 1.5px hairline border darkening to muted on hover, 10px radius, 44px minimum; textareas set in Tinos because they hold letter text. Focus is the global 3px seal-blue ring at 2px offset. The upload drop zone is a 2px dashed hairline card that turns seal blue on hover.

### Badges
Pill, 1.5px currentColor border, caption type with a 16px icon: green "On this device", ink "Cloud, redacted".

### Icons
One stroke family: 24px grid, 1.75 stroke, round caps and joins, currentColor, aria-hidden (lock, cloud, device, chat, pencil, arrow-up).

### Logo
A letter tilted -7deg on carbon navy: two grey text lines, one dark line under a highlighter stroke that runs off the left edge, and a blue seal. It says what Decifra does: finds the line that matters and hides what is personal.

- **Colours:** strip, sheet, ink, mark and seal at their light values in both modes, plus a fixed line grey (#aab0bc) used only here. The logo is exempt from the Mirrored Pair Rule.
- **Where:** the app icon, the favicon, beside the web wordmark and in the iOS home bar (32px in both). Decorative next to the name, so hidden from screen readers. Not on the launch screen or other iOS screens.
- **Files:** master `assets/logo-options/B2-sheet.svg`; `web/public/favicon.svg` is cropped tighter with rounded corners, and `ios/Decifra/Assets.xcassets/Logo.imageset/logo.svg` is a copy of it; `AppIcon.appiconset/icon-1024.png` is the master, full bleed and opaque (iOS masks the corners).
- **Don't** redraw, recolour or straighten it, or use it inside page content.

### Decoding (signature motion)
The one authored animation. A small paper sheet (200px web, 100pt iOS) with ruled lines, a highlighter bar sweeping down it and two seal chips stamping on, beside the steps of reading and explaining. Each finished step gets a seal-blue check, and the current step pulses. Used while reading pages and while explaining (`AddLetter` / `AddLetterView`). Under reduced motion the sweep is removed and the seals sit still.

### Question and Answer
Your question is a note slip aligned to the trailing edge; the answer sits on a paper card with its route badge. The question box is its own paper card.

### Intent Cards and the Drafted Reply
Reply intents are paper cards; the selected one gets a 2px action border. The drafted reply is set in the letter face on a sheet, with "What it says in English" as a note beside it (under it on phones).

### Receipt (carbon copy)
Each cloud request is a sheet with a 3px seal-blue top edge, headed by what it was for, when, and which model received it. An empty list is a green tinted "Nothing from this letter has left your device" line.

### Panels and Page Furniture
Settings sections are paper panels; the destructive section has a faint urgent inset outline. Secondary pages open with a "Back to the letter" link (arrow icon, 44px) and a display-face page title. The drop zone for adding a letter is a blank sheet with a dashed inset rule and camera and file icons; the native file control is visually hidden inside it.

### Accessibility
- Every tap target is 44px or more (48px for buttons and checklist rows; seals and note links extend their hit areas).
- Seals speak their state: "tax number: sealed, never sent. Show it" / "value: shown on this device only. Hide it". Static seals carry a "Sealed: kind" title.
- `prefers-reduced-motion: reduce` removes all transitions and animations.
- Urgency is always written out, never colour alone.

### iOS translation
Same tokens, native manners. Colors are mirrored as dynamic light/dark pairs in Theme.swift. Headings use bold system text in place of Gothic A1; the letter uses the system serif. The sheet is a `paper()` modifier (4pt radius, soft shadow); `NoteCard` and `StampView` (the urgency label) reproduce note and label. The strip extends into a carbon navigation bar. Notes sit above the sheet in a row, falling back to a column via ViewThatFits, rather than in a margin. The dock is a bottom safe-area inset with bordered-prominent and bordered buttons tinted action, 44pt minimum, over the system bar material. Highlights are attributed-string backgrounds in mark.

## Do's and Don'ts

### Do:
- **Do** show the user's real letter on a sheet whenever a letter is on screen, and put explanations beside it, not instead of it.
- **Do** keep each material to its single meaning: yellow for quoted facts, blue seal for personal details, violet for urgency, note paper for explanation.
- **Do** tie every margin note to its highlight with a gold connector on wide screens, and place it right after its paragraph under 520px.
- **Do** add new colors to shared/design/tokens.json in both light and dark, then rebuild tokens.css and mirror Theme.swift.
- **Do** keep primary actions in the sticky dock and every target at 44px or more.

### Don't:
- **Don't** put the user's personal values on screen by default; they stay sealed until the user taps.
- **Don't** set Decifra's own words in Tinos or the letter in Atkinson.
- **Don't** highlight anything the letter did not literally say.
- **Don't** apply the paper texture in dark mode or add shadows to buttons, inputs or the dock.
- **Don't** imitate real agency logos or letterheads in samples or plates.
