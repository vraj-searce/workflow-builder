import pytest
from fastapi.testclient import TestClient

from app.db import get_db
from app.main import app
from app.seed_data import edge, node
from tests.conftest import workflow_named


@pytest.fixture
def client(seeded):
    app.dependency_overrides[get_db] = lambda: seeded
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def as_user(user):
    return {"X-User-Id": str(user.id)}


def test_requires_a_user(client):
    assert client.get("/api/workflows").status_code == 401


def test_only_admins_can_save_and_invalid_graphs_are_rejected(client, users):
    good = {"name": "Mini", "definition": {"nodes": [node("t", "trigger", "Start", 0, 0), node("e", "end", "E", 0, 9)],
                                           "edges": [edge("t", "e")]}}
    assert client.post("/api/workflows", json=good, headers=as_user(users["riya"])).status_code == 403

    bad = {"name": "Broken", "definition": {"nodes": [node("e", "end", "E", 0, 0)], "edges": []}}
    resp = client.post("/api/workflows", json=bad, headers=as_user(users["alice"]))
    assert resp.status_code == 422
    assert any("Trigger" in e["message"] for e in resp.json()["detail"]["errors"])

    created = client.post("/api/workflows", json=good, headers=as_user(users["alice"])).json()
    updated = client.put(f"/api/workflows/{created['id']}", json={**good, "note": "tweak"},
                         headers=as_user(users["alice"])).json()
    assert updated["current_version"] == 2
    versions = client.get(f"/api/workflows/{created['id']}/versions", headers=as_user(users["alice"])).json()
    assert [v["version"] for v in versions] == [2, 1]

    assert client.delete(f"/api/workflows/{created['id']}", headers=as_user(users["alice"])).status_code == 204
    assert client.get(f"/api/workflows/{created['id']}", headers=as_user(users["alice"])).status_code == 404


def test_run_approve_via_api(client, seeded, users):
    wf = workflow_named(seeded, "IT Procurement")
    resp = client.post("/api/runs", headers=as_user(users["riya"]), json={"workflow_id": wf.id, "input": {
        "item": "Figma licence", "category": "Software", "amount": 1500, "vendor_name": "Contoso Software",
        "cost_center": "CC-1000"}})
    assert resp.status_code == 201
    run = resp.json()
    assert run["status"] == "waiting"

    assert client.get("/api/tasks", headers=as_user(users["riya"])).json() == []
    [task] = client.get("/api/tasks", headers=as_user(users["marcus"])).json()
    assert task["can_act"] and task["workflow_name"] == "IT Procurement"

    resp = client.post(f"/api/tasks/{task['id']}/complete", headers=as_user(users["riya"]), json={"decision": "approved"})
    assert resp.status_code == 400

    done = client.post(f"/api/tasks/{task['id']}/complete", headers=as_user(users["marcus"]),
                       json={"decision": "approved", "comment": "Go"}).json()
    assert done["status"] == "completed" and done["outcome"] == "ordered"
    assert [s["node_id"] for s in done["steps"]][-1] == "end_ordered"

    records = client.get("/api/mock-data?system=sap_s4", headers=as_user(users["riya"])).json()
    assert any(r["entity"] == "purchase_order" and r["run_id"] == run["id"] for r in records)


def test_start_run_rejects_missing_fields(client, seeded, users):
    wf = workflow_named(seeded, "IT Procurement")
    resp = client.post("/api/runs", headers=as_user(users["riya"]), json={"workflow_id": wf.id, "input": {}})
    assert resp.status_code == 400 and "required" in resp.json()["detail"]


def _start_procurement(client, seeded, user):
    wf = workflow_named(seeded, "IT Procurement")
    return client.post("/api/runs", headers=as_user(user), json={"workflow_id": wf.id, "input": {
        "item": "Monitor", "category": "Hardware", "amount": 2500, "vendor_name": "Northwind Hardware",
        "cost_center": "CC-1000", "justification": "Dual screens"}}).json()


def test_requesters_only_see_their_own_tickets(client, seeded, users):
    mine = _start_procurement(client, seeded, users["riya"])
    theirs = _start_procurement(client, seeded, users["hannah"])

    ids = {r["id"] for r in client.get("/api/runs", headers=as_user(users["riya"])).json()}
    assert mine["id"] in ids and theirs["id"] not in ids
    # The ticket list carries what was asked for and the step it is on, by name.
    [row] = [r for r in client.get("/api/runs?mine=true", headers=as_user(users["riya"])).json() if r["id"] == mine["id"]]
    assert row["input"]["item"] == "Monitor" and row["current_step"] == "Manager approval"

    assert client.get(f"/api/runs/{mine['id']}", headers=as_user(users["riya"])).status_code == 200
    assert client.get(f"/api/runs/{theirs['id']}", headers=as_user(users["riya"])).status_code == 403
    # Approvers and admins still see every run, and an approver can open a run they are asked to decide.
    assert client.get(f"/api/runs/{theirs['id']}", headers=as_user(users["marcus"])).status_code == 200
    assert {mine["id"], theirs["id"]} <= {r["id"] for r in client.get("/api/runs", headers=as_user(users["alice"])).json()}


def test_requester_can_open_a_run_they_are_assigned_to(client, seeded, users):
    # Hannah is a requester, but a workflow that asks her to approve something lets her open that one run.
    definition = {"nodes": [node("t", "trigger", "Start", 0, 0, trigger_type="manual"),
                            node("a", "approval", "Hannah signs off", 0, 180, title="Sign off", instructions="",
                                 assignee_type="user", assignee_user_id=users["hannah"].id),
                            node("e", "end", "Done", 0, 360, outcome="done")],
                  "edges": [edge("t", "a"), edge("a", "e", "approved"), edge("a", "e", "rejected")]}
    wf = client.post("/api/workflows", headers=as_user(users["alice"]), json={"name": "Sign-off", "definition": definition}).json()
    run = client.post("/api/runs", headers=as_user(users["alice"]), json={"workflow_id": wf["id"], "input": {}}).json()
    assert client.get(f"/api/runs/{run['id']}", headers=as_user(users["hannah"])).status_code == 200
    assert client.get(f"/api/runs/{run['id']}", headers=as_user(users["riya"])).status_code == 403
