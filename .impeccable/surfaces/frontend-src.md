---
version: 1
slug: "frontend-src"
primary_target: "frontend/src"
related_targets: []
---

# Surface: searce flow app (whole frontend)

Scope: every screen of the frontend — shell, workflows list, canvas editor, run history, run detail, My tasks, Mock systems, start-run dialog. Mode: Operate.
Audience: enterprise IT/ops buyers watching a live demo; daily roles are admins, requesters and approvers. Desktop only.
Constraints: Searce brand (PRODUCT.md, Brand Commitments) binds palette and type. No official logo file is in the repo: the mark is a stand-in, and the handoff must say so.

## Direction contract

THESIS: Every workflow is a drafted sheet. The canvas is an engineering drawing on the brand's modular construction grid, with a title block and a revision table that ARE version control, and every run is inked over the same drawing. It refuses the category default of a grey sidebar, a dotted canvas, rounded drop-shadow node cards and an indigo accent.

OWN-WORLD:
- Black brand rail (#000) with the ring mark; white work surfaces.
- Sheets on Searce B11 #F2F7FF with a B9 #C9DEFF construction grid at the brand's 1x unit.
- Ink is #232324 and Searce Blue #0064FF; B4 #0051CB is the small-label ink.
- Square 2px-radius controls with 1px rules.
- Type: Poppins in lowercase for titles; Google Sans Flex for everything else; uppercase tracked buttons.
- State lives in line form: taken path solid blue, waiting dashed, untaken hairline grey, cancelled struck.

STORY: A buyer sees the process drawn as a sheet, and sees that a revision is a real thing: the title block shows rev, author, date, validity and the runs on that revision. They watch a run light up the same drawing step by step, see whose turn it is, and open the SAP/Zoho records it wrote.

FIRST VIEWPORT (editor):
- Black 72px rail on the left: mark, then Flows / Runs / Tasks / Systems.
- 64px top bar: lowercase workflow name, a REV chip, the edit line, then VALIDATE and SAVE REVISION.
- The canvas sheet fills the centre, with whole-grid-unit node cells and a title block bottom-right.
- A white 360px config sheet on the right.
- The primary action is SAVE REVISION, top right, in Searce Blue.

FORM: Engineering drawing set / diazo whiteprint, my grounded candidate 5 of 7. seed:1d26a1cb28f9089c.
Raises:
- state in line form (emission-line rail);
- the grid as literal armature (Crouwel);
- dense hairline tables (high-density);
- tables at one size, ranked by weight and case (timetable);
- runs registered on the identical drawing (botanical);
- focus dims everything off the path (streaming wall).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
