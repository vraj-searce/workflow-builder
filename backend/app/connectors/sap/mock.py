"""Mock SAP S/4HANA: realistic-looking numbers, persisted in ``mock_records`` (system=sap_s4)."""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.connectors.base import ConnectorContext, ConnectorError
from app.connectors.mock_store import MockStore
from app.connectors.sap.base import (
    CheckBudgetInput,
    CheckBudgetOutput,
    CreateEmployeeInput,
    CreateEmployeeOutput,
    CreatePurchaseOrderInput,
    CreatePurchaseOrderOutput,
    CreatePurchaseRequisitionInput,
    CreatePurchaseRequisitionOutput,
    LookupEmployeeInput,
    LookupEmployeeOutput,
    SapS4Connector,
)

SYSTEM = "sap_s4"

COST_CENTERS = [
    {"id": "CC-1000", "name": "IT Infrastructure", "budget": 120_000.0, "committed": 34_250.0},
    {"id": "CC-2000", "name": "Finance & Controlling", "budget": 40_000.0, "committed": 12_900.0},
    {"id": "CC-3000", "name": "Human Resources", "budget": 60_000.0, "committed": 18_400.0},
    # Nearly exhausted, handy for demoing the "insufficient budget" branch.
    {"id": "CC-4000", "name": "Field Operations", "budget": 15_000.0, "committed": 14_100.0},
]


class MockSapS4Connector(SapS4Connector):
    implementation = "mock"

    @staticmethod
    def seed_reference_data(db: Session) -> None:
        store = MockStore(db, SYSTEM)
        for cc in COST_CENTERS:
            if store.get("cost_center", cc["id"]) is None:
                store.put("cost_center", cc["id"], {**cc, "currency": "USD", "controlling_area": "A000"})

    def _cost_center(self, store: MockStore, cost_center: str):
        rec = store.get("cost_center", cost_center)
        if rec is None:
            raise ConnectorError(f"Cost center {cost_center} does not exist in controlling area A000")
        return rec

    def check_budget(self, inp: CheckBudgetInput, ctx: ConnectorContext) -> CheckBudgetOutput:
        cc = self._cost_center(MockStore(ctx.db, SYSTEM), inp.cost_center).data
        available = round(cc["budget"] - cc["committed"], 2)
        return CheckBudgetOutput(
            cost_center=cc["id"],
            cost_center_name=cc["name"],
            currency=cc.get("currency", "USD"),
            budget=cc["budget"],
            committed=cc["committed"],
            available=available,
            sufficient=available >= inp.amount,
        )

    def create_purchase_requisition(self, inp: CreatePurchaseRequisitionInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        self._cost_center(store, inp.cost_center)
        pr_number = str(store.next_number("purchase_requisition", 10_000_041))
        total = round(inp.quantity * inp.unit_price, 2)
        store.put(
            "purchase_requisition",
            pr_number,
            {
                "pr_number": pr_number,
                "description": inp.description,
                "quantity": inp.quantity,
                "unit_price": inp.unit_price,
                "total_amount": total,
                "currency": inp.currency,
                "cost_center": inp.cost_center,
                "requester": inp.requester_email,
                "status": "Released",
                "plant": "1010",
                "purchasing_group": "001",
            },
            run_id=ctx.run_id,
        )
        return CreatePurchaseRequisitionOutput(pr_number=pr_number, status="Released", total_amount=total,
                                               currency=inp.currency)

    def create_purchase_order(self, inp: CreatePurchaseOrderInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        cc_rec = self._cost_center(store, inp.cost_center)
        net_value = round(inp.quantity * inp.unit_price, 2)
        po_number = str(store.next_number("purchase_order", 4_500_001_207))
        delivery = date.today() + timedelta(days=10)
        store.put(
            "purchase_order",
            po_number,
            {
                "po_number": po_number,
                "pr_number": inp.pr_number,
                "vendor_name": inp.vendor_name,
                "description": inp.description,
                "quantity": inp.quantity,
                "net_value": net_value,
                "currency": inp.currency,
                "cost_center": inp.cost_center,
                "company_code": "1010",
                "purchasing_org": "1010",
                "status": "Created",
                "delivery_date": delivery.isoformat(),
            },
            run_id=ctx.run_id,
        )
        # Commit the spend against the cost center so the next budget check sees it.
        cc = dict(cc_rec.data)
        cc["committed"] = round(cc["committed"] + net_value, 2)
        store.put("cost_center", cc["id"], cc)
        return CreatePurchaseOrderOutput(po_number=po_number, status="Created", vendor_name=inp.vendor_name,
                                         net_value=net_value, currency=inp.currency, delivery_date=delivery)

    def create_employee(self, inp: CreateEmployeeInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        if store.find("employee", email=inp.email):
            raise ConnectorError(f"An employee with email {inp.email} already exists")
        personnel_number = f"{store.next_number('employee', 10_023):08d}"
        org_unit = f"OU-{inp.department[:3].upper()}"
        store.put(
            "employee",
            personnel_number,
            {
                "personnel_number": personnel_number,
                "first_name": inp.first_name,
                "last_name": inp.last_name,
                "email": inp.email,
                "department": inp.department,
                "position": inp.position,
                "start_date": inp.start_date.isoformat(),
                "manager_email": inp.manager_email,
                "cost_center": inp.cost_center,
                "org_unit": org_unit,
                "status": "Active",
            },
            run_id=ctx.run_id,
        )
        return CreateEmployeeOutput(personnel_number=personnel_number, email=inp.email, org_unit=org_unit,
                                    status="Active")

    def lookup_employee(self, inp: LookupEmployeeInput, ctx: ConnectorContext):
        rec = MockStore(ctx.db, SYSTEM).find("employee", email=inp.email)
        if rec is None:
            return LookupEmployeeOutput(found=False)
        d = rec.data
        return LookupEmployeeOutput(found=True, personnel_number=d["personnel_number"], first_name=d["first_name"],
                                    last_name=d["last_name"], department=d["department"], position=d["position"])
