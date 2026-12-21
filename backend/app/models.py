"""Database models.

Workflows are versioned: every save writes an immutable ``WorkflowVersion`` row holding the
JSON definition, and runs pin the exact version they were started from.
"""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base, JSONType


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    role: Mapped[str] = mapped_column(String(20))  # requester | approver | admin
    title: Mapped[str | None] = mapped_column(String(120))
    department: Mapped[str | None] = mapped_column(String(120))
    manager_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))

    manager: Mapped["User | None"] = relationship(remote_side=[id])


class Workflow(Base):
    __tablename__ = "workflows"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    current_version: Mapped[int] = mapped_column(Integer, default=1)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Soft delete keeps run history (which references versions) intact.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    versions: Mapped[list["WorkflowVersion"]] = relationship(
        back_populates="workflow", order_by="WorkflowVersion.version"
    )


class WorkflowVersion(Base):
    __tablename__ = "workflow_versions"
    __table_args__ = (UniqueConstraint("workflow_id", "version"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    workflow_id: Mapped[int] = mapped_column(ForeignKey("workflows.id"))
    version: Mapped[int] = mapped_column(Integer)
    definition: Mapped[dict[str, Any]] = mapped_column(JSONType)
    note: Mapped[str | None] = mapped_column(String(500))
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    workflow: Mapped[Workflow] = relationship(back_populates="versions")


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"
    __table_args__ = (Index("ix_runs_status_wake", "status", "wake_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    workflow_id: Mapped[int] = mapped_column(ForeignKey("workflows.id"))
    workflow_version_id: Mapped[int] = mapped_column(ForeignKey("workflow_versions.id"))
    # running | waiting | completed | failed | cancelled
    status: Mapped[str] = mapped_column(String(20), default="running")
    # Business outcome set by the End node, e.g. "approved", "rejected".
    outcome: Mapped[str | None] = mapped_column(String(100))
    current_node_id: Mapped[str | None] = mapped_column(String(100))
    # {"input": {...}, "nodes": {node_id: output}, "initiator": {...}, "run": {...}}
    context: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    error: Mapped[str | None] = mapped_column(Text)
    started_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Set while a Delay node is waiting; the scheduler resumes the run once it passes.
    wake_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Sub-workflow support: the parent run and the step waiting on this run.
    parent_run_id: Mapped[int | None] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    parent_step_id: Mapped[int | None] = mapped_column(ForeignKey("run_steps.id", use_alter=True, name="fk_workflow_runs_parent_step_id"))

    workflow: Mapped[Workflow] = relationship()
    version: Mapped[WorkflowVersion] = relationship()
    started_by: Mapped[User | None] = relationship()
    steps: Mapped[list["RunStep"]] = relationship(
        back_populates="run", order_by="RunStep.seq", foreign_keys="RunStep.run_id"
    )


class RunStep(Base):
    __tablename__ = "run_steps"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    node_id: Mapped[str] = mapped_column(String(100))
    node_type: Mapped[str] = mapped_column(String(50))
    node_label: Mapped[str | None] = mapped_column(String(200))
    # running | waiting | completed | failed
    status: Mapped[str] = mapped_column(String(20))
    input: Mapped[dict[str, Any] | None] = mapped_column(JSONType)
    output: Mapped[dict[str, Any] | None] = mapped_column(JSONType)
    branch: Mapped[str | None] = mapped_column(String(50))
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    run: Mapped[WorkflowRun] = relationship(back_populates="steps", foreign_keys=[run_id])


class Task(Base):
    """A human task that pauses a run: an approval decision or a form to fill in."""

    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    step_id: Mapped[int] = mapped_column(ForeignKey("run_steps.id"))
    node_id: Mapped[str] = mapped_column(String(100))
    kind: Mapped[str] = mapped_column(String(20))  # approval | form
    title: Mapped[str] = mapped_column(String(300))
    instructions: Mapped[str | None] = mapped_column(Text)
    # Who may act: a specific user, any user holding a role, or an email with no matching user.
    assignee_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    assignee_role: Mapped[str | None] = mapped_column(String(20))
    assignee_email: Mapped[str | None] = mapped_column(String(255))
    fields: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONType)  # form tasks
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | completed | cancelled
    decision: Mapped[str | None] = mapped_column(String(20))  # approved | rejected
    comment: Mapped[str | None] = mapped_column(Text)
    response: Mapped[dict[str, Any] | None] = mapped_column(JSONType)
    completed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    run: Mapped[WorkflowRun] = relationship()
    assignee_user: Mapped[User | None] = relationship(foreign_keys=[assignee_user_id])
    completed_by: Mapped[User | None] = relationship(foreign_keys=[completed_by_id])


class MockRecord(Base):
    """Storage for the mock connectors (SAP, Zoho, email outbox).

    One generic table keeps the mocks cheap; real connectors don't use it at all.
    """

    __tablename__ = "mock_records"
    __table_args__ = (
        UniqueConstraint("system", "entity", "external_id"),
        Index("ix_mock_system_entity", "system", "entity"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    system: Mapped[str] = mapped_column(String(50))  # sap_s4 | zoho | email
    entity: Mapped[str] = mapped_column(String(50))  # purchase_order, vendor, message, ...
    external_id: Mapped[str] = mapped_column(String(100))
    data: Mapped[dict[str, Any]] = mapped_column(JSONType)
    run_id: Mapped[int | None] = mapped_column(ForeignKey("workflow_runs.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
