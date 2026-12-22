# searce flow: demo runbook

A 15–20 minute live demo with five acts. You play four people by switching identity in the app.
Everything is pre-loaded. You only click, type a few words, and talk.

---

## Before the demo (2 minutes)

```bash
./demo.sh
```

This one command does everything:

- starts Docker (colima) if it isn't running;
- builds and starts the app;
- loads fresh demo data;
- opens http://localhost:5173.

The first build takes a few minutes. After that it takes seconds.

Then:

1. **Full-screen the browser** (Ctrl+Cmd+F) on a screen at least 1280px wide. The workflow editor
   needs the room. On a smaller screen, zoom out to 90% with Cmd + minus.
2. **Rehearse once, then reset.** `./demo.sh reset` puts the data back to the starting point in about
   5 seconds. Run it between demos and right before you go live, because the ticket times
   ("3 h ago") are counted from the moment of the reset. After a reset, reload the tab and go to
   http://localhost:5173/ (the browser remembers the last person you were, and the page you were on).
3. **Switch people** with the avatar at the bottom-left of the left-hand rail. Each person in the menu
   has a hint saying what they do.

| Person | Role | What they do in the demo |
|---|---|---|
| **Riya Requester** | requester | Raises tickets and follows them. Never sees the workflows. |
| **Marcus Manager** | approver | Riya's manager. First approval on her requests. |
| **Fiona Finance** | approver | Finance sign-off on purchases above $10,000. |
| **Alice Admin** | admin | IT and security. Builds workflows and sees every run and system. |
| Hannah HR | requester | Has some history. Not needed for the script. |

### What is waiting when you start

- **TKT-0009** *ThinkPad X1 Carbon x3*: $12,900, raised by Riya 3 h ago, waiting on Marcus.
- **TKT-0008** *Outlook keeps asking for my password*: Alice has fixed it. It waits on Riya to
  confirm the fix.
- **Closed tickets** from the past week, so the history looks lived-in:
  - ordered ×2;
  - rejected (Adobe CC);
  - access granted (GitHub);
  - access denied (SAP admin);
  - resolved (VPN).
- **Four ready-made request types**: Access Request, Employee Onboarding, IT Procurement,
  IT Ticket Resolution.

---

## Act 1: the employee (Riya), about 4 min

> *"Most employees never see a process diagram. They want to ask for something and know where it stands."*

1. Switch to **Riya** (avatar, bottom-left). She lands on **my tickets**:
   - The counters show open, closed, total raised, and *waiting on you*.
   - There are Open, Closed and All tabs, plus search.
2. Open **TKT-0009 (ThinkPad)**.
   - The status card reads *Waiting on Marcus Manager*.
   - The progress timeline shows each step with who did it and when. System steps fold away as
     "automatic step".
   - *What was asked for* shows the original form.
   - Point out **Withdraw request**: requesters can cancel while a ticket is open.
3. Click **Tasks** in the rail (it shows a badge of 1). Riya has a decision too: *Is your ticket fixed?*
   - Type `Working again, thanks!` and click **Approve**.
   - Open **TKT-0008**: it now reads **Closed: resolved**, and her comment is on the timeline.

   > *"The person who raised the ticket confirms the fix. If they reject it, the ticket escalates to the IT manager."*
4. Click **New** in the rail. Four request types are shown as plain cards. Open **access request** and fill in:

   | Field | Value |
   |---|---|
   | Employee email | `riya.requester@acme.example` |
   | First name / Last name | `Riya` / `Requester` |
   | System | **Zoho CRM** |
   | Access level | **admin** |
   | Justification | `Running the Q1 pipeline review` |

   Click **Submit request**. The new ticket **TKT-0010** opens straight away, already *Waiting on
   Marcus Manager*.

   > *"Admin access takes an extra IT-security sign-off. Read access wouldn't. The rule is in the workflow, not in anyone's head."*

## Act 2: the manager (Marcus), about 2 min

1. Switch to **Marcus**. Go to **Tasks**. **Pending** shows 2 decisions, each with the full request
   beside it.
2. On *Approve admin access to Zoho CRM*, comment `Approved for the pipeline review` and click
   **Approve**.
3. On *Approve purchase: ThinkPad X1 Carbon x3*, comment `Needed for the new analysts` and click
   **Approve**.
4. Open the **Completed** tab: everything Marcus has decided, with his comments and links back to each
   ticket.

   > *"Approving didn't finish either ticket. The ThinkPad is over $10k, so it went on to Finance. Admin access went on to IT security."*

## Act 3: finance (Fiona) and the systems doing the work, about 2 min

1. Switch to **Fiona**. Go to **Tasks**: *Finance sign-off: ThinkPad X1 Carbon x3 ($12900)*.
   Comment `Within budget` and click **Approve**.
2. Switch back to **Riya**, open **TKT-0009** and scroll the timeline. It reads **Closed: ordered**.
   After Fiona's approval, the automatic steps checked the SAP budget, created the purchase
   requisition and the purchase order, synced the PO to Zoho, and emailed Riya.

   > *"Three people touched this ticket, and no one chased anyone by email."*

## Act 4: the admin view (Alice), about 4 min

1. Switch to **Alice**. Go to **Tasks**: *Security review: admin access to Zoho CRM…*. Click
   **Approve**. Riya's TKT-0010 closes as *granted*, and the Zoho provisioning step runs. Riya already has a Zoho user from her earlier GitHub request, so the step reuses it.
2. Click **Systems** in the rail. These are the records the connectors wrote:
   - **SAP S/4HANA**: cost-centre budgets with committed amounts, purchase requisitions, and
     purchase orders (the new $12,900 PO is at the top).
   - **Zoho**: vendors, synced POs, and provisioned users. Riya and Hannah are both there, with status *invited*.
   - **Email outbox**: every notification that was sent.

   > *"These connectors are mocked for the demo. The contract is the same, so swapping in the real SAP and Zoho connectors writes these records into the real systems."*
3. Click **Runs**: every execution with its status, outcome and duration. Open **#9** (the ThinkPad):
   - The drawing shows the **path that was taken in blue**. Branches it didn't take stay grey.
   - The step log on the right has each step's input, output and timing. Expand
     *SAP: create purchase order* to show the PO number.
4. Click **Flows**: the four workflows drawn as sheets. Open **IT Procurement** to show the drawing:
   - triggers, conditions ($1k and $10k thresholds), approvals, and the SAP/Zoho actions;
   - the title block shows the revision.

   Click any step to see its settings on the right.

## Act 5: build your own (Alice), about 4 min

> *"These four were examples. Here's how your team adds the next one."*

1. In **Flows**, click **+ New workflow**. Choose **blank sheet** (or copy an example to start from
   one of the four).
2. A short *build your own* guide sits in the corner. Rename the sheet: click its name
   (*untitled workflow*) at the top and type `Laptop Repair`.
3. Click **Request form**. On the right, edit the form fields: the defaults are subject and details,
   and you can add one (for example, *Laptop asset tag*).
4. From the **steps** palette on the left, drag an **Approval** onto the sheet between *Request form*
   and *Done*. Click it and set:
   - the assignee: *The initiator's manager*;
   - a title, for example `Approve laptop repair`.
5. Rewire the lines:
   - select the line from *Request form* to *Done* and press **Delete**;
   - draw a line from *Request form*'s bottom port to the Approval's top port;
   - draw a line from the Approval's **approved** port to *Done*.

   Optionally drag a **Notification** onto the **rejected** branch.
6. Click **Validate**. It flags anything unconnected or misconfigured. Then click **Create workflow**.
7. A banner says it's live. Click **Raise it as Riya Requester**. You land on Riya's request form
   with the new type already open. Submit it.
8. Switch to **Marcus**. The new ticket is already in his **Tasks**. Approve it. Then switch to
   **Riya**: it's closed.

   > *"From blank sheet to a live process with approvals and a ticket trail, in a few minutes, without code."*

**Optional extras** if you have time:

- **Out-of-budget branch.** As Riya, raise an IT Procurement request on cost centre **CC-4000** for
  $1,500 (only $900 is left on it). After Marcus approves, the SAP budget check fails and the ticket
  closes as *insufficient budget*.
- **Critical ticket.** As Riya, raise an IT Ticket with priority **critical**. The on-call team is
  paged (see Systems, then Email outbox), and Alice gets the resolve form.
- **Requester self-service.** On Riya's *New* page, the footer says *Build one as Alice*. That's
  the hand-off from someone asking for a new request type to someone building it.

---

## Talking points

- **Two products in one.** Employees get a ticket portal: *my tickets*, *new request* and *my tasks*.
  The process stays out of their way. Admins get the builder, runs and systems.
- **The engine pauses at people.** Approvals and forms wait as tasks. Everything else runs
  automatically.
- **Rules live in the drawing.** Thresholds, routing to a manager or a role, and escalation are all
  in one place.
- **Every ticket has an audit trail.** You can see who decided, when, with what comment, and what
  each system step did.
- **Versioned.** Editing a workflow saves a new revision. Tickets already under way keep the revision
  they started on.

## If something goes wrong

| Symptom | Fix |
|---|---|
| `./demo.sh` says Docker isn't running | Start Docker Desktop or run `colima start`, then run `./demo.sh` again. |
| The page won't load | Run `docker compose ps`. All three services (db, backend, frontend) should be running. Run `docker compose logs backend` for errors. |
| Port 5173 is already in use | Another dev server is running. Stop it, or change the frontend port in `docker-compose.yml`. |
| The data looks wrong partway through | Run `./demo.sh reset` and reload the tab. It takes about 5 seconds. |
| The wrong person is shown | Use the avatar menu at the bottom-left. A reset keeps whoever you were last, so switch on purpose. |
| You're done for the day | Run `./demo.sh stop`. The data is kept until the next `./demo.sh`, which resets it. |

**Hosted copy.** The repo also deploys to Render (API) and Vercel (frontend). It runs on free tiers:
- the first request after idle can take about a minute to wake up;
- its data isn't reset by `./demo.sh`.

For a live audience, the local setup above is the safer choice.
