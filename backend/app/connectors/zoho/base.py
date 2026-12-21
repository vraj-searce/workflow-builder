"""Zoho connector contract (Books/Inventory vendors + POs, Directory users)."""

from pydantic import BaseModel, Field

from app.connectors.base import Connector, ConnectorContext, action


class LookupVendorInput(BaseModel):
    vendor_name: str


class LookupVendorOutput(BaseModel):
    found: bool
    vendor_id: str | None = None
    vendor_name: str | None = None
    email: str | None = None


class CreateVendorInput(BaseModel):
    vendor_name: str
    email: str | None = None
    currency: str = "USD"


class CreateVendorOutput(BaseModel):
    vendor_id: str
    vendor_name: str
    created: bool = Field(description="False when an existing vendor with this name was returned")


class SyncPurchaseOrderInput(BaseModel):
    po_number: str = Field(description="SAP purchase order number")
    vendor_id: str
    amount: float
    currency: str = "USD"
    description: str = ""


class SyncPurchaseOrderOutput(BaseModel):
    zoho_po_id: str
    purchaseorder_number: str
    status: str


class CreateUserInput(BaseModel):
    email: str
    first_name: str
    last_name: str
    department: str | None = None
    role: str = "user"


class CreateUserOutput(BaseModel):
    zuid: str
    email: str
    status: str
    created: bool


class ZohoConnector(Connector):
    key = "zoho"
    name = "Zoho"
    description = "Vendors and purchase orders (Zoho Books) and user directory."

    @action("lookup_vendor", input=LookupVendorInput, output=LookupVendorOutput, title="Look up vendor")
    def lookup_vendor(self, inp: LookupVendorInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("create_vendor", input=CreateVendorInput, output=CreateVendorOutput, title="Create or find vendor",
            description="Idempotent: returns the existing vendor if one with the same name exists.")
    def create_vendor(self, inp: CreateVendorInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("sync_purchase_order", input=SyncPurchaseOrderInput, output=SyncPurchaseOrderOutput,
            title="Sync purchase order")
    def sync_purchase_order(self, inp: SyncPurchaseOrderInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("create_user", input=CreateUserInput, output=CreateUserOutput, title="Create user in directory")
    def create_user(self, inp: CreateUserInput, ctx: ConnectorContext):
        raise NotImplementedError
