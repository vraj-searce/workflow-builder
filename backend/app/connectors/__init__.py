"""Connector registry: which implementation serves each connector key."""

from app.config import settings
from app.connectors.base import Connector, ConnectorContext, ConnectorError

_registry: dict[str, Connector] = {}


def register(connector: Connector) -> None:
    _registry[connector.key] = connector


def get_connector(key: str) -> Connector:
    if key not in _registry:
        raise ConnectorError(f"Unknown connector '{key}'")
    return _registry[key]


def all_connectors() -> list[Connector]:
    return list(_registry.values())


def _build_default_registry() -> None:
    # Imports are local so a real implementation can pull in heavy deps (HTTP clients, OAuth)
    # without them being loaded in mock mode.
    if settings.sap_connector_mode == "mock":
        from app.connectors.sap.mock import MockSapS4Connector

        register(MockSapS4Connector())
    else:
        raise RuntimeError(f"SAP_CONNECTOR_MODE={settings.sap_connector_mode!r} is not implemented yet")

    if settings.zoho_connector_mode == "mock":
        from app.connectors.zoho.mock import MockZohoConnector

        register(MockZohoConnector())
    else:
        raise RuntimeError(f"ZOHO_CONNECTOR_MODE={settings.zoho_connector_mode!r} is not implemented yet")


_build_default_registry()

__all__ = ["Connector", "ConnectorContext", "ConnectorError", "register", "get_connector", "all_connectors"]
