---
name: searce flow
description: Enterprise process automation drawn as an engineering sheet, with every run inked over the same drawing.
colors:
  searce-blue: "#0064ff"
  blue-deep: "#0051cb"
  navy: "#002659"
  sky: "#79adff"
  black: "#000000"
  white: "#ffffff"
  ink: "#232324"
  ink-2: "#55565a"
  ink-3: "#6e6e73"
  mute: "#999999"
  rule-strong: "#cfcfd4"
  rule: "#e6e6e6"
  paper: "#fafafa"
  grid: "#c9deff"
  wash: "#e4efff"
  sheet: "#f2f7ff"
  go: "#1b7a4b"
  stop: "#c42b3d"
  hold: "#8a5a00"
  hold-soft: "#f4b643"
typography:
  display:
    fontFamily: "Poppins, Google Sans Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Poppins, Google Sans Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.25
  title:
    fontFamily: "Poppins, Google Sans Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.25
  title-sm:
    fontFamily: "Poppins, Google Sans Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.25
  body:
    fontFamily: "Google Sans Flex, Google Sans, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Google Sans Flex, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Google Sans Flex, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.08em"
  label-sm:
    fontFamily: "Google Sans Flex, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.1em"
  annotation:
    fontFamily: "Google Sans Flex, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.12em"
  mono:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  none: "0px"
  sq: "2px"
  full: "9999px"
spacing:
  grid-unit: "24px"
  grid-major: "96px"
  page-x: "40px"
  page-y: "40px"
  rail: "84px"
  topbar: "64px"
  node-width: "240px"
components:
  button-primary:
    backgroundColor: "{colors.searce-blue}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.sq}"
    padding: "0 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.blue-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.grid}"
    textColor: "{colors.white}"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sq}"
    padding: "0 14px"
    height: "36px"
  button-secondary-hover:
    backgroundColor: "{colors.sheet}"
  button-danger:
    backgroundColor: "{colors.white}"
    textColor: "{colors.stop}"
    typography: "{typography.label}"
    rounded: "{rounded.sq}"
    padding: "0 14px"
    height: "36px"
  button-ghost:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.sq}"
    padding: "0 14px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  button-sm:
    padding: "0 10px"
    height: "28px"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sq}"
    padding: "7px 10px"
  rail:
    backgroundColor: "{colors.black}"
    textColor: "{colors.mute}"
    width: "84px"
  rail-link-active:
    backgroundColor: "{colors.searce-blue}"
    textColor: "{colors.white}"
    rounded: "{rounded.sq}"
  canvas-sheet:
    backgroundColor: "{colors.sheet}"
  workflow-node:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    width: "240px"
  title-block:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    width: "408px"
  kind-tag:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.blue-deep}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.none}"
    padding: "2px 8px"
  rev-chip:
    textColor: "{colors.ink}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.none}"
    padding: "2px 8px"
  rev-chip-older:
    backgroundColor: "{colors.hold-soft}"
    textColor: "{colors.hold}"
  dialog:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.none}"
    width: "540px"
  avatar:
    backgroundColor: "{colors.searce-blue}"
    textColor: "{colors.white}"
    rounded: "{rounded.full}"
    size: "32px"
---

# Design System: searce flow

## Overview

**Creative North Star: "The Drawing Set"**

Every workflow is a drafted sheet. The canvas is an engineering drawing laid on the Searce modular construction grid: pale blue sheet, blue grid lines, black-inked step cells joined by orthogonal drafted lines, and a title block in the bottom-right corner that carries the sheet's identity (revision, author, date, validity, runs on this revision). A run is not a separate dashboard; it is inked over the identical drawing, so the path taken lights up in Searce Blue while everything off it falls back to hairline.

The world is dense, square and ruled. Surfaces are white, separated by 1px rules rather than fills or shadows; controls are near-square (2px); headings are Poppins set in lowercase, everything else Google Sans Flex, with uppercase tracked text reserved for actions, table heads and drawing annotations. A black brand rail anchors the left edge with the ring mark. Colour is spent sparingly: blue means action, selection or the live path, and state is drawn in line form so it reads without colour at all.

The system deliberately refuses the workflow-builder category default: no grey sidebar, no dotted canvas, no rounded drop-shadow node cards, no indigo accent.

**Key Characteristics:**
- Black 84px rail, white work surfaces, the canvas on a #f2f7ff sheet with a 24px / 96px construction grid.
- Square everything: 2px controls, 0px cells, panels and dialogs; 1px rules for structure.
- Poppins lowercase for titles; Google Sans Flex for UI; uppercase tracked buttons.
- State in line form: solid, dashed, double, struck, with colour as a second channel.
- Revisions are first-class: REV chips, the title block and its revision table are the version control.

## Colors

The Searce primary palette (blue, black, white, greys) carries every element; secondary blues appear only as grounds and small blue ink; three semantic tones exist only to name outcomes.

### Primary
- **Searce Blue** (searce-blue): the one action colour. Primary and go-ahead buttons, the active rail item, selection outlines, focus rings, the taken path in a run, the waiting step's marching border, links, avatars and caret.
- **Deep Blue (B4)** (blue-deep): small blue text, where Searce Blue would be too light at 10-12px: node type labels, branch labels (YES / NO, APPROVED / REJECTED), kind tags, and the hover state of primary buttons.

### Secondary
- **Navy (B2)** (navy): dark blue text on light grounds; used for JSON / data views on the sheet colour.
- **Sky (B7)** (sky): blue on dark grounds; the focus outline inside the black rail.
- **Construction Grid (B9)** (grid): the major grid line every 96px, text selection, and the disabled fill of primary buttons.
- **Wash (B10)** (wash): the minor 24px grid line and soft fills for human-step chips (approval, form) and kind tags.
- **Sheet (B11)** (sheet): the drawing sheet behind the canvas and thumbnails, plus row and button hover fills.

### Neutral
- **Black** (black): the brand rail, page titles, and the trigger / end step chips.
- **White** (white): every work surface: panels, node cells, tables, dialogs.
- **Searce Grey / Ink** (ink): primary text and drafting ink: node borders, default edges, strong rules under page headers and table heads.
- **Secondary Ink** (ink-2): secondary text and labels (7:1 on white).
- **Meta Ink** (ink-3): metadata, hints, timestamps (5:1 on white).
- **Light Grey** (mute): inactive rail labels and icons; never body text.
- **Strong Rule** (rule-strong): input borders, empty-state frames, scrollbar thumbs.
- **Hairline** (rule): the default 1px divider between rows, cells and panels.
- **Paper** (paper): disabled inputs, dialog footers, skeleton fills.

### Semantic
- **Go** (go): approved / succeeded text and title-block "ok" values.
- **Stop** (stop): failed / rejected text, danger buttons, error notes and invalid-node frames.
- **Hold** (hold) on **Hold Soft** (hold-soft): attention only: "unsaved changes" and the chip that marks an older revision being viewed.

### Named Rules
**The One Action Colour Rule.** Blue is the only action colour. The go-ahead "success" action (Run, Approve) is styled exactly like primary; green never fills a button.

**The Grounds-Only Rule.** Secondary blues (B9-B11) are grounds and grid; B4 and B2 are small ink. None of them becomes a button fill or an accent.

## Typography

**Display Font:** Poppins (with Google Sans Flex, system sans)
**Body Font:** Google Sans Flex (with Google Sans, system sans)
**Label/Mono Font:** Google Sans Flex for labels; system monospace for code, expressions and JSON

**Character:** Poppins in lowercase gives titles the brand's soft geometric voice; Google Sans Flex does the work everywhere else, compact and neutral, with tabular figures for every number that lines up.

### Hierarchy
- **Display** (Poppins 500, 28px, 1.15, -0.01em, lowercase): page titles in the page header ("workflows", "runs").
- **Headline** (Poppins 500, 20-24px, lowercase): the run detail title (24px), dialog titles (22px), the editable workflow name in the editor top bar (20px).
- **Title** (Poppins 500, 18px, lowercase): section headings, workflow names in the list, empty-state titles.
- **Title Small** (Poppins 500, 16px, lowercase): the title block's title row and the palette heading.
- **Body** (Google Sans Flex 400, 14px, 1.5): default text; long instructions cap at 68-72ch.
- **Body Small** (400, 13px): table cells, task metadata, panel copy.
- **Label** (500, 12px / 11px small, 0.08em, uppercase): buttons and form field labels.
- **Label Small** (600, 11px, 0.1em, uppercase): table heads, section titles, REV and kind chips.
- **Annotation** (600, 10px, 0.12em, uppercase): drawing annotations: node type labels, branch labels, palette group heads; title-block keys go to 9.5px.
- **Mono** (system mono 12px): expressions, JSON, code-like input values.

### Named Rules
**The Lowercase Title Rule.** Every Poppins title is set lowercase, including product and workflow names ("it procurement"). Body copy stays sentence case.

**The Uppercase Is Annotation Rule.** Uppercase tracked text is for actions, table heads and the drawing's own annotations. It is never a decorative tag stacked above a heading.

**The Tabular Figures Rule.** Run ids, revisions, counts, dates and durations use tabular numerals; dates are DD-Mmm-YYYY.

## Layout

Fixed desktop shell: an 84px black rail on the left, content filling the rest. List pages (workflows, runs, tasks, systems) sit in a 1200px max container with 40px padding, opening with a page header ruled underneath in ink. The editor is a full-bleed three-pane: a 232px step palette, the canvas sheet, and a 340px config sheet on the right, under a 64px top bar. Run detail pairs the canvas with a 420px side panel (your-turn card, step log).

The canvas uses the brand's modular grid literally: a 24px minor grid (wash) and a 96px major grid (grid colour), nodes snap to the 24px unit and are 240px (10 units) wide. The title block (408px) sits bottom-right of the sheet and folds to its title row; below a 1000px-tall viewport it starts folded so the drawing reads first.

Density is high and ruled: table rows are 44px with hairline separators; tables run at one size and rank columns by weight and case rather than size.

**The Grid Is Armature Rule.** Positions on the sheet are whole grid units. Lines that skip rows run in gutters beside the step column, never under a step.

## Elevation & Depth

Flat by default. Structure comes from 1px rules and the ink border on primary containers; there is no card shadow. Shadows appear only on things that float above the drawing or the page, as soft navy-tinted ambient shadows with a strong negative spread so they read as lift rather than as a card edge.

### Shadow Vocabulary
- **Title block float** (`0 14px 30px -22px rgba(0,22,48,0.55)`): the title block resting on the sheet.
- **Menu float** (`0 12px 32px -12px rgba(0,0,0,0.35)`): the user switcher menu.
- **Dialog float** (`0 30px 70px -30px rgba(0,22,48,0.6)`): modal dialogs, over a `#001630` scrim at 45% with a 2px backdrop blur.
- **Path highlight** (`0 10px 28px -14px rgba(0,100,255,0.65)`): a step under hover focus in a run, while every other step dims.

### Named Rules
**The Flat Sheet Rule.** Nothing that lives on the page or on the drawing carries a shadow. Only overlays (title block, menu, dialog) and the transient path highlight lift.

## Shapes

Square and ruled. Controls (buttons, inputs, rail items, icon buttons) carry a 2px corner (sq); node cells, panels, the title block, tables, chips and dialogs are fully square. The only round things are avatars, the task count badge and the ring mark. Borders are 1px: ink for primary containers (node cells, task cards, title block, dialog, page-header rule), hairline for internal divisions, strong rule for inputs. React Flow connection handles are 9px squares with a 1.5px ink border that fill blue on hover. Edges are orthogonal with 0 radius corners and closed arrowheads.

## Components

### Buttons
Uppercase, tracked, square and quiet; blue only where the action matters.
- **Shape:** near-square (2px), 36px tall (28px small), 14px horizontal padding (10px small), 12px / 11px label type at 0.08em.
- **Primary / go-ahead:** Searce Blue fill and border, white text; hover deepens to B4; disabled falls to the B9 grid colour. One per view, top right (SAVE REVISION in the editor).
- **Secondary:** white with a 1px ink border; hover fills with sheet blue.
- **Danger:** white with stop-red text and a 60% stop border; hover firms the border and adds a 5% red tint.
- **Ghost:** no border, secondary ink; hover to paper.
- **Focus:** global 2px Searce Blue outline at 2px offset (sky inside the rail).

### Status glyph and badge (signature)
State is drawn as line form so it is readable without colour.
- **Glyph:** an 18x10 SVG line: **solid** (completed, approved, running), **dashed** (waiting, pending), **double** (failed, rejected), **struck** (cancelled: a thin line with a diagonal stroke).
- **Badge:** glyph plus the lowercase status word at 12px / 500, tinted: ink for completed, go for approved, blue for running / waiting / pending, stop for failed / rejected, meta ink for cancelled (whose word is also struck through).
- The same forms recur on the canvas (dashed marching border on the waiting step, double border on a failed step, struck label on a cancelled step) and in error notes (double glyph).

### Navigation (rail)
- **Style:** black 84px column; ring mark plus lowercase "flow" wordmark at top; four stacked items (Flows, Runs, Tasks, Systems) with an 18px Lucide icon over a 10px uppercase label at 0.1em.
- **States:** inactive in light grey, hover lifts to white on an 8% white fill, active is a Searce Blue block with white text. A white round count badge marks waiting tasks.
- **User switcher:** avatar and first name at the rail foot, opening a square white menu with an ink border.

### Workflow node cell (signature)
- **Shape:** 240px square cell, white, 1px ink border, no radius, no shadow.
- **Anatomy:** a 48px icon chip on the left, then a 10px uppercase B4 type label over the 14px / 500 step name; a hairline footer carries the config summary; branching steps add a footer naming both branches above their ports.
- **Chips by kind:** trigger and end are black with white icons; human steps (approval, form) are wash with B4 icons; system and logic steps are white with an inset strong-rule ring.
- **States:** selected adds a 2px blue outline at 3px offset; an invalid step gets a stop border with a 25% stop ring; failed takes a 2px stop border; waiting / running swaps the border for the marching dashed blue border; unvisited steps fade to 45% with a strong-rule border; dimmed (off the hovered path) to 25%.

### Drafted edges (signature)
- **Form:** orthogonal steps with square corners and a 14px closed arrowhead. Lines that skip rows leave their port, run down a gutter 28px clear of the step column (each parallel line in its own 14px lane), and come back in above the target.
- **Weights:** default 1.25px ink; in a run, taken 2.25px Searce Blue (drawn in once), untaken 1px hairline grey. A selected edge goes 2px blue; a connection being drawn is a 1.5px dashed blue line.

### Title block (signature)
- **Style:** 408px white block, 1px ink border, the title-block float shadow, bottom-right of the sheet.
- **Anatomy:** a title row (16px Poppins lowercase title, tabular code such as RUN-0021 or WF-005, fold chevron) over a 3-column grid of key / value cells divided by hairlines: 9.5px uppercase meta-ink keys, 12.5px tabular values toned go / stop / blue when meaningful. In the editor it hosts the revision table.

### Tables
- One size (13px), ranked by weight and case. Heads are 11px uppercase 600 at 0.1em in secondary ink over a 1px ink rule; rows are 44px with hairline separators and a sheet-blue hover. Ids are blue links; revisions read as small tracked "REV n"; numbers are tabular and durations right-aligned. Filter tabs sit above on a hairline with a 2px blue underline for the active tab.

### Inputs / Fields
- **Style:** white, 1px strong-rule border, 2px corner, 7px / 10px padding, 14px text; hover darkens the border to meta ink.
- **Focus:** border to Searce Blue plus a 2px blue ring at 15%.
- **Disabled:** paper fill, secondary ink text. Mono variant for expressions at 12px.
- **Labels:** 11px uppercase 500 at 0.08em in secondary ink, with an optional meta-ink hint on the right.

### Cards / Containers
- **Card:** white with a hairline border, square, no shadow. Task cards in the inbox use the stronger ink border and a 340px action column.
- **Empty state:** strong-rule frame on half-strength sheet blue, centred title-size lowercase heading and body copy.
- **Error note:** stop text on a 4% stop tint with a 40% stop border, led by the double glyph.

### Chips
- **REV chip:** square, 1px ink border, 11px uppercase tabular "Rev n · current"; viewing an older revision switches it to hold-soft border and tint with hold text.
- **Kind tag:** wash fill, B4 text, 11px uppercase (Form, Approval).

### Dialogs
- 540px square white panel with a 1px ink border and the dialog float shadow over a navy scrim; ink-ruled header with a 22px lowercase Poppins title, scrolling body at 24px padding, paper footer with actions on the right.

### Motion
- **Ink-in:** a taken edge draws itself once over 700ms (`cubic-bezier(0.16, 1, 0.3, 1)`) via stroke-dashoffset.
- **Marching border:** the waiting step's dashed blue border (8px period, 2px thick) marches continuously at 900ms linear.
- **State transitions:** colours at 150ms; node opacity and highlight at 200ms; fold chevrons rotate at 200ms. Loading uses pulse skeletons in rule / paper / sheet fills.
- **Reduced motion:** ink-in is removed (edges render complete), the marching border stops (it stays dashed), and all transitions drop to 0ms.

### Identity
- The rail shows a **stand-in ring mark**: a plain Searce Blue SVG ring (30px) with a lowercase "flow" wordmark. It is not the official Searce logo; the official logo and ring artwork live in the Searce brand Drive and must replace it. The favicon is the same stand-in ring on black.

## Do's and Don'ts

### Do:
- **Do** keep Searce Blue (#0064ff) the single action colour; style go-ahead actions (Run, Approve) exactly like primary.
- **Do** draw state in line form first (solid, dashed, double, struck) and use colour as the second channel.
- **Do** set every Poppins title in lowercase and every button label in uppercase tracked Google Sans Flex.
- **Do** keep controls at a 2px corner and cells, panels and dialogs fully square, with 1px rules for structure.
- **Do** place steps on whole 24px grid units and route skipping lines through gutters, never under a step.
- **Do** use tabular figures for ids, revisions, counts and durations, and DD-Mmm-YYYY for dates.
- **Do** keep secondary blues to grounds (sheet, grid, wash) and small ink (B4, B2).
- **Do** honour reduced motion: no ink-in, a static dashed border, 0ms transitions.

### Don't:
- **Don't** use rounded cards, drop-shadowed node cards, a dotted canvas, a grey sidebar or an indigo accent.
- **Don't** put a shadow on anything that lives on the page or the sheet; only overlays lift.
- **Don't** fill a button with green, red, or any secondary blue.
- **Don't** stack an uppercase tag or eyebrow above a heading as decoration.
- **Don't** use light grey (#999999) for body text; it is for inactive rail labels and icons only.
- **Don't** redraw or present the stand-in ring mark as the official Searce logo.
