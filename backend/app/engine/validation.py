"""Graph validation run before a workflow version is saved."""

from typing import Any

from app.engine.graph import Graph, edge_handle, node_config, node_label
from app.engine.nodes import HANDLERS, ValidationContext


def validate_definition(definition: Any, vctx: ValidationContext | None = None) -> list[dict[str, Any]]:
    """Returns a list of ``{"node_id": str | None, "message": str}``; empty means valid."""
    vctx = vctx or ValidationContext()
    if not isinstance(definition, dict) or not isinstance(definition.get("nodes"), list) \
            or not isinstance(definition.get("edges"), list):
        return [_err(None, "Definition must contain 'nodes' and 'edges' lists")]

    if not all(isinstance(n, dict) and isinstance(n.get("id"), str) and isinstance(n.get("type"), str)
               and isinstance(n.get("data", {}), dict) and isinstance((n.get("data") or {}).get("config", {}) or {}, dict)
               for n in definition["nodes"]):
        return [_err(None, "Every node needs a string id, a type and an object 'data.config'")]
    if not all(isinstance(e, dict) and isinstance(e.get("source"), str) and isinstance(e.get("target"), str)
               for e in definition["edges"]):
        return [_err(None, "Every edge needs a 'source' and a 'target'")]

    errors: list[dict[str, Any]] = []
    ids = [n.get("id") for n in definition["nodes"]]
    if len(ids) != len(set(ids)) or not all(ids):
        return [_err(None, "Every node needs a unique id")]

    graph = Graph(definition)
    if not graph.nodes:
        return [_err(None, "The workflow is empty")]

    # Node types and per-node config.
    for node in graph.nodes.values():
        handler = HANDLERS.get(node.get("type"))
        if handler is None:
            errors.append(_err(node["id"], f"Unknown node type '{node.get('type')}'"))
            continue
        try:
            messages = handler.validate_config(node, vctx)
        except (AttributeError, TypeError, ValueError, KeyError):
            messages = ["configuration is malformed"]
        for message in messages:
            errors.append(_err(node["id"], f"{node_label(node)}: {message}"))

    # Exactly one trigger.
    triggers = graph.triggers()
    if len(triggers) == 0:
        errors.append(_err(None, "Add a Trigger node: every workflow needs exactly one"))
    elif len(triggers) > 1:
        for t in triggers[1:]:
            errors.append(_err(t["id"], "Only one Trigger node is allowed"))

    # Edges point at real nodes; nothing flows into the trigger.
    for edge in graph.edges:
        src, tgt = edge.get("source"), edge.get("target")
        if src not in graph.nodes or tgt not in graph.nodes:
            errors.append(_err(None, f"Edge {edge.get('id')} references a missing node"))
        elif src == tgt:
            errors.append(_err(src, f"{node_label(graph.node(src))}: cannot connect to itself"))
        elif graph.node(tgt).get("type") == "trigger":
            errors.append(_err(tgt, "Nothing can connect into the Trigger"))

    # Every required branch is wired exactly once; no stray handles; End is terminal.
    for node in graph.nodes.values():
        handler = HANDLERS.get(node.get("type"))
        if handler is None:
            continue
        out = graph.outgoing(node["id"])
        label = node_label(node)
        if not handler.branches:
            if out:
                errors.append(_err(node["id"], f"{label}: End nodes cannot have outgoing connections"))
            continue
        for branch in handler.branches:
            count = sum(1 for e in out if edge_handle(e) == branch)
            path = "" if branch == "default" else f" '{branch}'"
            if count == 0:
                errors.append(_err(node["id"], f"{label}: the{path} path does not lead anywhere"))
            elif count > 1:
                errors.append(_err(node["id"], f"{label}: the{path} path has more than one connection"))
        for e in out:
            if edge_handle(e) not in handler.branches:
                errors.append(_err(node["id"], f"{label}: unexpected connection from handle '{edge_handle(e)}'"))

    # No orphans: every node except the trigger has an incoming edge and is reachable from it.
    for node in graph.nodes.values():
        if node.get("type") != "trigger" and not graph.incoming(node["id"]):
            errors.append(_err(node["id"], f"{node_label(node)}: not connected to anything upstream"))
    if len(triggers) == 1:
        reachable = _reachable(graph, triggers[0]["id"])
        for node in graph.nodes.values():
            if node["id"] not in reachable and graph.incoming(node["id"]):
                errors.append(_err(node["id"], f"{node_label(node)}: cannot be reached from the Trigger"))

    # No cycles: with every branch wired and no cycles, every path ends at an End node.
    cycle_node = _find_cycle(graph)
    if cycle_node:
        errors.append(_err(cycle_node, f"{node_label(graph.node(cycle_node))}: is part of a loop; loops are not supported"))

    return errors


def trigger_fields(definition: dict[str, Any]) -> list[dict[str, Any]]:
    for t in Graph(definition).triggers():
        cfg = node_config(t)
        if cfg.get("trigger_type") == "form":
            return cfg.get("fields") or []
    return []


def _err(node_id: str | None, message: str) -> dict[str, Any]:
    return {"node_id": node_id, "message": message}


def _reachable(graph: Graph, start: str) -> set[str]:
    seen, stack = set(), [start]
    while stack:
        nid = stack.pop()
        if nid in seen or nid not in graph.nodes:
            continue
        seen.add(nid)
        stack.extend(e["target"] for e in graph.outgoing(nid))
    return seen


def _find_cycle(graph: Graph) -> str | None:
    WHITE, GREY, BLACK = 0, 1, 2
    color = {nid: WHITE for nid in graph.nodes}

    def visit(nid: str) -> str | None:
        color[nid] = GREY
        for e in graph.outgoing(nid):
            t = e.get("target")
            if t not in color:
                continue
            if color[t] == GREY:
                return t
            if color[t] == WHITE and (found := visit(t)):
                return found
        color[nid] = BLACK
        return None

    for nid in graph.nodes:
        if color[nid] == WHITE and (found := visit(nid)):
            return found
    return None
