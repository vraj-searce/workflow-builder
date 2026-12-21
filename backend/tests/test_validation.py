import pytest

from app.engine.validation import validate_definition
from app.seed_data import edge, employee_onboarding, it_procurement, node


def messages(defn):
    return [e["message"] for e in validate_definition(defn)]


def base():
    return {
        "nodes": [node("t", "trigger", "Start", 0, 0), node("c", "condition", "Check", 0, 100,
                  rules=[{"left": "{{ input.x }}", "op": "eq", "right": "1"}]),
                  node("a", "end", "A", 0, 200), node("b", "end", "B", 200, 200)],
        "edges": [edge("t", "c"), edge("c", "a", "true"), edge("c", "b", "false")],
    }


def test_seeded_workflows_are_valid():
    assert validate_definition(it_procurement(1)) == []
    assert validate_definition(employee_onboarding(1)) == []


def test_valid_branching_graph():
    assert messages(base()) == []


def test_requires_exactly_one_trigger():
    d = base()
    d["nodes"] = d["nodes"][1:]
    d["edges"] = d["edges"][1:]
    assert any("Add a Trigger" in m for m in messages(d))
    d = base()
    d["nodes"].append(node("t2", "trigger", "Second", 0, 0))
    d["edges"].append(edge("t2", "c"))
    assert any("Only one Trigger" in m for m in messages(d))


def test_orphan_node_is_reported():
    d = base()
    d["nodes"].append(node("lost", "notification", "Lost", 0, 0, to="x@y.z", subject="s"))
    d["edges"].append(edge("lost", "a"))
    errors = validate_definition(d)
    assert any(e["node_id"] == "lost" and "upstream" in e["message"] for e in errors)


def test_every_branch_must_lead_somewhere():
    d = base()
    d["edges"] = [e for e in d["edges"] if e.get("sourceHandle") != "false"]
    assert any("'false' path does not lead anywhere" in m for m in messages(d))


def test_non_end_node_must_continue():
    d = {"nodes": [node("t", "trigger", "Start", 0, 0), node("n", "delay", "Wait", 0, 0, seconds=5)],
         "edges": [edge("t", "n")]}
    assert any("Wait: the path does not lead anywhere" in m for m in messages(d))


def test_loops_are_rejected():
    d = {"nodes": [node("t", "trigger", "Start", 0, 0), node("x", "delay", "X", 0, 0, seconds=1),
                   node("y", "delay", "Y", 0, 0, seconds=1)],
         "edges": [edge("t", "x"), edge("x", "y"), edge("y", "x")]}
    assert any("loop" in m for m in messages(d))


def test_end_cannot_have_outgoing_edges():
    d = base()
    d["edges"].append(edge("a", "b"))
    assert any("End nodes cannot have outgoing" in m for m in messages(d))


@pytest.mark.parametrize("cfg,expected", [
    ({"connector": "sap_s4", "action": "check_budget", "inputs": {"amount": 5}}, "map required input 'cost_center'"),
    ({"connector": "nope"}, "choose a connector"),
    ({"connector": "zoho", "action": "fly"}, "choose an action"),
])
def test_connector_node_config_is_checked(cfg, expected):
    d = {"nodes": [node("t", "trigger", "Start", 0, 0), node("x", "connector_action", "Call", 0, 0, **cfg),
                   node("e", "end", "E", 0, 0)], "edges": [edge("t", "x"), edge("x", "e")]}
    assert any(expected in m for m in messages(d))


def test_garbage_input():
    assert messages(None) and messages({"nodes": "x"})


@pytest.mark.parametrize("seconds", ["nan", "inf", 1e300, -1, "abc"])
def test_delay_must_be_finite_and_bounded(seconds):
    d = {"nodes": [node("t", "trigger", "Start", 0, 0), node("d", "delay", "Wait", 0, 0, seconds=seconds),
                   node("e", "end", "E", 0, 0)], "edges": [edge("t", "d"), edge("d", "e")]}
    assert any("delay must be" in m for m in messages(d))


@pytest.mark.parametrize("defn", [
    {"nodes": [node("t", "trigger", "S", 0, 0)], "edges": [{"id": "x", "source": "t"}]},
    {"nodes": ["not a node"], "edges": []},
    {"nodes": [node("t", "trigger", "S", 0, 0), node("c", "condition", "C", 0, 0, rules=["bad"])],
     "edges": [edge("t", "c")]},
    {"nodes": [node("t", "trigger", "S", 0, 0, trigger_type="form", fields=["bad"])], "edges": []},
    {"nodes": [node("t", "trigger", "S", 0, 0), node("s", "subworkflow", "S", 0, 0, workflow_id="abc")],
     "edges": [edge("t", "s")]},
])
def test_malformed_definitions_return_errors_instead_of_raising(defn):
    assert messages(defn)
