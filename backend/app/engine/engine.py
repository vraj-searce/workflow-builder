"""The workflow engine.

Runs execute synchronously inside the caller's transaction: ``start_run`` walks the graph from the
Trigger until the run pauses (approval, form, delay, sub-workflow) or finishes. Pauses persist a
``waiting`` step; ``complete_task`` / ``resume_due_runs`` / a child run finishing pick it back up.
All state lives in Postgres, so the API process can restart between steps.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.engine.graph import Graph, node_label
from app.engine.nodes import HANDLERS, ExecContext, NodeResult, validate_fields
from app.engine.validation import trigger_fields
from app.models import RunStep, Task, User, Workflow, WorkflowRun, WorkflowVersion, utcnow

TERMINAL = ("completed", "failed", "cancelled")
MAX_STEPS_PER_ADVANCE = 500


class EngineError(Exception):
    """A request the engine refuses (bad input, wrong state, not allowed)."""


class WorkflowEngine:
    def __init__(self, db: Session):
        self.db = db

    # ---- starting -------------------------------------------------------------------------------
    def start_run(self, workflow: Workflow, input: dict[str, Any] | None, user: User | None, *,
                  parent_step: RunStep | None = None) -> WorkflowRun:
        version = self.db.scalar(select(WorkflowVersion).where(
            WorkflowVersion.workflow_id == workflow.id, WorkflowVersion.version == workflow.current_version))
        if version is None:
            raise EngineError(f"Workflow {workflow.id} has no saved version")
        graph = Graph(version.definition)
        triggers = graph.triggers()
        if len(triggers) != 1:
            raise EngineError("Workflow must have exactly one trigger")

        clean_input, errors = validate_fields(trigger_fields(version.definition), input or {})
        if errors:
            raise EngineError("; ".join(errors))

        run = WorkflowRun(workflow_id=workflow.id, workflow_version_id=version.id, status="running",
                          started_by_id=user.id if user else None,
                          parent_run_id=parent_step.run_id if parent_step else None,
                          parent_step_id=parent_step.id if parent_step else None,
                          context={"input": clean_input, "nodes": {}, "initiator": _user_info(user)})
        run.workflow, run.version, run.started_by = workflow, version, user
        self.db.add(run)
        self.db.flush()
        run.context["run"] = {"id": run.id, "workflow": workflow.name, "version": version.version}
        flag_modified(run, "context")
        self._advance(run, triggers[0]["id"])
        return run

    # ---- human tasks ----------------------------------------------------------------------------
    def complete_task(self, task_id: int, user: User, *, decision: str | None = None,
                      values: dict[str, Any] | None = None, comment: str | None = None) -> WorkflowRun:
        # Lock order is always run, then task (cancel does the same), so the two can't deadlock.
        task = self.db.get(Task, task_id)
        if task is None:
            raise EngineError("Task not found")
        self.db.scalar(select(WorkflowRun).where(WorkflowRun.id == task.run_id).with_for_update())
        task = self.db.scalar(select(Task).where(Task.id == task_id).with_for_update()
                              .execution_options(populate_existing=True))
        if task.status != "pending":
            raise EngineError(f"Task is already {task.status}")
        if not can_act_on(task, user):
            raise EngineError("You are not the assignee of this task")
        payload = {"decision": decision, "values": values or {}, "comment": comment, "user_email": user.email}
        run = self._resume(task.step_id, payload)  # raises before any change if the payload is invalid
        task.status, task.decision, task.comment = "completed", decision, comment
        task.response = values or None
        task.completed_by_id, task.completed_at = user.id, utcnow()
        self.db.flush()
        return run

    # ---- delays ---------------------------------------------------------------------------------
    def next_due_run_id(self, now: datetime | None = None) -> int | None:
        return self.db.scalar(
            select(WorkflowRun.id)
            .where(WorkflowRun.status == "waiting", WorkflowRun.wake_at.is_not(None), WorkflowRun.wake_at <= (now or utcnow()))
            .order_by(WorkflowRun.wake_at).limit(1))

    def resume_delayed_run(self, run_id: int, now: datetime | None = None) -> bool:
        """Resume one due run. The scheduler commits after each call, so one bad run can't hold up the rest."""
        run = self.db.scalar(select(WorkflowRun).where(WorkflowRun.id == run_id).with_for_update(skip_locked=True))
        if run is None or run.status != "waiting" or run.wake_at is None or _aware(run.wake_at) > (now or utcnow()):
            return False  # locked by another worker, or already resumed
        step = self._waiting_step(run)
        if step is None:
            run.wake_at = None
            return False
        self._resume(step.id, {})
        return True

    def fail_run(self, run_id: int, error: str) -> None:
        run = self.db.get(WorkflowRun, run_id)
        if run is not None and run.status not in TERMINAL:
            self._finish(run, "failed", error=error)

    def resume_due_runs(self, now: datetime | None = None) -> list[int]:
        """Convenience for tests and single-transaction callers."""
        resumed: list[int] = []
        while (run_id := self.next_due_run_id(now)) is not None and run_id not in resumed:
            self.resume_delayed_run(run_id, now)
            resumed.append(run_id)
        return resumed

    # ---- cancel ---------------------------------------------------------------------------------
    def cancel_run(self, run: WorkflowRun, *, _from_parent: bool = False) -> None:
        if run.status in TERMINAL:
            raise EngineError(f"Run is already {run.status}")
        for task in self.db.scalars(select(Task).where(Task.run_id == run.id, Task.status == "pending")):
            task.status = "cancelled"
        step = self._waiting_step(run)
        if step is not None:
            step.status, step.finished_at, step.error = "failed", utcnow(), "Cancelled"
        for child in self.db.scalars(select(WorkflowRun).where(WorkflowRun.parent_run_id == run.id)):
            if child.status not in TERMINAL:
                self.cancel_run(child, _from_parent=True)
        # Cancelling a child directly fails the parent's Sub-workflow step instead of stranding it.
        self._finish(run, "cancelled", error="Cancelled by user", notify_parent=not _from_parent)

    # ---- internals ------------------------------------------------------------------------------
    def child_summary(self, child: WorkflowRun) -> dict[str, Any]:
        return {"child_run_id": child.id, "status": child.status, "outcome": child.outcome,
                "error": child.error, "output": child.context.get("nodes", {})}

    def _resume(self, step_id: int, payload: dict[str, Any]) -> WorkflowRun:
        step = self.db.get(RunStep, step_id)
        run = self.db.scalar(select(WorkflowRun).where(WorkflowRun.id == step.run_id).with_for_update())
        if run.status != "waiting" or step.status != "waiting":
            raise EngineError("This step is no longer waiting")
        graph = Graph(run.version.definition)
        node = graph.node(step.node_id)
        ctx = ExecContext(self.db, self, run, step, node)
        try:
            result = HANDLERS[node["type"]].resume(ctx, payload)
        except ValueError as exc:
            raise EngineError(str(exc)) from exc
        run.status, run.wake_at = "running", None
        next_id = self._apply(run, step, graph, node, result)
        if next_id:
            self._advance(run, next_id)
        return run

    def _advance(self, run: WorkflowRun, node_id: str) -> None:
        graph = Graph(run.version.definition)
        for _ in range(MAX_STEPS_PER_ADVANCE):
            node = graph.node(node_id)
            run.current_node_id = node_id
            step = RunStep(run_id=run.id, seq=len(run.steps) + 1, node_id=node_id, node_type=node["type"],
                           node_label=node_label(node), status="running")
            run.steps.append(step)
            self.db.flush()
            ctx = ExecContext(self.db, self, run, step, node)
            try:
                result = HANDLERS[node["type"]].execute(ctx)
            except Exception as exc:  # a bug in a handler must fail the run, not the request
                result = NodeResult.failed(f"{type(exc).__name__}: {exc}")
            next_id = self._apply(run, step, graph, node, result)
            if next_id is None:
                return
            node_id = next_id
        self._finish(run, "failed", error="Step limit exceeded")

    def _apply(self, run: WorkflowRun, step: RunStep, graph: Graph, node: dict[str, Any],
               result: NodeResult) -> str | None:
        """Persist a node result; return the next node id, or None if the run paused or ended."""
        if result.input is not None:
            step.input = result.input
        if result.status == "waiting":
            step.status = "waiting"
            run.status, run.wake_at = "waiting", result.wake_at
            return None

        step.finished_at = utcnow()
        if result.status == "failed":
            step.status, step.error = "failed", result.error
            self._finish(run, "failed", error=f"{node_label(node)}: {result.error}")
            return None

        step.status, step.output, step.branch = "completed", result.output, result.branch
        run.context.setdefault("nodes", {})[node["id"]] = result.output
        flag_modified(run, "context")
        if node["type"] == "end":
            self._finish(run, "completed", outcome=result.output.get("outcome"))
            return None
        next_id = graph.next_node(node["id"], result.branch)
        if next_id is None:
            self._finish(run, "failed", error=f"{node_label(node)}: no path for '{result.branch}'")
        return next_id

    def _finish(self, run: WorkflowRun, status: str, *, outcome: str | None = None, error: str | None = None,
                notify_parent: bool = True) -> None:
        run.status, run.outcome, run.error = status, outcome, error
        run.finished_at, run.wake_at = utcnow(), None
        self.db.flush()
        if notify_parent and run.parent_step_id:
            parent_step = self.db.get(RunStep, run.parent_step_id)
            # Still "running" when the child finished synchronously; the node handles that itself.
            if parent_step is not None and parent_step.status == "waiting":
                self._resume(parent_step.id, self.child_summary(run))

    def _waiting_step(self, run: WorkflowRun) -> RunStep | None:
        return self.db.scalar(select(RunStep).where(RunStep.run_id == run.id, RunStep.status == "waiting")
                              .order_by(RunStep.seq.desc()))


def can_act_on(task: Task, user: User) -> bool:
    """Admins can act on any task (useful for demos and unblocking stuck runs)."""
    return user.role == "admin" or is_assignee(task, user)


def is_assignee(task: Task, user: User) -> bool:
    if task.assignee_user_id is not None:
        return task.assignee_user_id == user.id
    if task.assignee_role is not None:
        return user.role == task.assignee_role
    return task.assignee_email is not None and task.assignee_email == user.email


def _aware(dt: datetime) -> datetime:
    # SQLite hands back naive datetimes; everything is stored in UTC.
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _user_info(user: User | None) -> dict[str, Any]:
    if user is None:
        return {}
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role,
            "department": user.department, "manager_email": user.manager.email if user.manager else None}
