"""Load demo users, mock reference data, the four demo workflows and a believable ticket history.

    python -m app.seed          # fresh database: everything; existing data: only adds missing demo workflows
    python -m app.seed --reset  # wipe all data first, then load everything (the demo reset)
"""

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, select, text, update
from sqlalchemy.orm import Session

from app.connectors.sap.mock import MockSapS4Connector
from app.connectors.zoho.mock import MockZohoConnector
from app.db import SessionLocal
from app.engine.engine import WorkflowEngine
from app.models import MockRecord, RunStep, Task, User, Workflow, WorkflowRun, WorkflowVersion
from app.seed_data import USERS, employee_onboarding, it_procurement
from app.workflow_service import create_workflow

SEED_WORKFLOWS = Path(__file__).parent / "seed_workflows"


def reset(db: Session) -> None:
    if db.bind.dialect.name == "postgresql":
        # Start ids from 1 again, so the demo's ticket numbers read TKT-0001, TKT-0002…
        tables = ", ".join(m.__tablename__ for m in (Task, MockRecord, RunStep, WorkflowRun, WorkflowVersion, Workflow, User))
        db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        return
    db.execute(update(WorkflowRun).values(parent_step_id=None, parent_run_id=None))
    for model in (Task, MockRecord, RunStep, WorkflowRun, WorkflowVersion, Workflow):
        db.execute(delete(model))
    db.execute(update(User).values(manager_id=None))
    db.execute(delete(User))
    db.flush()


def _named(db: Session, name: str) -> Workflow | None:
    """The workflow with this name, preferring a live one; deleted ones count, so a deletion is respected."""
    return db.scalar(select(Workflow).where(Workflow.name == name).order_by(Workflow.deleted_at.is_not(None)).limit(1))


def ensure_workflows(db: Session) -> list[str]:
    """Create any demo workflow that never existed, by name. Runs on every start, so it only ever adds:
    a demo workflow someone deleted stays deleted until the next --reset."""
    users = {u.email.split(".")[0]: u for u in db.scalars(select(User))}
    admin = users.get("alice")
    added: list[str] = []
    procurement = _named(db, "IT Procurement")
    if procurement is None and "fiona" in users:
        procurement = create_workflow(
            db, name="IT Procurement", user=admin, definition=it_procurement(users["fiona"].id),
            description="Hardware/software request with tiered approvals, SAP budget check and PO, Zoho sync.")
        added.append(procurement.name)
    if procurement is not None and _named(db, "Employee Onboarding") is None:
        create_workflow(
            db, name="Employee Onboarding", user=admin, definition=employee_onboarding(procurement.id),
            description="HR new-joiner form, SAP employee + Zoho user, equipment via IT Procurement, manager sign-off.")
        added.append("Employee Onboarding")
    for path in sorted(SEED_WORKFLOWS.glob("*.json")):
        spec = json.loads(path.read_text())
        if _named(db, spec["name"]) is None:
            create_workflow(db, name=spec["name"], description=spec["description"], definition=spec["definition"], user=admin)
            added.append(spec["name"])
    return added


def seed(db: Session, *, history: bool = False) -> bool:
    """Fresh database only: users, reference data and workflows (and, if asked, the ticket history)."""
    if db.scalar(select(User).limit(1)) is not None:
        return False
    users: dict[str, User] = {}
    for key, name, email, role, title, dept, _ in USERS:
        users[key] = User(name=name, email=email, role=role, title=title, department=dept)
        db.add(users[key])
    db.flush()
    for key, *_, manager_key in USERS:
        if manager_key:
            users[key].manager_id = users[manager_key].id
    db.flush()

    MockSapS4Connector.seed_reference_data(db)
    MockZohoConnector.seed_reference_data(db)
    ensure_workflows(db)
    if history:
        seed_history(db)
    return True


# ---------- ticket history: real runs through the engine, then spread back over the last week ----------

HUMAN = {"approval", "form_input"}


def _backdate(db: Session, run: WorkflowRun, started: datetime, human_gaps: list[timedelta]) -> None:
    """Re-time a run so it reads like it happened: system steps take seconds, each person takes their gap."""
    gaps = iter(human_gaps)
    t = started
    run.started_at = t
    for step in sorted(run.steps, key=lambda s: s.seq):
        step.started_at = t
        if step.finished_at is None:  # still waiting on someone
            break
        t = t + (next(gaps, timedelta(hours=2)) if step.node_type in HUMAN else timedelta(seconds=2))
        step.finished_at = t
    for task in db.scalars(select(Task).where(Task.run_id == run.id)):
        step = db.get(RunStep, task.step_id)
        task.created_at = step.started_at
        if task.completed_at is not None:
            task.completed_at = step.finished_at
    if run.finished_at is not None:
        run.finished_at = t
    for child in db.scalars(select(WorkflowRun).where(WorkflowRun.parent_run_id == run.id)):
        _backdate(db, child, t, human_gaps)


def seed_history(db: Session) -> None:
    eng = WorkflowEngine(db)
    u = {x.email.split(".")[0]: x for x in db.scalars(select(User))}
    wf = {w.name: w for w in db.scalars(select(Workflow).where(Workflow.deleted_at.is_(None)))}
    now = datetime.now(timezone.utc)

    def run(workflow: str, who: str, data: dict, decisions: list[tuple[str, dict]], ago: timedelta, gaps: list[timedelta]):
        r = eng.start_run(wf[workflow], data, u[who])
        for actor, act in decisions:
            task = db.scalar(select(Task).where(Task.run_id == r.id, Task.status == "pending").order_by(Task.id))
            if task is None:  # a sub-workflow holds the pending task
                task = db.scalar(select(Task).join(WorkflowRun).where(WorkflowRun.parent_run_id == r.id, Task.status == "pending"))
            eng.complete_task(task.id, u[actor], **act)
        db.flush()
        db.refresh(r)
        _backdate(db, r, now - ago, gaps)
        return r

    h, d = timedelta(hours=1), timedelta(days=1)
    approve = lambda c=None: {"decision": "approved", "comment": c}  # noqa: E731
    reject = lambda c=None: {"decision": "rejected", "comment": c}  # noqa: E731
    buy = {"category": "Hardware", "vendor_name": "Northwind Hardware", "cost_center": "CC-1000"}

    # Closed history for Riya, oldest first.
    run("IT Procurement", "riya", {**buy, "item": "Design workstation x4", "amount": 14200, "justification": "New design team"},
        [("marcus", approve("Agreed for the new hires")), ("fiona", approve("OK within Q1 budget"))], 7 * d, [3 * h, 5 * h])
    run("IT Procurement", "riya", {**buy, "item": "Dell Latitude 7450", "amount": 1850, "justification": "Laptop out of warranty"},
        [("marcus", approve())], 6 * d, [2 * h])
    run("IT Procurement", "riya", {"item": "Adobe Creative Cloud licences x5", "category": "Software", "amount": 2400,
                                   "vendor_name": "Contoso Software", "cost_center": "CC-1000", "justification": "Marketing assets"},
        [("marcus", reject("Use the shared team licence for now"))], 5 * d, [4 * h])
    access = {"employee_email": "riya.requester@acme.example", "first_name": "Riya", "last_name": "Requester"}
    run("Access Request", "riya", {**access, "system": "GitHub", "access_level": "write", "justification": "Platform repo work"},
        [("marcus", approve())], 4 * d, [h])
    run("Access Request", "riya", {**access, "system": "SAP S/4HANA", "access_level": "admin", "justification": "Month-end reports"},
        [("marcus", approve()), ("alice", reject("Read access covers reporting; admin is not needed"))], 3 * d, [2 * h, 6 * h])
    run("IT Ticket Resolution", "riya", {"subject": "VPN drops every hour", "category": "Network", "priority": "high",
                                         "description": "Disconnects on the hour since Monday."},
        [("alice", {"values": {"resolution": "Renewed the expired client certificate", "root_cause": "Configuration", "minutes_spent": 25}}),
         ("riya", approve("Stable all day, thanks"))], 2 * d, [3 * h, 2 * h])

    # Hannah: one closed.
    run("Access Request", "hannah", {"employee_email": "hannah.hr@acme.example", "first_name": "Hannah", "last_name": "HR",
                                     "system": "Zoho Books", "access_level": "read", "justification": "Payroll reconciliation"},
        [("marcus", approve())], 4 * d + 3 * h, [h])

    # Open now: one waiting on Riya to confirm a fix, one waiting on Marcus (the live-demo approval, over $10,000).
    run("IT Ticket Resolution", "riya", {"subject": "Outlook keeps asking for my password", "category": "Software", "priority": "medium",
                                         "description": "Prompts every few minutes after the update."},
        [("alice", {"values": {"resolution": "Cleared cached credentials and re-registered the profile", "root_cause": "Software bug", "minutes_spent": 15}})],
        20 * h, [4 * h])
    run("IT Procurement", "riya", {**buy, "item": "ThinkPad X1 Carbon x3", "amount": 12900, "justification": "Q1 analyst hires"},
        [], 3 * h, [])


def main() -> None:
    reset_requested = "--reset" in sys.argv
    with SessionLocal() as db:
        if reset_requested:
            reset(db)
        created = seed(db, history=True)
        added: list[str] = []
        if not created:
            # Runs before the API on every start: a problem topping up demo workflows must not keep it down.
            try:
                added = ensure_workflows(db)
            except Exception as exc:  # noqa: BLE001
                db.rollback()
                print(f"Data already present; could not add missing demo workflows ({exc!r}). Skipping.", file=sys.stderr)
                return
        db.commit()
    if created:
        print("Seeded demo data: users, reference data, 4 workflows and a week of tickets.")
    elif added:
        print(f"Data already present; added missing demo workflows: {', '.join(added)}.")
    else:
        print("Data already present; nothing to add (use --reset to reload the demo).")


if __name__ == "__main__":
    main()
