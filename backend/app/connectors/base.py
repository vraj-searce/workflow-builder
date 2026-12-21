"""Connector interface.

A connector is a class whose public operations are declared with ``@action``. Each action has a
pydantic input and output model, which gives us:

* a catalog for the UI (JSON Schema per action) without hand-written metadata,
* input validation before any external system is touched,
* output validation, so a mock and a real implementation are held to the same contract.

The recommended layout is an abstract *contract* class per system (``SapS4Connector``) that declares
the actions and raises ``NotImplementedError``, plus one subclass per implementation
(``MockSapS4Connector`` today, an OData-backed one later). Subclasses override the methods only;
the ``@action`` metadata is inherited from the contract.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, ClassVar, TypeVar

from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session


class ConnectorError(Exception):
    """Raised for business or transport failures inside an action (step will fail)."""


@dataclass(frozen=True)
class ActionSpec:
    name: str
    title: str
    description: str
    input_model: type[BaseModel]
    output_model: type[BaseModel]

    def to_catalog(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "title": self.title,
            "description": self.description,
            "input_schema": self.input_model.model_json_schema(),
            "output_schema": self.output_model.model_json_schema(),
        }


@dataclass
class ConnectorContext:
    """What an action gets besides its input. Real connectors can ignore ``db``."""

    db: Session
    run_id: int | None = None
    extra: dict[str, Any] = field(default_factory=dict)


F = TypeVar("F", bound=Callable[..., Any])


def action(
    name: str,
    *,
    input: type[BaseModel],
    output: type[BaseModel],
    title: str,
    description: str = "",
) -> Callable[[F], F]:
    def decorator(fn: F) -> F:
        fn.__action_spec__ = ActionSpec(name, title, description, input, output)  # type: ignore[attr-defined]
        return fn

    return decorator


class Connector:
    key: ClassVar[str]
    name: ClassVar[str]
    description: ClassVar[str] = ""
    implementation: ClassVar[str] = "base"

    @classmethod
    def actions(cls) -> dict[str, tuple[str, ActionSpec]]:
        """Map action name -> (python attribute name, spec), collected across the MRO."""
        found: dict[str, tuple[str, ActionSpec]] = {}
        for klass in reversed(cls.__mro__):
            for attr, value in vars(klass).items():
                spec = getattr(value, "__action_spec__", None)
                if spec is not None:
                    found[spec.name] = (attr, spec)
        return found

    def execute(self, action_name: str, payload: dict[str, Any], ctx: ConnectorContext) -> dict[str, Any]:
        actions = self.actions()
        if action_name not in actions:
            raise ConnectorError(f"Unknown action '{action_name}' for connector '{self.key}'")
        attr, spec = actions[action_name]
        try:
            parsed = spec.input_model.model_validate(payload)
        except ValidationError as exc:
            raise ConnectorError(f"Invalid input for {self.key}.{action_name}: {_short_errors(exc)}") from exc
        try:
            result = getattr(self, attr)(parsed, ctx)
        except NotImplementedError as exc:
            raise ConnectorError(f"{self.key}.{action_name} is not implemented by {type(self).__name__}") from exc
        if isinstance(result, BaseModel):
            result = result.model_dump(mode="json")
        # Re-validate so every implementation honours the declared output contract.
        try:
            return spec.output_model.model_validate(result).model_dump(mode="json")
        except ValidationError as exc:
            raise ConnectorError(f"{self.key}.{action_name} returned invalid output: {_short_errors(exc)}") from exc

    @classmethod
    def to_catalog(cls) -> dict[str, Any]:
        return {
            "key": cls.key,
            "name": cls.name,
            "description": cls.description,
            "implementation": cls.implementation,
            "actions": [spec.to_catalog() for _, spec in cls.actions().values()],
        }


def _short_errors(exc: ValidationError) -> str:
    return "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors())
