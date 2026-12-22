# Workflow Builder (prototype)

A visual workflow builder for enterprise process automation: draw a process on a canvas, save it as a
versioned JSON definition, and run it on a backend engine that pauses for human approvals and calls
(mocked) SAP S/4HANA and Zoho connectors.

This is demo-quality on purpose. Auth is a user switcher, the connectors are mocks, and the engine runs
inside the API process. The seams where real pieces go are explicit, and they are described below.

## Run it

```bash
./demo.sh          # start Docker if needed, build, load the demo data, open the browser
./demo.sh reset    # back to the demo starting point (wipes local data)
./demo.sh stop     # stop the containers
```

Open http://localhost:5173. API docs: http://localhost:5173/docs. The full presenter walkthrough is in
[DEMO.md](DEMO.md).

Without the script: `docker compose up --build`. On startup the backend runs the Alembic migrations.
On an empty database it seeds the demo users, the mock reference data, the four example workflows
and a week of ticket history. On a database that already has data, it only adds any example workflow
that is missing. `docker compose exec backend python -m app.seed --reset` wipes the data and reloads
it.

### Demo users (switch with the avatar at the bottom-left)

| User | Role | Notes |
|---|---|---|
| Alice Admin | admin | Builds workflows; sees every run and the mock systems; can act on any task |
| Marcus Manager | approver | Manager of Riya and Hannah |
| Fiona Finance | approver | Finance sign-off above $10,000 |
| Hannah HR | requester | Starts onboarding |
| Riya Requester | requester | Raises tickets |

Admins get the builder: *Flows*, *Runs*, *Tasks* and *Systems*. Everyone else gets a ticket portal
(*Tickets*, *New*, *Tasks*). Requesters only see their own tickets.

### Example workflows

- **IT Procurement**: manager approval from $1,000, finance from $10,000, then an SAP budget check,
  PR and PO, and a Zoho vendor and PO sync.
- **Employee Onboarding**: creates the SAP employee and the Zoho user, runs an equipment form, and
  calls IT Procurement as a **sub-workflow**.
- **Access Request**: manager approval, then extra IT-security sign-off for admin access, then a
  Zoho user is provisioned.
- **IT Ticket Resolution**: critical tickets page on-call; IT support resolves the ticket; the
  requester confirms the fix or it escalates.

Edge cases worth trying:

- **Cost centre CC-4000** only has $900 left, so it takes the "insufficient budget" branch.
- **Onboarding the same work email twice** fails at the SAP step, because the mock rejects
  duplicate employees.

## Architecture

```
frontend/  React + TypeScript + Vite + React Flow + Tailwind (built and served by nginx)
  src/canvas/      registry.ts (node types), WorkflowNode, Palette, ConfigPanel, edges
  src/pages/       Workflows, Editor, Runs, RunDetail, Inbox, MockData
backend/   FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL
  app/engine/      engine.py (run loop), nodes.py (node handlers), validation.py, expressions.py, graph.py
  app/connectors/  base.py (contract + @action), sap/, zoho/, mock_store.py
  app/api/         workflows, runs + tasks, users / connectors / mock-data
  app/seed.py      demo data and ticket history; seed_data.py and seed_workflows/*.json hold the four workflows
```

**Workflow definitions** are the JSON the canvas edits, in React Flow's shape:

```json
{"nodes": [{"id": "budget_check", "type": "connector_action", "position": {"x": 0, "y": 0},
            "data": {"label": "SAP: check budget",
                     "config": {"connector": "sap_s4", "action": "check_budget",
                                "inputs": {"cost_center": "{{ input.cost_center }}", "amount": "{{ input.amount }}"}}}}],
 "edges": [{"id": "e1", "source": "budget_check", "target": "budget_ok", "sourceHandle": null}]}
```

Branching nodes use `sourceHandle` to name their branch: `approved`/`rejected` for approvals,
`true`/`false` for conditions. Config values can be templates over the run context:
`input.*` (trigger form), `nodes.<id>.*` (any earlier step's output), and `initiator.*`.
`{{ a || b || 'literal' }}` gives the first value that isn't empty.

### Data model

| Table | Purpose |
|---|---|
| `users` | Demo identities with a role and a manager |
| `workflows` | Name and description, `current_version`, soft-delete flag |
| `workflow_versions` | One immutable row per save, holding the JSON definition |
| `workflow_runs` | Pinned version, status, outcome, context JSON, current node, `wake_at` (delays), parent run (sub-workflows) |
| `run_steps` | One row per node executed: input, output, branch taken, error, timestamps |
| `tasks` | Human tasks (approval or form) with their assignee and response |
| `mock_records` | Storage for the mock SAP, Zoho and email outbox (system, entity, external id, JSON data) |

### Engine

- `start_run` validates the trigger form, then walks the graph from the trigger, all in the request's
  transaction. Each node handler returns *completed* (with output and branch), *waiting*, or *failed*.
- When a node returns *waiting* (Approval, Form input, Delay, Sub-workflow), the step is persisted as
  waiting and the run stops. Nothing is held in memory, so the API can restart between steps.
- Runs resume in three ways. `complete_task` resumes after a human task (it locks the run row, then the
  task row, which is the same order cancel uses). A background thread resumes Delay nodes when they are
  due, one run per transaction (`FOR UPDATE SKIP LOCKED`, so several replicas won't resume the same run
  twice, and a run that can't be resumed is failed rather than blocking the others). A child run that
  finishes, or is cancelled, resumes its parent's Sub-workflow step.
- Sub-workflow call cycles (A → B → A) are rejected on save, and nesting is capped at 5 levels at runtime.
- Runs are pinned to the version they started on. Saving a new version doesn't affect runs in progress.
- Graph validation runs on save and from the *Validate* button. It checks for exactly one trigger, no
  orphan or unreachable nodes, every branch connected exactly once, End nodes terminal, and no loops
  (which, combined, means every path reaches an End), plus each node type's own config rules.

## Adding a node type

Here's an example *Webhook* node that POSTs to a URL.

1. **Backend handler.** Add it in `backend/app/engine/nodes.py`:

   ```python
   @register
   class WebhookNode(NodeHandler):
       type = "webhook"
       branches = ("default",)          # or e.g. ("ok", "error") for a branching node

       def validate_config(self, node, vctx):
           return [] if node_config(node).get("url") else ["enter a URL"]

       def execute(self, ctx):
           body = ctx.render(ctx.config.get("body") or {})
           # ... call it ...
           return NodeResult.completed({"status": 200}, input={"url": ctx.config["url"], "body": body})
   ```

   To pause, return `NodeResult.waiting(...)` and implement `resume(ctx, payload)`. The validator and the
   engine pick the node up automatically.
2. **Frontend registry.** Add an entry in `frontend/src/canvas/registry.ts` with its label, icon, colour,
   `branches` (the ids must match the backend), `defaultConfig`, `summary` and `outputs`. Add it to
   `PALETTE_ORDER` too.
3. **Config form.** Add a form in `FORMS` in `frontend/src/canvas/ConfigPanel.tsx`.
4. **Test.** Add one in `backend/tests/test_engine.py`.

## Adding a real connector

Each connector is a **contract class** that declares typed actions, plus one **implementation class**
per backend:

```
app/connectors/sap/base.py   SapS4Connector       @action(...) declarations + pydantic I/O models
app/connectors/sap/mock.py   MockSapS4Connector   writes to mock_records       (in use now)
app/connectors/sap/odata.py  ODataSapS4Connector  sketch: S/4HANA OData APIs   (fill in)
app/connectors/zoho/rest.py  RestZohoConnector    sketch: Zoho REST + OAuth    (fill in)
```

`Connector.execute` validates the input against the action's input model before your code runs, and
validates your return value against the output model afterwards. That means a real implementation is held
to exactly the contract the mock satisfies, and the workflows don't change.

To make SAP real:

1. Implement the methods of `ODataSapS4Connector` (the docstring maps each action to its standard OData
   service and covers the CSRF-token handshake). Raise `ConnectorError` for business or transport errors,
   which fails the step and shows the message in the run history.
2. Register it in `app/connectors/__init__.py` when `SAP_CONNECTOR_MODE=odata`, reading credentials from
   the environment.
3. Set `SAP_CONNECTOR_MODE=odata` and the credentials on the backend service in `docker-compose.yml`.

Zoho works the same way with `ZOHO_CONNECTOR_MODE=rest`. `rest.py` describes the refresh-token flow,
which caches the access token until it's close to `expires_in`.

**A new system** (say, ServiceNow) needs `app/connectors/servicenow/base.py` (contract) and `mock.py`, plus
a `register(...)` call in `app/connectors/__init__.py`. The UI catalog, input mapping and output variables
are generated from the pydantic schemas, so no frontend change is needed.

## Development

```bash
# backend (Python 3.12)
cd backend && python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/pytest                                   # 57 tests on SQLite, about a second
TEST_DATABASE_URL=postgresql+psycopg://... .venv/bin/pytest   # same suite on Postgres (database is wiped)
DATABASE_URL=postgresql+psycopg://... .venv/bin/uvicorn app.main:app --reload

# frontend
cd frontend && npm install && npm run dev          # proxies /api to localhost:8000 (override with API_URL)
npm run build                                      # type-check and production build
```

The tests cover branching, approval pause and resume (including assignee permissions and double
completion), delays, connector failures, cancellation, version pinning, both seeded workflows end to end
(onboarding includes its sub-workflow), graph validation, the connector contract, the demo seed, and the main API paths.

## Known limitations

- Fake auth: the `X-User-Id` header is trusted.
- The engine runs synchronously in the API request. For long-running connector calls, move `_advance` onto
  a worker queue. The state model already supports this.
- No loops or parallel branches. Templates do lookups and fallbacks only (no arithmetic).
- A step that fails after a real external call rolls back local state but not the external side effect.
  Real connectors should be idempotent, or steps should be checkpointed (for example with a savepoint per
  step on a worker).
- The mocks number records with `COUNT(*)+n`, so two runs creating a PO at exactly the same moment can
  collide. Real systems assign their own numbers.
- Cancelling a parent while its child run is being approved can deadlock briefly. Postgres detects it and
  one request gets an error; no data is corrupted.
- Loading an old version into the editor discards unsaved changes without asking.
