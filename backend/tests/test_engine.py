from datetime import timedelta

import pytest
from sqlalchemy import select

from app.engine.engine import EngineError, WorkflowEngine
from app.models import MockRecord, Task, WorkflowRun, utcnow
from app.seed_data import edge, node
from app.workflow_service import create_workflow, save_version
from tests.conftest import workflow_named


def make(db, nodes, edges, admin, name="Test flow"):
    return create_workflow(db, name=name, description=None, definition={"nodes": nodes, "edges": edges}, user=admin)


def pending_task(db, run: WorkflowRun) -> Task:
    return db.scalar(select(Task).where(Task.run_id == run.id, Task.status == "pending"))


def outbox(db) -> list[MockRecord]:
    return list(db.scalars(select(MockRecord).where(MockRecord.system == "email")))


def approval_flow(db, users):
    return make(db, [
        node("t", "trigger", "Start", 0, 0, trigger_type="manual"),
        node("a", "approval", "Approve", 0, 100, assignee_type="user", assignee_user_id=users["marcus"].id),
        node("yes", "end", "Approved", 0, 200, outcome="approved"),
        node("no", "end", "Rejected", 200, 200, outcome="rejected"),
    ], [edge("t", "a"), edge("a", "yes", "approved"), edge("a", "no", "rejected")], users["alice"])


# ---- basics -------------------------------------------------------------------------------------
def test_linear_flow_runs_to_completion_and_persists_steps(seeded, users):
    wf = make(seeded, [
        node("t", "trigger", "Start", 0, 0, trigger_type="manual"),
        node("n", "notification", "Email", 0, 100, to="{{ initiator.email }}", subject="Hi {{ initiator.name }}"),
        node("e", "end", "Done", 0, 200, outcome="done"),
    ], [edge("t", "n"), edge("n", "e")], users["alice"])

    run = WorkflowEngine(seeded).start_run(wf, {}, users["riya"])

    assert (run.status, run.outcome) == ("completed", "done")
    assert [s.node_id for s in run.steps] == ["t", "n", "e"]
    assert all(s.status == "completed" and s.finished_at for s in run.steps)
    [msg] = outbox(seeded)
    assert msg.data["to"] == ["riya.requester@acme.example"]
    assert msg.data["subject"] == "Hi Riya Requester"


@pytest.mark.parametrize("amount,expected", [(500, "small"), (5000, "large"), ("5000", "large")])
def test_condition_takes_the_matching_branch(seeded, users, amount, expected):
    wf = make(seeded, [
        node("t", "trigger", "Start", 0, 0, trigger_type="form",
             fields=[{"name": "amount", "type": "number", "required": True}]),
        node("c", "condition", "Big?", 0, 100, rules=[{"left": "{{ input.amount }}", "op": "gt", "right": "1000"}]),
        node("big", "end", "Large", 0, 200, outcome="large"),
        node("small", "end", "Small", 200, 200, outcome="small"),
    ], [edge("t", "c"), edge("c", "big", "true"), edge("c", "small", "false")], users["alice"])

    run = WorkflowEngine(seeded).start_run(wf, {"amount": amount}, users["riya"])

    assert run.outcome == expected
    cond_step = run.steps[1]
    assert cond_step.branch == ("true" if expected == "large" else "false")
    assert cond_step.input["rules"][0]["left"] == float(amount)


def test_required_trigger_fields_are_enforced(seeded, users):
    wf = make(seeded, [
        node("t", "trigger", "Start", 0, 0, trigger_type="form",
             fields=[{"name": "amount", "label": "Amount", "type": "number", "required": True}]),
        node("e", "end", "Done", 0, 100),
    ], [edge("t", "e")], users["alice"])
    with pytest.raises(EngineError, match="Amount"):
        WorkflowEngine(seeded).start_run(wf, {}, users["riya"])


# ---- approvals ----------------------------------------------------------------------------------
@pytest.mark.parametrize("decision", ["approved", "rejected"])
def test_approval_pauses_then_resumes_down_the_chosen_branch(seeded, users, decision):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(approval_flow(seeded, users), {}, users["riya"])

    assert run.status == "waiting"
    assert run.steps[-1].node_id == "a" and run.steps[-1].status == "waiting"
    task = pending_task(seeded, run)
    assert task.assignee_user_id == users["marcus"].id
    seeded.commit()

    engine.complete_task(task.id, users["marcus"], decision=decision, comment="ok")

    assert (run.status, run.outcome) == ("completed", decision)
    assert run.steps[1].status == "completed" and run.steps[1].branch == decision
    assert run.steps[1].output["decided_by"] == "marcus.manager@acme.example"
    assert task.status == "completed" and task.decision == decision


def test_only_the_assignee_or_an_admin_can_decide(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(approval_flow(seeded, users), {}, users["riya"])
    task = pending_task(seeded, run)

    with pytest.raises(EngineError, match="not the assignee"):
        engine.complete_task(task.id, users["riya"], decision="approved")
    assert run.status == "waiting"

    engine.complete_task(task.id, users["alice"], decision="approved")
    assert run.status == "completed"


def test_a_task_cannot_be_completed_twice(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(approval_flow(seeded, users), {}, users["riya"])
    task = pending_task(seeded, run)
    engine.complete_task(task.id, users["marcus"], decision="approved")
    with pytest.raises(EngineError, match="already completed"):
        engine.complete_task(task.id, users["marcus"], decision="rejected")
    assert run.outcome == "approved"


def test_invalid_decision_leaves_task_pending(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(approval_flow(seeded, users), {}, users["riya"])
    task = pending_task(seeded, run)
    with pytest.raises(EngineError, match="decision"):
        engine.complete_task(task.id, users["marcus"], decision="maybe")
    assert task.status == "pending" and run.status == "waiting"


# ---- delay, failures, cancel, versions -----------------------------------------------------------
def test_delay_waits_until_due(seeded, users):
    engine = WorkflowEngine(seeded)
    wf = make(seeded, [
        node("t", "trigger", "Start", 0, 0), node("d", "delay", "Wait", 0, 100, seconds=60),
        node("e", "end", "Done", 0, 200),
    ], [edge("t", "d"), edge("d", "e")], users["alice"])
    run = engine.start_run(wf, {}, users["riya"])
    assert run.status == "waiting" and run.wake_at is not None
    seeded.commit()

    assert engine.resume_due_runs(utcnow()) == []
    assert engine.resume_due_runs(utcnow() + timedelta(minutes=2)) == [run.id]
    assert run.status == "completed" and run.wake_at is None


def test_connector_error_fails_the_run_with_the_reason(seeded, users):
    wf = make(seeded, [
        node("t", "trigger", "Start", 0, 0),
        node("b", "connector_action", "Budget", 0, 100, connector="sap_s4", action="check_budget",
             inputs={"cost_center": "CC-9999", "amount": 10}),
        node("e", "end", "Done", 0, 200),
    ], [edge("t", "b"), edge("b", "e")], users["alice"])
    run = WorkflowEngine(seeded).start_run(wf, {}, users["riya"])
    assert run.status == "failed"
    assert "CC-9999" in run.error
    assert run.steps[-1].status == "failed" and run.steps[-1].input["payload"]["cost_center"] == "CC-9999"


def test_cancel_closes_pending_tasks(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(approval_flow(seeded, users), {}, users["riya"])
    task = pending_task(seeded, run)
    engine.cancel_run(run)
    assert run.status == "cancelled" and task.status == "cancelled"
    with pytest.raises(EngineError):
        engine.complete_task(task.id, users["marcus"], decision="approved")


def test_running_instances_keep_their_version(seeded, users):
    engine = WorkflowEngine(seeded)
    wf = approval_flow(seeded, users)
    run = engine.start_run(wf, {}, users["riya"])
    # v2 replaces the approval with a straight line.
    save_version(seeded, wf, user=users["alice"], definition={
        "nodes": [node("t", "trigger", "Start", 0, 0), node("e", "end", "Done", 0, 100, outcome="v2")],
        "edges": [edge("t", "e")]})
    engine.complete_task(pending_task(seeded, run).id, users["marcus"], decision="approved")
    assert run.outcome == "approved" and run.version.version == 1
    assert engine.start_run(wf, {}, users["riya"]).outcome == "v2"


# ---- seeded workflows ---------------------------------------------------------------------------
REQUEST = {"item": "Dell UltraSharp monitors x4", "category": "Hardware", "vendor_name": "Northwind Hardware",
           "cost_center": "CC-1000", "justification": "New team pods"}


def test_procurement_large_amount_needs_manager_and_finance(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(workflow_named(seeded, "IT Procurement"), {**REQUEST, "amount": 12000}, users["riya"])

    mgr_task = pending_task(seeded, run)
    assert mgr_task.assignee_user_id == users["marcus"].id  # defaulted to the initiator's manager
    engine.complete_task(mgr_task.id, users["marcus"], decision="approved")

    fin_task = pending_task(seeded, run)
    assert fin_task.assignee_user_id == users["fiona"].id
    engine.complete_task(fin_task.id, users["fiona"], decision="approved")

    assert (run.status, run.outcome) == ("completed", "ordered")
    po = run.context["nodes"]["create_po"]
    assert po["po_number"].startswith("45") and po["net_value"] == 12000
    assert run.context["nodes"]["zoho_po"]["status"] == "synced"
    assert outbox(seeded)[-1].data["subject"].startswith("Ordered: Dell UltraSharp")


def test_procurement_small_amount_skips_approvals(seeded, users):
    run = WorkflowEngine(seeded).start_run(workflow_named(seeded, "IT Procurement"), {**REQUEST, "amount": 300},
                                           users["riya"])
    assert run.outcome == "ordered"
    assert "manager_approval" not in [s.node_id for s in run.steps]


def test_procurement_manager_rejection(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(workflow_named(seeded, "IT Procurement"), {**REQUEST, "amount": 2000}, users["riya"])
    engine.complete_task(pending_task(seeded, run).id, users["marcus"], decision="rejected", comment="Next quarter")
    assert run.outcome == "rejected"
    assert "Next quarter" in outbox(seeded)[-1].data["body"]


def test_procurement_insufficient_budget(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(workflow_named(seeded, "IT Procurement"),
                           {**REQUEST, "amount": 2000, "cost_center": "CC-4000"}, users["riya"])
    engine.complete_task(pending_task(seeded, run).id, users["marcus"], decision="approved")
    assert run.outcome == "insufficient_budget"
    assert run.context["nodes"]["budget_check"]["available"] == 900


def test_onboarding_runs_procurement_as_a_sub_workflow(seeded, users):
    engine = WorkflowEngine(seeded)
    run = engine.start_run(workflow_named(seeded, "Employee Onboarding"), {
        "first_name": "Sam", "last_name": "Lee", "email": "sam.lee@acme.example", "department": "IT",
        "position": "Data Engineer", "start_date": "2027-01-11", "manager_email": "marcus.manager@acme.example",
        "cost_center": "CC-1000"}, users["hannah"])

    # Manager fills in the equipment form.
    form = pending_task(seeded, run)
    assert form.kind == "form" and form.assignee_user_id == users["marcus"].id
    with pytest.raises(EngineError, match="Laptop"):
        engine.complete_task(form.id, users["marcus"], values={"estimated_cost": 1900})
    engine.complete_task(form.id, users["marcus"], values={
        "laptop_model": "Dell Latitude 7450", "estimated_cost": "1900", "vendor_name": "Northwind Hardware"})

    # Parent waits on a child procurement run, which waits on the manager's approval.
    assert run.status == "waiting" and run.steps[-1].node_id == "procurement"
    child = seeded.scalar(select(WorkflowRun).where(WorkflowRun.parent_run_id == run.id))
    assert child.status == "waiting" and child.context["input"]["amount"] == 1900
    engine.complete_task(pending_task(seeded, child).id, users["marcus"], decision="approved")

    assert child.outcome == "ordered"
    assert run.steps[-2].output["outcome"] == "ordered"  # sub-workflow step completed with child's result
    confirm = pending_task(seeded, run)
    assert "PO 45" in confirm.instructions
    engine.complete_task(confirm.id, users["marcus"], decision="approved")

    assert run.status == "waiting" and run.steps[-1].node_type == "delay"
    engine.resume_due_runs(utcnow() + timedelta(minutes=1))
    assert (run.status, run.outcome) == ("completed", "onboarded")
    assert outbox(seeded)[-1].data["to"] == ["sam.lee@acme.example", "marcus.manager@acme.example"]


def test_templates_interpolate_and_fall_back():
    from app.engine.expressions import render
    ctx = {"input": {"a": "x", "n": 5, "empty": ""}, "nodes": {"s": {"v": 1.0}}, "initiator": {"m": "boss@x.y"}}
    assert render("{{ input.a }} and {{ nodes.s.v }}", ctx) == "x and 1"
    assert render("{{ input.n }}", ctx) == 5
    assert render("{{ input.empty || initiator.m }}", ctx) == "boss@x.y"
    assert render("{{ input.missing || 'n/a' }}", ctx) == "n/a"
    assert render({"k": ["{{ input.a }}"]}, ctx) == {"k": ["x"]}


# ---- regressions from review ----------------------------------------------------------------------
def start_onboarding_to_child(engine, seeded, users):
    run = engine.start_run(workflow_named(seeded, "Employee Onboarding"), {
        "first_name": "Ada", "last_name": "Q", "email": "ada.q@acme.example", "department": "IT",
        "position": "Engineer", "start_date": "2027-01-11", "manager_email": "marcus.manager@acme.example",
        "cost_center": "CC-1000"}, users["hannah"])
    engine.complete_task(pending_task(seeded, run).id, users["marcus"], values={
        "laptop_model": "Dell Latitude 7450", "estimated_cost": 1900, "vendor_name": "Northwind Hardware"})
    child = seeded.scalar(select(WorkflowRun).where(WorkflowRun.parent_run_id == run.id))
    return run, child


def test_cancelling_a_child_run_fails_the_parent_instead_of_stranding_it(seeded, users):
    engine = WorkflowEngine(seeded)
    run, child = start_onboarding_to_child(engine, seeded, users)
    engine.cancel_run(child)
    assert child.status == "cancelled"
    assert run.status == "failed" and "cancelled" in run.error
    assert run.steps[-1].node_id == "procurement" and run.steps[-1].status == "failed"


def test_cancelling_a_parent_cancels_its_child(seeded, users):
    engine = WorkflowEngine(seeded)
    run, child = start_onboarding_to_child(engine, seeded, users)
    engine.cancel_run(run)
    assert run.status == "cancelled" and child.status == "cancelled"
    assert pending_task(seeded, child) is None


def test_mutual_sub_workflow_recursion_is_rejected_on_save(seeded, users):
    from app.workflow_service import InvalidDefinition
    a = make(seeded, [node("t", "trigger", "Start", 0, 0), node("e", "end", "E", 0, 1)], [edge("t", "e")],
             users["alice"], name="A")
    b = make(seeded, [node("t", "trigger", "Start", 0, 0), node("s", "subworkflow", "Call A", 0, 1, workflow_id=a.id),
                      node("e", "end", "E", 0, 2)], [edge("t", "s"), edge("s", "e")], users["alice"], name="B")
    with pytest.raises(InvalidDefinition) as exc:
        save_version(seeded, a, user=users["alice"], definition={
            "nodes": [node("t", "trigger", "Start", 0, 0), node("s", "subworkflow", "Call B", 0, 1, workflow_id=b.id),
                      node("e", "end", "E", 0, 2)], "edges": [edge("t", "s"), edge("s", "e")]})
    assert "loop forever" in exc.value.errors[0]["message"]


def test_scheduler_api_resumes_one_run_at_a_time(seeded, users):
    engine = WorkflowEngine(seeded)
    wf = make(seeded, [node("t", "trigger", "Start", 0, 0), node("d", "delay", "Wait", 0, 1, seconds=5),
                       node("e", "end", "E", 0, 2)], [edge("t", "d"), edge("d", "e")], users["alice"])
    r1, r2 = engine.start_run(wf, {}, users["riya"]), engine.start_run(wf, {}, users["riya"])
    later = utcnow() + timedelta(minutes=1)
    first = engine.next_due_run_id(later)
    assert engine.resume_delayed_run(first, later) is True
    assert engine.next_due_run_id(later) == ({r1.id, r2.id} - {first}).pop()
    assert engine.resume_delayed_run(first, later) is False  # already resumed
