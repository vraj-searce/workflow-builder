"""SAP S/4HANA connector contract: actions and their typed inputs/outputs."""

from datetime import date

from pydantic import BaseModel, Field

from app.connectors.base import Connector, ConnectorContext, action


# ---- budget -------------------------------------------------------------------------------------
class CheckBudgetInput(BaseModel):
    cost_center: str = Field(description="Cost center ID, e.g. CC-1000")
    amount: float = Field(gt=0, description="Amount to check against available budget")


class CheckBudgetOutput(BaseModel):
    cost_center: str
    cost_center_name: str
    currency: str
    budget: float
    committed: float
    available: float
    sufficient: bool


# ---- purchasing ---------------------------------------------------------------------------------
class CreatePurchaseRequisitionInput(BaseModel):
    cost_center: str
    description: str = Field(description="Short text of the requested item")
    quantity: int = Field(default=1, ge=1)
    unit_price: float = Field(gt=0)
    currency: str = "USD"
    requester_email: str


class CreatePurchaseRequisitionOutput(BaseModel):
    pr_number: str
    status: str
    total_amount: float
    currency: str


class CreatePurchaseOrderInput(BaseModel):
    cost_center: str
    vendor_name: str
    description: str
    quantity: int = Field(default=1, ge=1)
    unit_price: float = Field(gt=0)
    currency: str = "USD"
    pr_number: str | None = Field(default=None, description="Reference purchase requisition")


class CreatePurchaseOrderOutput(BaseModel):
    po_number: str
    status: str
    vendor_name: str
    net_value: float
    currency: str
    delivery_date: date


# ---- employees ----------------------------------------------------------------------------------
class CreateEmployeeInput(BaseModel):
    first_name: str
    last_name: str
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    department: str
    position: str
    start_date: date
    manager_email: str | None = None
    cost_center: str | None = None


class CreateEmployeeOutput(BaseModel):
    personnel_number: str
    email: str
    org_unit: str
    status: str


class LookupEmployeeInput(BaseModel):
    email: str


class LookupEmployeeOutput(BaseModel):
    found: bool
    personnel_number: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    department: str | None = None
    position: str | None = None


class SapS4Connector(Connector):
    key = "sap_s4"
    name = "SAP S/4HANA"
    description = "Purchasing, budget control and HR master data."

    @action("check_budget", input=CheckBudgetInput, output=CheckBudgetOutput, title="Check budget / cost center",
            description="Returns available budget for a cost center and whether it covers the amount.")
    def check_budget(self, inp: CheckBudgetInput, ctx: ConnectorContext) -> CheckBudgetOutput:
        raise NotImplementedError

    @action("create_purchase_requisition", input=CreatePurchaseRequisitionInput,
            output=CreatePurchaseRequisitionOutput, title="Create purchase requisition")
    def create_purchase_requisition(self, inp: CreatePurchaseRequisitionInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("create_purchase_order", input=CreatePurchaseOrderInput, output=CreatePurchaseOrderOutput,
            title="Create purchase order", description="Creates a PO and commits the amount on the cost center.")
    def create_purchase_order(self, inp: CreatePurchaseOrderInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("create_employee", input=CreateEmployeeInput, output=CreateEmployeeOutput,
            title="Create employee record")
    def create_employee(self, inp: CreateEmployeeInput, ctx: ConnectorContext):
        raise NotImplementedError

    @action("lookup_employee", input=LookupEmployeeInput, output=LookupEmployeeOutput,
            title="Look up employee record")
    def lookup_employee(self, inp: LookupEmployeeInput, ctx: ConnectorContext):
        raise NotImplementedError
