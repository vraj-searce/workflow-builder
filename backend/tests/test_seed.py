from datetime import datetime, timezone

from sqlalchemy import select

from app.models import Task, User, Workflow, WorkflowRun
from app.seed import ensure_workflows, seed


def test_demo_seed_builds_a_week_of_tickets(db):
    assert seed(db, history=True)
    names = {w.name for w in db.scalars(select(Workflow))}
    assert names == {"IT Procurement", "Employee Onboarding", "Access Request", "IT Ticket Resolution"}

    users = {u.email.split(".")[0]: u for u in db.scalars(select(User))}
    runs = db.scalars(select(WorkflowRun).where(WorkflowRun.parent_run_id.is_(None))).all()
    outcomes = sorted((r.status, r.outcome or "") for r in runs)
    assert outcomes.count(("waiting", "")) == 2
    assert {"ordered", "rejected", "granted", "denied", "resolved"} <= {o for _, o in outcomes}

    pending = db.scalars(select(Task).where(Task.status == "pending")).all()
    # The live-demo approval waits on Marcus; Riya has a fix to confirm.
    assert {t.kind for t in pending} == {"approval"}
    assert any(t.assignee_user_id == users["marcus"].id for t in pending)
    assert any(t.assignee_email == users["riya"].email or t.assignee_user_id == users["riya"].id for t in pending)
    # History is spread over the past week, oldest first.
    ordered = sorted(runs, key=lambda r: r.id)
    naive = [r.started_at.replace(tzinfo=None) for r in ordered]  # SQLite hands back naive datetimes
    assert naive[0] < naive[-1]


def test_ensure_workflows_only_adds_what_never_existed(db):
    seed(db)
    assert ensure_workflows(db) == []
    # A demo workflow someone deleted stays deleted on the next start.
    wf = db.scalar(select(Workflow).where(Workflow.name == "IT Ticket Resolution"))
    wf.deleted_at = datetime.now(timezone.utc)
    db.flush()
    assert ensure_workflows(db) == []
    # A name that never existed (say, a workflow added to the seed after this database was made) is added.
    access = db.scalar(select(Workflow).where(Workflow.name == "Access Request"))
    access.name = "Access Request (renamed)"
    db.flush()
    assert ensure_workflows(db) == ["Access Request"]


def test_ensure_workflows_skips_procurement_without_finance_approver(db):
    db.add(User(name="Solo Admin", email="solo.admin@acme.example", role="admin"))
    db.flush()
    added = ensure_workflows(db)
    assert "IT Procurement" not in added and "Employee Onboarding" not in added
    assert set(added) == {"Access Request", "IT Ticket Resolution"}
