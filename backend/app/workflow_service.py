"""Create / version workflows. Shared by the API and the seed script."""

from typing import Any

from sqlalchemy.orm import Session

from app.engine.nodes import ValidationContext
from app.engine.validation import validate_definition
from app.models import User, Workflow, WorkflowVersion, utcnow


class InvalidDefinition(Exception):
    def __init__(self, errors: list[dict[str, Any]]):
        super().__init__("Workflow definition is invalid")
        self.errors = errors


def create_workflow(db: Session, *, name: str, description: str | None, definition: dict[str, Any],
                    user: User | None, note: str | None = "Initial version") -> Workflow:
    errors = validate_definition(definition, ValidationContext(db=db))
    if errors:
        raise InvalidDefinition(errors)
    wf = Workflow(name=name, description=description, current_version=1,
                  created_by_id=user.id if user else None)
    db.add(wf)
    db.flush()
    db.add(WorkflowVersion(workflow_id=wf.id, version=1, definition=definition, note=note,
                           created_by_id=user.id if user else None))
    db.flush()
    return wf


def save_version(db: Session, wf: Workflow, *, definition: dict[str, Any], user: User | None,
                 name: str | None = None, description: str | None = None, note: str | None = None) -> WorkflowVersion:
    errors = validate_definition(definition, ValidationContext(db=db, workflow_id=wf.id))
    if errors:
        raise InvalidDefinition(errors)
    wf.current_version += 1
    if name is not None:
        wf.name = name
    if description is not None:
        wf.description = description
    wf.updated_at = utcnow()
    version = WorkflowVersion(workflow_id=wf.id, version=wf.current_version, definition=definition, note=note,
                              created_by_id=user.id if user else None)
    db.add(version)
    db.flush()
    return version
