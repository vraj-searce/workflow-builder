"""Read-only view over a workflow definition (React Flow-shaped JSON)."""

from typing import Any

DEFAULT_HANDLE = "default"


def edge_handle(edge: dict[str, Any]) -> str:
    return edge.get("sourceHandle") or DEFAULT_HANDLE


class Graph:
    def __init__(self, definition: dict[str, Any]):
        self.nodes: dict[str, dict[str, Any]] = {n["id"]: n for n in definition.get("nodes", [])}
        self.edges: list[dict[str, Any]] = list(definition.get("edges", []))

    def node(self, node_id: str) -> dict[str, Any]:
        return self.nodes[node_id]

    def outgoing(self, node_id: str) -> list[dict[str, Any]]:
        return [e for e in self.edges if e.get("source") == node_id]

    def incoming(self, node_id: str) -> list[dict[str, Any]]:
        return [e for e in self.edges if e.get("target") == node_id]

    def next_node(self, node_id: str, handle: str | None) -> str | None:
        handle = handle or DEFAULT_HANDLE
        for e in self.outgoing(node_id):
            if edge_handle(e) == handle:
                return e["target"]
        return None

    def triggers(self) -> list[dict[str, Any]]:
        return [n for n in self.nodes.values() if n.get("type") == "trigger"]


def node_config(node: dict[str, Any]) -> dict[str, Any]:
    return (node.get("data") or {}).get("config") or {}


def node_label(node: dict[str, Any]) -> str:
    return (node.get("data") or {}).get("label") or node.get("type", "node")
