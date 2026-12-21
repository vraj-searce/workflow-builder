# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary (who the design must win): enterprise IT and operations leaders watching a live demo.** They judge whether this could replace hand-run procurement, onboarding and access processes in their organisation. The demo must feel like a credible, premium enterprise product.
- **Daily roles inside the product:**
  - **Admins** design and version workflows on the canvas.
  - **Requesters** start runs from forms.
  - **Approvers** act on tasks in their inbox.
- All use happens on a desktop browser; there is no mobile requirement.

## Product Purpose
A visual builder for enterprise process automation. Admins draw a process as a graph of typed steps:
- trigger, form input, approval, condition, connector action, notification, delay, sub-workflow, end.

They validate and version it, and people run it. The engine persists each run, pauses at human steps (approvals and forms), resumes on a decision, and calls SAP and Zoho through typed connectors (mocked today, swappable for real ones).

Success means a buyer watches a request flow from form to approval to ERP record in minutes and believes the process could run their business.

## Positioning
- One canvas describes the process, and the same graph replays live on every run: the current step is highlighted and the taken path is lit.
- Connectors are typed contracts with input and output schemas, so a mock SAP or Zoho can be replaced by the real system without redrawing a flow.
- A workflow can start another workflow (onboarding starts procurement), and the parent waits for the child.

## Operating Context
- Seeded processes: IT Procurement (tiered approvals, SAP budget check, purchase requisition and order, Zoho vendor and PO sync) and Employee Onboarding (SAP employee, Zoho user, an equipment procurement sub-flow, manager sign-off, a timed delay, then a welcome email).
- Processes built in the UI during testing: Access Request and IT Ticket Resolution.
- Demo users switch identity with a fake-login switcher: Alice Admin, Marcus Manager (approver), Fiona Finance (approver), Hannah HR and Riya Requester (requesters). The demo company is "Acme" (acme.example).
- Screens: workflow list, canvas editor (palette, canvas, config panel, versions), run history, run detail (live graph plus steps), My tasks inbox, and Mock systems (SAP and Zoho records, email outbox).

## Capabilities and Constraints
- Stack: React 19 + TypeScript + Vite, React Flow (@xyflow/react v12), Tailwind 4 and lucide-react. FastAPI + PostgreSQL backend, served with Docker Compose (nginx on port 5173).
- Validation rules: exactly one trigger, no orphan steps, and every branch reaches an End.
- Connectors are mocked, and emails are written to a mock outbox. Auth is fake: an `X-User-Id` header.
- Desktop only.

## Brand Commitments
The product carries the **Searce** brand (Searce Brand Guide 2026, last modified 05-Dec-2026), pasted by the user and binding:
- **Product name:** "searce flow", a product under the Searce company brand. The name was proposed during the redesign and the user chose the "<Company> Flow" style.
- **Primary palette:** Searce Blue #0064FF, black #000000, white #FFFFFF, grey #232324, light grey #999999, lightest grey #E6E6E6.
- **Secondary blues** (backgrounds only, never buttons or accents; use few per design): B1 #001630, B2 #002659, B3 #003583, B4 #0051CB, B6 #3685FF, B7 #79ADFF, B8 #6DA6FF, B9 #C9DEFF, B10 #E4EFFF, B11 #F2F7FF.
- **Tertiary palette** (only for the brand's values and methodology icons): orange #F4B643, red-pink #EA4255, purple #734BFF, turquoise #00C8FF, green #66D89B, grey #999999, blue #0064FF.
- **Contrast:**
  - On dark grounds, white or the lightest blue.
  - On light grounds, black or dark blue; Searce Blue text works on white.
  - On blue grounds, white or very light blue.
- **Type:** Poppins is primary, used in lowercase at Regular, Medium or SemiBold for titles, headlines and statements. Google Sans Flex is secondary: body in sentence case, numbers Regular with Medium for highlights, buttons and CTAs uppercase.
- **Logo:**
  - Preferred: black text with a blue ring on light grounds.
  - Dark: white text with a blue ring on dark grounds.
  - On blue: white text with a black ring.
  - At least 30px tall, with clear space of at least the height of the "e".
- **Graphic device:** the Searce Ring.
- **Visual language:** a modular grid of shapes in 4×4, 3×3, 2×2 or 1×1 units with fixed gutters and nothing smaller than 1×1. Lines are ideally 1× thick, with ½× or ⅓× for small lines.
- **Icons:** Lucide for general icons.
- **Dates:** formatted DD-Mmm-YYYY.
- **Guide inconsistencies (unresolved):**
  - The numerals face is Space Grotesk in the slides section but Google Sans Flex in the typography section; Google Sans Flex is used here.
  - "Searce Grey" #7D7D7D is used in footers but missing from the palette.
  - B7 and B8 are out of order.

## Evidence on Hand
- The brand guide text, as pasted into the conversation.
- **Not in the repo:** the official logo files, ring artwork, font files and gradient stops. They sit in the Searce brand Drive folders and must not be redrawn as if official. Until the real files are supplied, any logo shown is a stand-in and is labelled as one in the handoff.
- All workflow data, users and records are demonstration data (Acme). There are no real customers, metrics or testimonials.

## Product Principles
1. **The graph is the product.** Show the process itself (its steps, branches and live state), not dashboards about it.
2. **Every state is legible at a glance:** waiting, whose turn it is, what happened and why a run ended.
3. **Enterprise credibility through precision:** exact data, typed contracts and audit trails, never hype.
4. **Mocks are honest:** mock systems are labelled as mocks, and replacing them with real connectors is a first-class story.
