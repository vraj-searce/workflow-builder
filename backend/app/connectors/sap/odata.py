"""Sketch of a real SAP S/4HANA implementation (not wired up).

Swap it in by implementing the methods below and registering it in ``app/connectors/__init__.py``
when ``SAP_CONNECTOR_MODE=odata``. Each method maps to a standard S/4HANA OData service:

* check_budget                -> API_CONTROLLINGAREA / budget availability (or a custom CDS view)
* create_purchase_requisition -> API_PURCHASEREQ_PROCESS_SRV  POST /A_PurchaseRequisitionHeader
* create_purchase_order       -> API_PURCHASEORDER_PROCESS_SRV POST /A_PurchaseOrder
* create_employee / lookup    -> SuccessFactors Employee Central or API_BUSINESS_PARTNER

Writes need a CSRF token: GET with ``x-csrf-token: fetch`` first, then send it back on the POST.
"""

from app.connectors.sap.base import SapS4Connector


class ODataSapS4Connector(SapS4Connector):
    implementation = "odata"

    def __init__(self, base_url: str, username: str, password: str):
        self.base_url = base_url.rstrip("/")
        self.auth = (username, password)
        # e.g. self.http = httpx.Client(base_url=self.base_url, auth=self.auth, timeout=30)

    # def create_purchase_order(self, inp, ctx):
    #     token = self.http.get("/sap/opu/odata/sap/API_PURCHASEORDER_PROCESS_SRV/",
    #                           headers={"x-csrf-token": "fetch"}).headers["x-csrf-token"]
    #     resp = self.http.post(".../A_PurchaseOrder", json=to_odata(inp), headers={"x-csrf-token": token})
    #     resp.raise_for_status()
    #     d = resp.json()["d"]
    #     return CreatePurchaseOrderOutput(po_number=d["PurchaseOrder"], ...)
