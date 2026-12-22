---
name: Fitness Forge
description: A professional training log and planner. Neutral graphite, one orange, real photographs, big plain numbers.
version: alpha
colors:
  primary: "#ff6a1a"
  on-primary: "#0b0b0d"
  background: "#0b0b0d"
  surface: "#17171a"
  surface-2: "#212125"
  surface-3: "#212125"
  surface-4: "#2b2b30"
  border: "#26262a"
  border-hi: "#3c3c43"
  text: "#f5f5f7"
  text-2: "#a9a9b2"
  text-3: "#8f8f99"
  fire: "#ff6a1a"
  green: "#36d17c"
  steel: "#5fb0e8"
  ember: "#f5b041"
  danger: "#ff5247"
  success: "#36d17c"
typography:
  display: { fontFamily: Archivo, fontSize: 1.75rem, fontWeight: 700, fontStretch: 110%, letterSpacing: -0.015em }
  h2: { fontFamily: Archivo, fontSize: 1.1rem, fontWeight: 650, fontStretch: 110% }
  number: { fontFamily: Archivo, fontSize: 2.1rem, fontWeight: 650, fontStretch: 110%, fontVariantNumeric: tabular-nums }
  row: { fontFamily: Archivo, fontSize: 15px, fontWeight: 600 }
  body-md: { fontFamily: Archivo, fontSize: 15px, fontWeight: 400, lineHeight: 1.5 }
  body-sm: { fontFamily: Archivo, fontSize: 13px, fontWeight: 400, lineHeight: 1.45 }
rounded:
  sm: 6px
  md: 10px
  button: 12px
  lg: 16px
  xl: 20px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
components:
  btn-primary: { backgroundColor: "{colors.fire}", textColor: "{colors.on-primary}", rounded: "{rounded.button}", height: 44px }
  btn-secondary: { backgroundColor: "{colors.surface-2}", textColor: "{colors.text}", rounded: "{rounded.button}", height: 44px }
  btn-danger: { backgroundColor: "rgba(255, 82, 71, 0.12)", textColor: "{colors.danger}", rounded: "{rounded.button}" }
  card: { backgroundColor: "{colors.surface}", rounded: "{rounded.lg}", padding: 20px }
  chip: { backgroundColor: "{colors.surface-2}", textColor: "{colors.text-2}", rounded: "{rounded.md}", height: 36px }
  chip-active: { backgroundColor: "{colors.text}", textColor: "{colors.background}" }
  input: { backgroundColor: "{colors.surface-2}", rounded: "{rounded.md}", height: 44px }
---

## Overview

The working rules live in `CLAUDE.md` under *Design System*; this file carries the
tokens above and the same rules for tools that read `DESIGN.md`.

### Identity

A professional training instrument, in the class of the paid apps people lift
with (v3.50, at the owner's request; it replaced a monospace, all-caps
"machinist panel"). Neutral graphite surfaces, one orange, real photographs of
real people, big plain numbers. Calm by default: nothing glows, bounces or
throws confetti. Every element earns its place.

### Colors (default theme `heat`, named "Carbon")

| Token | Value | Use |
|:------|:------|:----|
| `--fire` | `#ff6a1a` | The one thing to press, and the person's own data (progress, trained muscles, this week's bar) |
| `--green` | `#36d17c` | Done, records, improvement |
| `--steel` | `#5fb0e8` | Second data series, rest |
| `--ember` | `#f5b041` | Third data series, warm-ups, caution |
| `--danger` | `#ff5247` | Destructive actions, errors |
| `--bg` | `#0b0b0d` | Page |
| `--bg-2` / `--surface` | `#17171a` | Cards |
| `--bg-3` | `#212125` | Inputs, chips, secondary buttons, nested panels |
| `--bg-4` | `#2b2b30` | Menus, toasts, selected segment |
| `--border` | `#26262a` | Hairlines between rows, not boxes around things |
| `--text` / `--text-2` / `--text-3` | `#f5f5f7` / `#a9a9b2` / `#8f8f99` | Reading / supporting / faint |

**Rules:**
- One primary (`--fire`) button per view. In a list of cards, the repeated button is secondary.
- **Chosen** (tabs, chips, segments) is white on graphite, not orange.
- Titles are white. Never colour a heading.
- Always use CSS vars; never hardcode hex. No gradients on surfaces, no glows, no side stripes (`border-left`), no outlined boxes inside boxes.

### Typography

**Archivo everywhere** (OFL, variable width and weight), bundled at
`src/vendor/archivo.woff2` and precached. No font is loaded from another
server. `--ff-mono`, `--ff-body` and `--ff-display` all resolve to it.

| Scale | Size | Weight |
|:------|:-----|:-------|
| Page title | `1.75rem` | 700, `font-stretch: 110%`, `-0.015em` |
| Section head (`.sec-head`), card head | `1.05–1.1rem` | 650, wide cut |
| Big number (`.big-n`, `.sum-stats b`) | `1.6–2.1rem` | 650, wide cut |
| Row title | `15–16px` | 600 |
| Body | `15px` | 400 |
| Supporting | `13–14px` | 400–500, `--text-2` |

**Rules:**
- **Sentence case.** No `text-transform: uppercase`, no positive letter-spacing.
- Numbers use `font-variant-numeric: tabular-nums`, with the unit smaller and lighter beside them.
- Nothing a person needs to read is under 12px.
- A page does not repeat its own name: no eyebrow line above the title.

### Spacing & Shape

`--r-sm` 6 (tags) · `--r-md` 10 (inputs, chips) · 12 (buttons) · `--r-lg` 16
(cards) · `--r-xl` 20 (sheets, dialogs). Card padding 20px, 16px on phones.
Tap targets are 44px, 36px for chips in a group.

### Elevation

Surface steps only: `--bg` → `--bg-2` → `--bg-3` → `--bg-4`. An inset ring
(`box-shadow: inset 0 0 0 2px`) may mark today or a selected tile.

### Layout

- **Desktop:** 240px sidebar; content max 1080px; Today is two columns from 1100px.
- **Mobile (≤768px):** 56px top bar (back, hub name, streak and level, menu), then content. The hub's sections are one segmented switch, its pages plain text tabs.
- Lists are rows with hairlines inside one card, not a card per row.

### Components

**Buttons:** `btn-fire` / `btn-primary` (solid `--fire`), `btn-secondary` /
`btn-ghost` (`--bg-3` fill), `btn-danger` (tinted). `btn-lg` is 52px, for the main action.

**Exercise rows:** `exRowHTML()` in `pages.js`, a 48px photo, name, one supporting line, sets × reps at the right.

**Pictures:** `exThumbHTML()` shows a **photo first** (free-exercise-db), then
the line animation, then a GIF. A move with none shows the muscle it trains
(`muscleFigure()` in `analytics.js`), which is also the picture on Freestyle's
muscle tiles. A new `imgKey` must be checked by eye: same lift, same equipment.

**Logger table:** Set · Previous · weight · reps · check, one `.set-grid` for
every row. The set number toggles warm-up, a done row opens to edit, and
everything else about an exercise is in its ⋯ menu.

**Charts (Chart.js):** All colors from CSS vars read at init time. No legend by default. Fire tooltips. Grid lines in `--border`. Container height: `220–280px` in `.chart-wrap`. One series is one colour; no vertical grid; weeks start on Monday.

**Tags:** 6px radius, quiet fill, for facts. Not decoration.

**Rank and awards:** the level is a dial (`crestSVG`), badges are metal-rimmed discs with a monochrome icon, and both arrive as a plain card with sound and haptics. No particles.

**Icons:** one monochrome set — Lucide (ISC), sized `1em` and coloured by the text
around them. Never show a colour emoji. Code may still write an emoji as a
marker of meaning (`'🏃'`): the iconizer in `ui.js` swaps every mapped emoji for
its icon as content reaches the page. A new emoji must be added to the map in
`tools/import-icons.mjs` and the generator re-run, or it will show in colour.
Call `icon('name')` directly where markup is built on purpose. Plain text
symbols (✓ ✕ ▶ ★ ↗ ✎ ☰) are type, not pictures, and stay.
