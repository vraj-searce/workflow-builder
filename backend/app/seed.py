"""Load demo users, mock reference data and the two prototype workflows.

    python -m app.seed          # no-op if users already exist
    python -m app.seed --reset  # wipe all data first
"""

import sys

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.connectors.sap.mock import MockSapS4Connector
from app.connectors.zoho.mock import MockZohoConnector
from app.db import SessionLocal
from app.models import MockRecord, RunStep, Task, User, Workflow, WorkflowRun, WorkflowVersion
from app.seed_data import USERS, employee_onboarding, it_procurement
from app.workflow_service import create_workflow


def reset(db: Session) -> None:
    db.execute(update(WorkflowRun).values(parent_step_id=None, parent_run_id=None))
    for model in (Task, MockRecord, RunStep, WorkflowRun, WorkflowVersion, Workflow):
        db.execute(delete(model))
    db.execute(update(User).values(manager_id=None))
    db.execute(delete(User))
    db.flush()


def seed(db: Session) -> bool:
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

    admin = users["alice"]
    procurement = create_workflow(
        db, name="IT Procurement", user=admin, definition=it_procurement(users["fiona"].id),
        description="Hardware/software request with tiered approvals, SAP budget check and PO, Zoho sync.")
    create_workflow(
        db, name="Employee Onboarding", user=admin, definition=employee_onboarding(procurement.id),
        description="HR new-joiner form, SAP employee + Zoho user, equipment via IT Procurement, manager sign-off.")
    return True


def main() -> None:
    with SessionLocal() as db:
        if "--reset" in sys.argv:
            reset(db)
        created = seed(db)
        db.commit()
    print("Seeded demo data." if created else "Data already present; skipping seed (use --reset to reload).")


if __name__ == "__main__":
    main()
