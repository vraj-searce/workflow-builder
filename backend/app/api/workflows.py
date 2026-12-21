from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import current_user, require_admin
from app.engine.nodes import ValidationContext
from app.engine.validation import trigger_fields, validate_definition
from app.models import User, Workflow, WorkflowVersion, utcnow
from app.schemas import ValidateIn, VersionDetail, VersionOut, WorkflowIn, WorkflowOut, WorkflowSummary
from app.workflow_service import InvalidDefinition, create_workflow, save_version

router = APIRouter(prefix="/api/workflows", tags=["workflows"])


def _get(db: Session, workflow_id: int, *, lock: bool = False) -> Workflow:
    q = select(Workflow).where(Workflow.id == workflow_id, Workflow.deleted_at.is_(None))
    wf = db.scalar(q.with_for_update() if lock else q)
    if wf is None:
        raise HTTPException(404, "Workflow not found")
    return wf


def _version(db: Session, wf: Workflow, version: int) -> WorkflowVersion:
    v = db.scalar(select(WorkflowVersion).where(WorkflowVersion.workflow_id == wf.id, WorkflowVersion.version == version))
    if v is None:
        raise HTTPException(404, "Version not found")
    return v


def _out(db: Session, wf: Workflow) -> WorkflowOut:
    v = _version(db, wf, wf.current_version)
    return WorkflowOut.model_validate({**WorkflowSummary.model_validate(wf).model_dump(), "definition": v.definition})


def _invalid(exc: InvalidDefinition) -> HTTPException:
    return HTTPException(422, {"message": "Workflow is invalid", "errors": exc.errors})


@router.get("", response_model=list[WorkflowSummary])
def list_workflows(db: Session = Depends(get_db), _: User = Depends(current_user)):
    return db.scalars(select(Workflow).where(Workflow.deleted_at.is_(None)).order_by(Workflow.name)).all()


@router.post("", response_model=WorkflowOut, status_code=201)
def create(body: WorkflowIn, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    try:
        wf = create_workflow(db, name=body.name, description=body.description, definition=body.definition,
                             user=user, note=body.note or "Initial version")
    except InvalidDefinition as exc:
        raise _invalid(exc)
    db.commit()
    return _out(db, wf)


@router.post("/validate")
def validate(body: ValidateIn, db: Session = Depends(get_db), _: User = Depends(current_user)):
    errors = validate_definition(body.definition, ValidationContext(db=db, workflow_id=body.workflow_id))
    return {"valid": not errors, "errors": errors}


@router.get("/{workflow_id}", response_model=WorkflowOut)
def get(workflow_id: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    return _out(db, _get(db, workflow_id))


@router.put("/{workflow_id}", response_model=WorkflowOut)
def update(workflow_id: int, body: WorkflowIn, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    """Saving always creates a new immutable version."""
    wf = _get(db, workflow_id, lock=True)
    try:
        save_version(db, wf, definition=body.definition, user=user, name=body.name, description=body.description,
                     note=body.note)
    except InvalidDefinition as exc:
        raise _invalid(exc)
    db.commit()
    return _out(db, wf)


@router.delete("/{workflow_id}", status_code=204)
def delete(workflow_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    wf = _get(db, workflow_id)
    wf.deleted_at = utcnow()
    db.commit()


@router.get("/{workflow_id}/versions", response_model=list[VersionOut])
def versions(workflow_id: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    wf = _get(db, workflow_id)
    return list(reversed(wf.versions))


@router.get("/{workflow_id}/versions/{version}", response_model=VersionDetail)
def version_detail(workflow_id: int, version: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    return _version(db, _get(db, workflow_id), version)


@router.get("/{workflow_id}/start-form")
def start_form(workflow_id: int, db: Session = Depends(get_db), _: User = Depends(current_user)):
    wf = _get(db, workflow_id)
    return {"fields": trigger_fields(_version(db, wf, wf.current_version).definition)}
