import pytest
from pydantic import BaseModel

from app.connectors import ConnectorContext, ConnectorError, all_connectors, get_connector
from app.connectors.base import Connector, action


def test_catalog_exposes_typed_actions():
    catalog = {c.key: c.to_catalog() for c in all_connectors()}
    sap_actions = {a["name"]: a for a in catalog["sap_s4"]["actions"]}
    assert set(sap_actions) == {"check_budget", "create_purchase_requisition", "create_purchase_order",
                                "create_employee", "lookup_employee"}
    assert {a["name"] for a in catalog["zoho"]["actions"]} == {"lookup_vendor", "create_vendor",
                                                               "sync_purchase_order", "create_user"}
    budget = sap_actions["check_budget"]
    assert budget["input_schema"]["required"] == ["cost_center", "amount"]
    assert "sufficient" in budget["output_schema"]["properties"]
    assert catalog["sap_s4"]["implementation"] == "mock"


def test_input_is_validated_before_the_implementation_runs(seeded):
    sap = get_connector("sap_s4")
    with pytest.raises(ConnectorError, match="amount"):
        sap.execute("check_budget", {"cost_center": "CC-1000", "amount": -5}, ConnectorContext(db=seeded))
    with pytest.raises(ConnectorError, match="Unknown action"):
        sap.execute("launch_rocket", {}, ConnectorContext(db=seeded))


def test_purchase_order_commits_budget(seeded):
    sap, ctx = get_connector("sap_s4"), ConnectorContext(db=seeded)
    before = sap.execute("check_budget", {"cost_center": "CC-2000", "amount": 1}, ctx)
    po = sap.execute("create_purchase_order", {"cost_center": "CC-2000", "vendor_name": "Northwind Hardware",
                                               "description": "Laptops", "quantity": 2, "unit_price": 1500}, ctx)
    after = sap.execute("check_budget", {"cost_center": "CC-2000", "amount": 1}, ctx)
    assert po["net_value"] == 3000 and po["status"] == "Created"
    assert after["available"] == before["available"] - 3000


def test_mock_records_are_persisted_and_lookups_work(seeded):
    sap, ctx = get_connector("sap_s4"), ConnectorContext(db=seeded)
    emp = sap.execute("create_employee", {"first_name": "Sam", "last_name": "Lee", "email": "sam@acme.example",
                                          "department": "IT", "position": "Engineer", "start_date": "2027-01-11"}, ctx)
    assert len(emp["personnel_number"]) == 8
    assert sap.execute("lookup_employee", {"email": "SAM@acme.example"}, ctx)["personnel_number"] == emp["personnel_number"]
    assert sap.execute("lookup_employee", {"email": "nobody@acme.example"}, ctx) == {
        "found": False, "personnel_number": None, "first_name": None, "last_name": None, "department": None,
        "position": None}
    with pytest.raises(ConnectorError, match="already exists"):
        sap.execute("create_employee", {"first_name": "Sam", "last_name": "Lee", "email": "sam@acme.example",
                                        "department": "IT", "position": "Engineer", "start_date": "2027-01-11"}, ctx)


def test_zoho_vendor_creation_is_idempotent(seeded):
    zoho, ctx = get_connector("zoho"), ConnectorContext(db=seeded)
    first = zoho.execute("create_vendor", {"vendor_name": "Fabrikam Supplies"}, ctx)
    second = zoho.execute("create_vendor", {"vendor_name": "fabrikam supplies"}, ctx)
    assert first["created"] is True and second["created"] is False
    assert first["vendor_id"] == second["vendor_id"]
    assert zoho.execute("lookup_vendor", {"vendor_name": "Northwind Hardware"}, ctx)["found"] is True


# ---- the interface itself -----------------------------------------------------------------------
class EchoIn(BaseModel):
    text: str


class EchoOut(BaseModel):
    echoed: str


class EchoContract(Connector):
    key = "echo"
    name = "Echo"

    @action("echo", input=EchoIn, output=EchoOut, title="Echo")
    def echo(self, inp, ctx):
        raise NotImplementedError


class GoodEcho(EchoContract):
    def echo(self, inp, ctx):
        return {"echoed": inp.text.upper()}


class BadEcho(EchoContract):
    def echo(self, inp, ctx):
        return {"wrong": 1}


def test_implementations_inherit_the_contract(db):
    assert list(GoodEcho.actions()) == ["echo"]
    assert GoodEcho().execute("echo", {"text": "hi"}, ConnectorContext(db=db)) == {"echoed": "HI"}


def test_output_contract_is_enforced(db):
    with pytest.raises(ConnectorError, match="invalid output"):
        BadEcho().execute("echo", {"text": "hi"}, ConnectorContext(db=db))
