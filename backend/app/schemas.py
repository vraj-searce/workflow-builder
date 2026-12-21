from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(ORM):
    id: int
    name: str
    email: str
    role: str
    title: str | None
    department: str | None
    manager_id: int | None


class WorkflowIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    definition: dict[str, Any]
    note: str | None = None


class WorkflowSummary(ORM):
    id: int
    name: str
    description: str | None
    current_version: int
    created_at: datetime
    updated_at: datetime


class WorkflowOut(WorkflowSummary):
    definition: dict[str, Any]


class VersionOut(ORM):
    id: int
    version: int
    note: str | None
    created_at: datetime
    created_by_id: int | None


class VersionDetail(VersionOut):
    definition: dict[str, Any]


class ValidateIn(BaseModel):
    definition: dict[str, Any]
    workflow_id: int | None = None


class RunIn(BaseModel):
    workflow_id: int
    input: dict[str, Any] = {}


class StepOut(ORM):
    id: int
    seq: int
    node_id: str
    node_type: str
    node_label: str | None
    status: str
    input: dict[str, Any] | None
    output: dict[str, Any] | None
    branch: str | None
    error: str | None
    started_at: datetime
    finished_at: datetime | None


class RunSummary(ORM):
    id: int
    workflow_id: int
    workflow_name: str
    version: int
    status: str
    outcome: str | None
    current_node_id: str | None
    started_by: UserOut | None
    started_at: datetime
    finished_at: datetime | None
    parent_run_id: int | None
    error: str | None
    # What the requester submitted, and the label of the step the run is on, from the revision it runs.
    input: dict[str, Any] | None = None
    current_step: str | None = None


class TaskOut(ORM):
    id: int
    run_id: int
    node_id: str
    kind: str
    title: str
    instructions: str | None
    assignee_user_id: int | None
    assignee_role: str | None
    assignee_email: str | None
    fields: list[dict[str, Any]] | None
    status: str
    decision: str | None
    comment: str | None
    response: dict[str, Any] | None
    completed_by_id: int | None
    created_at: datetime
    completed_at: datetime | None
    workflow_name: str | None = None
    run_input: dict[str, Any] | None = None
    can_act: bool = False


class RunDetail(RunSummary):
    context: dict[str, Any]
    definition: dict[str, Any]
    steps: list[StepOut]
    tasks: list[TaskOut]
    children: list[RunSummary]


class TaskComplete(BaseModel):
    decision: str | None = None
    values: dict[str, Any] | None = None
    comment: str | None = None


class MockRecordOut(ORM):
    id: int
    system: str
    entity: str
    external_id: str
    data: dict[str, Any]
    run_id: int | None
    created_at: datetime
    updated_at: datetime
