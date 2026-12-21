"""Template rendering for node config.

``{{ path.to.value }}`` reads from the run context, which has the shape::

    {"input": {...trigger payload...},
     "nodes": {"<node_id>": {...that node's output...}},
     "initiator": {"id", "name", "email", "manager_email", ...},
     "run": {"id": ...}}

``{{ a || b || 'literal' }}`` returns the first non-empty alternative. A string that is exactly one
template keeps the value's type (numbers stay numbers); otherwise values are interpolated as text.
"""

import re
from typing import Any

TEMPLATE = re.compile(r"\{\{\s*([^{}]*?)\s*\}\}")
_MISSING = object()


def lookup(path: str, context: dict[str, Any]) -> Any:
    current: Any = context
    for part in path.split("."):
        if isinstance(current, dict):
            current = current.get(part, _MISSING)
        elif isinstance(current, list) and part.isdigit() and int(part) < len(current):
            current = current[int(part)]
        else:
            return None
        if current is _MISSING:
            return None
    return current


def evaluate(expression: str, context: dict[str, Any]) -> Any:
    for alternative in expression.split("||"):
        alternative = alternative.strip()
        if len(alternative) >= 2 and alternative[0] == alternative[-1] and alternative[0] in "'\"":
            return alternative[1:-1]
        value = lookup(alternative, context)
        if value not in (None, ""):
            return value
    return None


def render(value: Any, context: dict[str, Any]) -> Any:
    if isinstance(value, str):
        whole = TEMPLATE.fullmatch(value.strip())
        if whole:
            return evaluate(whole.group(1), context)
        return TEMPLATE.sub(lambda m: _to_text(evaluate(m.group(1), context)), value)
    if isinstance(value, dict):
        return {k: render(v, context) for k, v in value.items()}
    if isinstance(value, list):
        return [render(v, context) for v in value]
    return value


def _to_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


# ---- condition rules ----------------------------------------------------------------------------
OPERATORS = ("eq", "neq", "gt", "gte", "lt", "lte", "contains", "is_true", "is_false", "is_empty", "not_empty")


def _as_number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.replace(",", "").strip())
        except ValueError:
            return None
    return None


def _truthy(value: Any) -> bool:
    if isinstance(value, str):
        return value.strip().lower() in ("true", "yes", "1", "y")
    return bool(value)


def compare(left: Any, op: str, right: Any) -> bool:
    if op == "is_true":
        return _truthy(left)
    if op == "is_false":
        return not _truthy(left)
    if op == "is_empty":
        return left in (None, "", [], {})
    if op == "not_empty":
        return left not in (None, "", [], {})
    if op == "contains":
        return str(right).lower() in str(left if left is not None else "").lower()

    ln, rn = _as_number(left), _as_number(right)
    if ln is not None and rn is not None:
        a, b = ln, rn
    else:
        a, b = str(left if left is not None else "").lower(), str(right if right is not None else "").lower()
    if op == "eq":
        return a == b
    if op == "neq":
        return a != b
    if ln is None or rn is None:
        return False  # ordering only makes sense for numbers
    return {"gt": a > b, "gte": a >= b, "lt": a < b, "lte": a <= b}[op]
