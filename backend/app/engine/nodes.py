"""Node handlers: one class per node type, registered in ``HANDLERS``.

To add a node type: subclass ``NodeHandler``, set ``type`` and ``branches``, implement
``execute`` (and ``resume`` if it can pause), optionally ``validate_config``, then decorate it with
``@register``. The engine and validator need no changes.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any, ClassVar, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.connectors import ConnectorContext, ConnectorError, get_connector
from app.connectors.mock_store import MockStore
from app.engine.expressions import OPERATORS, compare, render
from app.engine.graph import DEFAULT_HANDLE, node_config, node_label
from app.models import RunStep, Task, User, Workflow, WorkflowRun, WorkflowVersion, utcnow

if TYPE_CHECKING:
    from app.engine.engine import WorkflowEngine


@dataclass
class NodeResult:
    status: Literal["completed", "waiting", "failed"]
    output: dict[str, Any] = field(default_factory=dict)
    input: dict[str, Any] | None = None
    branch: str = DEFAULT_HANDLE
    error: str | None = None
    wake_at: datetime | None = None

    @classmethod
    def completed(cls, output: dict[str, Any] | None = None, *, branch: str = DEFAULT_HANDLE,
                  input: dict[str, Any] | None = None) -> "NodeResult":
        return cls("completed", output or {}, input=input, branch=branch)

    @classmethod
    def waiting(cls, *, input: dict[str, Any] | None = None, wake_at: datetime | None = None) -> "NodeResult":
        return cls("waiting", input=input, wake_at=wake_at)

    @classmethod
    def failed(cls, error: str, *, input: dict[str, Any] | None = None) -> "NodeResult":
        return cls("failed", input=input, error=error)


@dataclass
class ExecContext:
    db: Session
    engine: "WorkflowEngine"
    run: WorkflowRun
    step: RunStep
    node: dict[str, Any]

    @property
    def config(self) -> dict[str, Any]:
        return node_config(self.node)

    @property
    def context(self) -> dict[str, Any]:
        return self.run.context

    def render(self, value: Any) -> Any:
        return render(value, self.run.context)


@dataclass
class ValidationContext:
    db: Session | None = None
    workflow_id: int | None = None


class NodeHandler:
    type: ClassVar[str]
    # Outgoing handles that must each be wired to exactly one edge. () means terminal.
    branches: ClassVar[tuple[str, ...]] = (DEFAULT_HANDLE,)

    def validate_config(self, node: dict[str, Any], vctx: ValidationContext) -> list[str]:
        return []

    def execute(self, ctx: ExecContext) -> NodeResult:
        raise NotImplementedError

    def resume(self, ctx: ExecContext, payload: dict[str, Any]) -> NodeResult:
        raise RuntimeError(f"Node type '{self.type}' cannot be resumed")


HANDLERS: dict[str, NodeHandler] = {}


def register(cls: type[NodeHandler]) -> type[NodeHandler]:
    HANDLERS[cls.type] = cls()
    return cls


# ---- helpers ------------------------------------------------------------------------------------
def validate_fields(fields: list[dict[str, Any]], values: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Check required fields and coerce numbers. Returns (clean values, errors)."""
    clean, errors = dict(values), []
    for f in fields or []:
        name = f.get("name")
        value = values.get(name)
        if f.get("required") and value in (None, ""):
            errors.append(f"'{f.get('label') or name}' is required")
            continue
        if f.get("type") == "number" and value not in (None, ""):
            try:
                clean[name] = float(value) if not isinstance(value, (int, float)) else value
            except (TypeError, ValueError):
                errors.append(f"'{f.get('label') or name}' must be a number")
    return clean, errors


def _fields_errors(fields: Any) -> list[str]:
    if fields is None:
        return []
    if not isinstance(fields, list):
        return ["fields must be a list"]
    errors, seen = [], set()
    for f in fields:
        name = (f or {}).get("name")
        if not name:
            errors.append("every form field needs a name")
        elif name in seen:
            errors.append(f"duplicate field name '{name}'")
        seen.add(name)
    return errors


def resolve_assignee(db: Session, config: dict[str, Any], context: dict[str, Any]) -> dict[str, Any]:
    """Returns {user_id, role, email} for a task, or raises ValueError."""
    kind = config.get("assignee_type", "user")
    if kind == "user":
        user = db.get(User, int(config.get("assignee_user_id") or 0))
        if not user:
            raise ValueError("Assigned user not found")
        return {"user_id": user.id, "role": None, "email": user.email}
    if kind == "role":
        role = config.get("assignee_role")
        if not role:
            raise ValueError("No role configured")
        return {"user_id": None, "role": role, "email": None}
    if kind == "initiator_manager":
        email = (context.get("initiator") or {}).get("manager_email")
        source = "the initiator has no manager"
    elif kind == "expression":
        email = render(config.get("assignee_expression", ""), context)
        source = f"{config.get('assignee_expression')} is empty"
    else:
        raise ValueError(f"Unknown assignee type '{kind}'")
    if not email:
        raise ValueError(f"No one to assign this to: {source}")
    user = db.scalar(select(User).where(User.email == str(email).lower()))
    return {"user_id": user.id if user else None, "role": None, "email": str(email).lower()}


def _assignee_config_errors(config: dict[str, Any]) -> list[str]:
    kind = config.get("assignee_type", "user")
    if kind == "user" and not config.get("assignee_user_id"):
        return ["choose an assignee"]
    if kind == "role" and not config.get("assignee_role"):
        return ["choose an assignee role"]
    if kind == "expression" and not config.get("assignee_expression"):
        return ["enter an assignee expression"]
    if kind not in ("user", "role", "initiator_manager", "expression"):
        return [f"unknown assignee type '{kind}'"]
    return []


def _create_task(ctx: ExecContext, kind: str, fields: list | None = None) -> NodeResult:
    cfg = ctx.config
    try:
        assignee = resolve_assignee(ctx.db, cfg, ctx.context)
    except ValueError as exc:
        return NodeResult.failed(str(exc))
    title = ctx.render(cfg.get("title") or node_label(ctx.node))
    instructions = ctx.render(cfg.get("instructions") or "")
    task = Task(run_id=ctx.run.id, step_id=ctx.step.id, node_id=ctx.node["id"], kind=kind, title=str(title),
                instructions=str(instructions) or None, assignee_user_id=assignee["user_id"],
                assignee_role=assignee["role"], assignee_email=assignee["email"], fields=fields)
    ctx.db.add(task)
    ctx.db.flush()
    return NodeResult.waiting(input={"task_id": task.id, "title": task.title, "assignee": assignee})


# ---- node types ---------------------------------------------------------------------------------
@register
class TriggerNode(NodeHandler):
    """Entry point. config: {trigger_type: manual|form, fields: [...]}; the run input is its output."""

    type = "trigger"

    def validate_config(self, node, vctx):
        cfg = node_config(node)
        errors = _fields_errors(cfg.get("fields"))
        if cfg.get("trigger_type", "manual") not in ("manual", "form"):
            errors.append("trigger type must be manual or form")
        return errors

    def execute(self, ctx):
        return NodeResult.completed(dict(ctx.context.get("input") or {}), input={"trigger_type": ctx.config.get("trigger_type", "manual")})


@register
class FormInputNode(NodeHandler):
    """Pauses for a person to fill in fields. config: {title, instructions, fields, assignee_*}."""

    type = "form_input"

    def validate_config(self, node, vctx):
        cfg = node_config(node)
        errors = _fields_errors(cfg.get("fields")) + _assignee_config_errors(cfg)
        if not cfg.get("fields"):
            errors.append("add at least one field")
        return errors

    def execute(self, ctx):
        return _create_task(ctx, "form", fields=ctx.config.get("fields") or [])

    def resume(self, ctx, payload):
        values, errors = validate_fields(ctx.config.get("fields") or [], payload.get("values") or {})
        if errors:
            raise ValueError("; ".join(errors))  # surfaced to the API caller; task stays pending
        return NodeResult.completed({**values, "submitted_by": payload.get("user_email")})


@register
class ApprovalNode(NodeHandler):
    """Pauses until the assignee approves or rejects. Branches: approved / rejected."""

    type = "approval"
    branches = ("approved", "rejected")

    def validate_config(self, node, vctx):
        return _assignee_config_errors(node_config(node))

    def execute(self, ctx):
        return _create_task(ctx, "approval")

    def resume(self, ctx, payload):
        decision = payload.get("decision")
        if decision not in ("approved", "rejected"):
            raise ValueError("decision must be 'approved' or 'rejected'")
        return NodeResult.completed(
            {"decision": decision, "comment": payload.get("comment"), "decided_by": payload.get("user_email"),
             "decided_at": utcnow().isoformat()},
            branch=decision,
        )


@register
class ConditionNode(NodeHandler):
    """If/else. config: {match: all|any, rules: [{left, op, right}]}. Branches: true / false."""

    type = "condition"
    branches = ("true", "false")

    def validate_config(self, node, vctx):
        rules = node_config(node).get("rules") or []
        if not rules:
            return ["add at least one rule"]
        errors = []
        for i, r in enumerate(rules, 1):
            if not r.get("left"):
                errors.append(f"rule {i}: choose a field")
            if r.get("op") not in OPERATORS:
                errors.append(f"rule {i}: unknown operator '{r.get('op')}'")
        return errors

    def execute(self, ctx):
        cfg = ctx.config
        evaluated = []
        for r in cfg.get("rules") or []:
            left, right = ctx.render(r.get("left")), ctx.render(r.get("right"))
            evaluated.append({"left": left, "op": r.get("op"), "right": right, "result": compare(left, r.get("op"), right)})
        results = [e["result"] for e in evaluated]
        outcome = any(results) if cfg.get("match") == "any" else all(results)
        branch = "true" if outcome else "false"
        return NodeResult.completed({"result": outcome}, branch=branch, input={"match": cfg.get("match", "all"), "rules": evaluated})


@register
class ConnectorActionNode(NodeHandler):
    """Calls a connector action. config: {connector, action, inputs: {field: template}}."""

    type = "connector_action"

    def validate_config(self, node, vctx):
        cfg = node_config(node)
        try:
            connector = get_connector(cfg.get("connector") or "")
        except ConnectorError:
            return ["choose a connector"]
        actions = connector.actions()
        if cfg.get("action") not in actions:
            return ["choose an action"]
        schema = actions[cfg["action"]][1].input_model.model_json_schema()
        inputs = cfg.get("inputs") or {}
        missing = [f for f in schema.get("required", []) if inputs.get(f) in (None, "")]
        return [f"map required input '{f}'" for f in missing]

    def execute(self, ctx):
        cfg = ctx.config
        payload = {k: v for k, v in ctx.render(cfg.get("inputs") or {}).items() if v not in (None, "")}
        step_input = {"connector": cfg.get("connector"), "action": cfg.get("action"), "payload": payload}
        try:
            connector = get_connector(cfg.get("connector") or "")
            output = connector.execute(cfg.get("action") or "", payload, ConnectorContext(db=ctx.db, run_id=ctx.run.id))
        except ConnectorError as exc:
            return NodeResult.failed(str(exc), input=step_input)
        return NodeResult.completed(output, input=step_input)


@register
class NotificationNode(NodeHandler):
    """Mock email: written to the outbox (mock_records system=email). config: {to, subject, body}."""

    type = "notification"

    def validate_config(self, node, vctx):
        cfg = node_config(node)
        return [f"enter {f}" for f in ("to", "subject") if not cfg.get(f)]

    def execute(self, ctx):
        cfg = ctx.config
        to = [t.strip() for t in str(ctx.render(cfg.get("to") or "")).split(",") if t.strip()]
        if not to:
            return NodeResult.failed("Notification has no recipients after rendering")
        message = {"to": to, "subject": str(ctx.render(cfg.get("subject") or "")),
                   "body": str(ctx.render(cfg.get("body") or ""))}
        store = MockStore(ctx.db, "email")
        message_id = f"MSG-{store.next_number('message', 1001):06d}"
        store.put("message", message_id, {**message, "message_id": message_id, "sent_at": utcnow().isoformat(),
                                          "workflow": ctx.run.workflow.name if ctx.run.workflow else None},
                  run_id=ctx.run.id)
        return NodeResult.completed({"message_id": message_id, "to": to}, input=message)


@register
class DelayNode(NodeHandler):
    """Waits a fixed time; the background scheduler resumes the run. config: {seconds}."""

    type = "delay"

    MAX_SECONDS = 10 * 365 * 24 * 3600

    def validate_config(self, node, vctx):
        try:
            seconds = float(node_config(node).get("seconds", 0))
        except (TypeError, ValueError):
            seconds = float("nan")
        if not (math.isfinite(seconds) and 0 < seconds <= self.MAX_SECONDS):
            return ["delay must be between 1 second and 10 years"]
        return []

    def execute(self, ctx):
        seconds = float(ctx.config.get("seconds", 0))
        wake_at = utcnow() + timedelta(seconds=seconds)
        return NodeResult.waiting(input={"seconds": seconds, "resume_at": wake_at.isoformat()}, wake_at=wake_at)

    def resume(self, ctx, payload):
        return NodeResult.completed({"waited_seconds": float(ctx.config.get("seconds", 0)), "resumed_at": utcnow().isoformat()})


@register
class SubWorkflowNode(NodeHandler):
    """Starts another workflow and waits for it. config: {workflow_id, inputs: {field: template}}."""

    type = "subworkflow"

    MAX_DEPTH = 5

    def validate_config(self, node, vctx):
        try:
            wf_id = int(node_config(node).get("workflow_id") or 0)
        except (TypeError, ValueError):
            return ["choose a workflow to run"]
        if not wf_id:
            return ["choose a workflow to run"]
        if vctx.workflow_id is not None and wf_id == vctx.workflow_id:
            return ["a workflow cannot call itself"]
        if vctx.db is not None:
            wf = vctx.db.get(Workflow, wf_id)
            if wf is None or wf.deleted_at is not None:
                return ["the selected workflow no longer exists"]
            if vctx.workflow_id is not None and self._calls_back(vctx.db, wf_id, vctx.workflow_id):
                return [f"'{wf.name}' (directly or indirectly) calls this workflow, which would loop forever"]
        return []

    @staticmethod
    def _calls_back(db: Session, start: int, target: int) -> bool:
        """Does ``start``'s current version reach ``target`` through sub-workflow nodes?"""
        seen, stack = set(), [start]
        while stack:
            wf_id = stack.pop()
            if wf_id == target:
                return True
            if wf_id in seen:
                continue
            seen.add(wf_id)
            wf = db.get(Workflow, wf_id)
            if wf is None:
                continue
            version = db.scalar(select(WorkflowVersion).where(
                WorkflowVersion.workflow_id == wf_id, WorkflowVersion.version == wf.current_version))
            for n in (version.definition.get("nodes", []) if version else []):
                if isinstance(n, dict) and n.get("type") == "subworkflow":
                    try:
                        stack.append(int(node_config(n).get("workflow_id") or 0))
                    except (TypeError, ValueError):
                        pass
        return False

    def execute(self, ctx):
        cfg = ctx.config
        child_input = ctx.render(cfg.get("inputs") or {})
        workflow = ctx.db.get(Workflow, int(cfg.get("workflow_id") or 0))
        if workflow is None or workflow.deleted_at is not None:
            return NodeResult.failed("Sub-workflow not found", input={"inputs": child_input})
        # Belt and braces next to validation: workflows saved before a cycle existed can still nest.
        depth, parent = 0, ctx.run
        while parent.parent_run_id is not None:
            depth += 1
            parent = ctx.db.get(WorkflowRun, parent.parent_run_id)
        if depth >= self.MAX_DEPTH:
            return NodeResult.failed(f"Sub-workflows nested more than {self.MAX_DEPTH} deep", input={"inputs": child_input})
        from app.engine.engine import EngineError

        try:
            child = ctx.engine.start_run(workflow, child_input, ctx.run.started_by, parent_step=ctx.step)
        except EngineError as exc:  # e.g. the child's required trigger fields are missing
            return NodeResult.failed(f"Could not start sub-workflow: {exc}", input={"inputs": child_input})
        step_input = {"workflow_id": workflow.id, "workflow": workflow.name, "child_run_id": child.id, "inputs": child_input}
        if child.status in ("completed", "failed", "cancelled"):
            # The child finished synchronously (no human steps), so no need to pause.
            result = self.resume(ctx, ctx.engine.child_summary(child))
            result.input = step_input
            return result
        return NodeResult.waiting(input=step_input)

    def resume(self, ctx, payload):
        if payload.get("status") != "completed":
            return NodeResult.failed(f"Sub-workflow run #{payload.get('child_run_id')} {payload.get('status')}: {payload.get('error') or ''}".strip())
        return NodeResult.completed(payload)


@register
class EndNode(NodeHandler):
    """Terminal node; config.outcome becomes the run's outcome (e.g. approved, rejected)."""

    type = "end"
    branches = ()

    def execute(self, ctx):
        return NodeResult.completed({"outcome": ctx.config.get("outcome") or "completed"})
