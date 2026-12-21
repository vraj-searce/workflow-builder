"""Mock Zoho: persists vendors, POs and directory users in ``mock_records`` (system=zoho)."""

from sqlalchemy.orm import Session

from app.connectors.base import ConnectorContext, ConnectorError
from app.connectors.mock_store import MockStore
from app.connectors.zoho.base import (
    CreateUserInput,
    CreateUserOutput,
    CreateVendorInput,
    CreateVendorOutput,
    LookupVendorInput,
    LookupVendorOutput,
    SyncPurchaseOrderInput,
    SyncPurchaseOrderOutput,
    ZohoConnector,
)

SYSTEM = "zoho"

VENDORS = [
    {"vendor_id": "460000000038001", "vendor_name": "Northwind Hardware", "email": "orders@northwind.example"},
    {"vendor_id": "460000000038002", "vendor_name": "Contoso Software", "email": "sales@contoso.example"},
]


class MockZohoConnector(ZohoConnector):
    implementation = "mock"

    @staticmethod
    def seed_reference_data(db: Session) -> None:
        store = MockStore(db, SYSTEM)
        for v in VENDORS:
            if store.get("vendor", v["vendor_id"]) is None:
                store.put("vendor", v["vendor_id"], {**v, "currency": "USD", "status": "active"})

    def lookup_vendor(self, inp: LookupVendorInput, ctx: ConnectorContext):
        rec = MockStore(ctx.db, SYSTEM).find("vendor", vendor_name=inp.vendor_name)
        if rec is None:
            return LookupVendorOutput(found=False)
        return LookupVendorOutput(found=True, vendor_id=rec.external_id, vendor_name=rec.data["vendor_name"],
                                  email=rec.data.get("email"))

    def create_vendor(self, inp: CreateVendorInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        existing = store.find("vendor", vendor_name=inp.vendor_name)
        if existing:
            return CreateVendorOutput(vendor_id=existing.external_id, vendor_name=existing.data["vendor_name"],
                                      created=False)
        vendor_id = str(store.next_number("vendor", 460_000_000_038_001))
        store.put("vendor", vendor_id, {"vendor_id": vendor_id, "vendor_name": inp.vendor_name, "email": inp.email,
                                        "currency": inp.currency, "status": "active"}, run_id=ctx.run_id)
        return CreateVendorOutput(vendor_id=vendor_id, vendor_name=inp.vendor_name, created=True)

    def sync_purchase_order(self, inp: SyncPurchaseOrderInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        if store.get("vendor", inp.vendor_id) is None:
            raise ConnectorError(f"Vendor {inp.vendor_id} not found in Zoho Books")
        existing = store.find("purchase_order", sap_po_number=inp.po_number)
        zoho_po_id = existing.external_id if existing else str(store.next_number("purchase_order", 460_000_000_051_101))
        number = f"PO-{inp.po_number[-5:]}"
        store.put("purchase_order", zoho_po_id, {
            "zoho_po_id": zoho_po_id, "purchaseorder_number": number, "sap_po_number": inp.po_number,
            "vendor_id": inp.vendor_id, "total": inp.amount, "currency": inp.currency,
            "description": inp.description, "status": "open",
        }, run_id=ctx.run_id)
        return SyncPurchaseOrderOutput(zoho_po_id=zoho_po_id, purchaseorder_number=number, status="synced")

    def create_user(self, inp: CreateUserInput, ctx: ConnectorContext):
        store = MockStore(ctx.db, SYSTEM)
        existing = store.find("user", email=inp.email)
        if existing:
            return CreateUserOutput(zuid=existing.external_id, email=inp.email, status=existing.data["status"],
                                    created=False)
        zuid = str(store.next_number("user", 70_011_842))
        store.put("user", zuid, {"zuid": zuid, "email": inp.email, "first_name": inp.first_name,
                                 "last_name": inp.last_name, "department": inp.department, "role": inp.role,
                                 "status": "invited"}, run_id=ctx.run_id)
        return CreateUserOutput(zuid=zuid, email=inp.email, status="invited", created=True)
