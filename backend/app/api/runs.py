from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import current_user
from app.engine.engine import EngineError, WorkflowEngine, can_act_on, is_assignee
from app.engine.graph import node_label
from app.models import Task, User, Workflow, WorkflowRun
from app.schemas import RunDetail, RunIn, RunSummary, TaskComplete, TaskOut, UserOut

router = APIRouter(prefix="/api", tags=["runs"])


def _current_step(run: WorkflowRun) -> str | None:
    node = next((n for n in run.version.definition.get("nodes", []) if n["id"] == run.current_node_id), None)
    return node_label(node) if node else None


def run_summary(run: WorkflowRun) -> RunSummary:
    return RunSummary(
        id=run.id, workflow_id=run.workflow_id, workflow_name=run.workflow.name, version=run.version.version,
        status=run.status, outcome=run.outcome, current_node_id=run.current_node_id,
        started_by=UserOut.model_validate(run.started_by) if run.started_by else None,
        started_at=run.started_at, finished_at=run.finished_at, parent_run_id=run.parent_run_id, error=run.error,
        input=(run.context or {}).get("input"), current_step=_current_step(run))


def task_out(task: Task, user: User) -> TaskOut:
    out = TaskOut.model_validate(task)
    out.workflow_name = task.run.workflow.name
    out.run_input = task.run.context.get("input")
    out.can_act = task.status == "pending" and can_act_on(task, user)
    return out


def run_detail(db: Session, run: WorkflowRun, user: User) -> RunDetail:
    tasks = db.scalars(select(Task).where(Task.run_id == run.id).order_by(Task.id)).all()
    children = db.scalars(select(WorkflowRun).where(WorkflowRun.parent_run_id == run.id).order_by(WorkflowRun.id)).all()
    return RunDetail(**run_summary(run).model_dump(), context=run.context, definition=run.version.definition,
                     steps=run.steps, tasks=[task_out(t, user) for t in tasks],
                     children=[run_summary(c) for c in children])


@router.post("/runs", response_model=RunDetail, status_code=201)
def start_run(body: RunIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    wf = db.get(Workflow, body.workflow_id)
    if wf is None or wf.deleted_at is not None:
        raise HTTPException(404, "Workflow not found")
    try:
        run = WorkflowEngine(db).start_run(wf, body.input, user)
    except EngineError as exc:
        raise HTTPException(400, str(exc))
    db.commit()
    return run_detail(db, run, user)


@router.get("/runs", response_model=list[RunSummary])
def list_runs(workflow_id: int | None = None, status: str | None = None, mine: bool = False, limit: int = 100,
              db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(WorkflowRun).order_by(WorkflowRun.id.desc()).limit(max(1, min(limit, 500)))
    # Requesters work from their own tickets only; everyone else can ask for just theirs.
    if mine or user.role == "requester":
        q = q.where(WorkflowRun.started_by_id == user.id)
    if workflow_id:
        q = q.where(WorkflowRun.workflow_id == workflow_id)
    if status:
        q = q.where(WorkflowRun.status == status)
    return [run_summary(r) for r in db.scalars(q)]


@router.get("/runs/{run_id}", response_model=RunDetail)
def get_run(run_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    run = db.get(WorkflowRun, run_id)
    if run is None:
        raise HTTPException(404, "Run not found")
    if user.role == "requester" and run.started_by_id != user.id:
        # A requester may also open a run they are asked to act on (an approval or form in their queue).
        assigned = db.scalars(select(Task).where(Task.run_id == run.id)).all()
        if not any(is_assignee(t, user) for t in assigned):
            raise HTTPException(403, "You can only open your own tickets")
    return run_detail(db, run, user)


@router.post("/runs/{run_id}/cancel", response_model=RunDetail)
def cancel_run(run_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    run = db.scalar(select(WorkflowRun).where(WorkflowRun.id == run_id).with_for_update())
    if run is None:
        raise HTTPException(404, "Run not found")
    if user.role != "admin" and run.started_by_id != user.id:
        raise HTTPException(403, "Only the initiator or an admin can cancel a run")
    try:
        WorkflowEngine(db).cancel_run(run)
    except EngineError as exc:
        raise HTTPException(400, str(exc))
    db.commit()
    return run_detail(db, run, user)


@router.get("/tasks", response_model=list[TaskOut])
def list_tasks(status: str = "pending", mine: bool = True, db: Session = Depends(get_db),
               user: User = Depends(current_user)):
    q = select(Task).order_by(Task.id.desc()).limit(200)
    if status != "all":
        q = q.where(Task.status == status)
    if mine or user.role == "requester":
        # Same rule as engine.is_assignee, expressed in SQL so the limit applies after filtering.
        q = q.where(or_(
            Task.assignee_user_id == user.id,
            (Task.assignee_user_id.is_(None)) & (Task.assignee_role == user.role),
            (Task.assignee_user_id.is_(None)) & (Task.assignee_role.is_(None)) & (Task.assignee_email == user.email),
        ))
    tasks = list(db.scalars(q))
    return [task_out(t, user) for t in tasks]


@router.post("/tasks/{task_id}/complete", response_model=RunDetail)
def complete_task(task_id: int, body: TaskComplete, db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        WorkflowEngine(db).complete_task(task_id, user, decision=body.decision, values=body.values, comment=body.comment)
    except EngineError as exc:
        db.rollback()
        raise HTTPException(400, str(exc))
    db.commit()
    task = db.get(Task, task_id)
    return run_detail(db, task.run, user)
