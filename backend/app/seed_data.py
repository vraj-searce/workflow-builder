"""Definitions for the demo workflows. Kept as plain dicts: the same JSON the canvas saves."""

from typing import Any

COST_CENTER_OPTIONS = ["CC-1000", "CC-2000", "CC-3000", "CC-4000"]


def node(id: str, type: str, label: str, x: int, y: int, **config: Any) -> dict[str, Any]:
    return {"id": id, "type": type, "position": {"x": x, "y": y}, "data": {"label": label, "config": config}}


def edge(source: str, target: str, handle: str | None = None) -> dict[str, Any]:
    return {"id": f"e-{source}-{handle or 'out'}-{target}", "source": source, "target": target, "sourceHandle": handle}


def it_procurement(finance_user_id: int) -> dict[str, Any]:
    main, side = 300, 680
    nodes = [
        node("request", "trigger", "Hardware / software request", main, 0, trigger_type="form", fields=[
            {"name": "item", "label": "Item requested", "type": "text", "required": True,
             "example": "MacBook Pro 14\" (32 GB)"},
            {"name": "category", "label": "Category", "type": "select", "required": True,
             "options": ["Hardware", "Software", "Services"], "example": "Hardware"},
            {"name": "amount", "label": "Total estimated cost (USD)", "type": "number", "required": True,
             "example": 2400},
            {"name": "vendor_name", "label": "Preferred vendor", "type": "text", "required": True,
             "example": "Northwind Hardware"},
            {"name": "cost_center", "label": "Cost center", "type": "select", "required": True,
             "options": COST_CENTER_OPTIONS, "example": "CC-1000"},
            {"name": "justification", "label": "Business justification", "type": "textarea",
             "example": "Current laptop is 5 years old and cannot run the build toolchain."},
            {"name": "manager_email", "label": "Approving manager email (optional, defaults to your manager)",
             "type": "text"},
        ]),
        node("needs_approval", "condition", "Amount ≥ $1,000?", main, 180, match="all",
             rules=[{"left": "{{ input.amount }}", "op": "gte", "right": "1000"}]),
        node("manager_approval", "approval", "Manager approval", main, 360,
             title="Approve purchase: {{ input.item }}",
             instructions="{{ initiator.name }} requests {{ input.item }} ({{ input.category }}) for "
                          "${{ input.amount }} on {{ input.cost_center }}.\nJustification: {{ input.justification }}",
             assignee_type="expression", assignee_expression="{{ input.manager_email || initiator.manager_email }}"),
        node("needs_finance", "condition", "Amount ≥ $10,000?", main, 540, match="all",
             rules=[{"left": "{{ input.amount }}", "op": "gte", "right": "10000"}]),
        node("finance_approval", "approval", "Finance approval", main - 320, 720,
             title="Finance sign-off: {{ input.item }} (${{ input.amount }})",
             instructions="Manager approved. Amount exceeds the $10,000 finance threshold.\n"
                          "Cost center: {{ input.cost_center }}. Vendor: {{ input.vendor_name }}.",
             assignee_type="user", assignee_user_id=finance_user_id),
        node("budget_check", "connector_action", "SAP: check budget", main, 900, connector="sap_s4",
             action="check_budget", inputs={"cost_center": "{{ input.cost_center }}", "amount": "{{ input.amount }}"}),
        node("budget_ok", "condition", "Budget available?", main, 1080, match="all",
             rules=[{"left": "{{ nodes.budget_check.sufficient }}", "op": "is_true", "right": ""}]),
        node("create_pr", "connector_action", "SAP: create purchase requisition", main, 1260, connector="sap_s4",
             action="create_purchase_requisition", inputs={
                 "cost_center": "{{ input.cost_center }}", "description": "{{ input.item }}", "quantity": 1,
                 "unit_price": "{{ input.amount }}", "currency": "USD", "requester_email": "{{ initiator.email }}"}),
        node("create_po", "connector_action", "SAP: create purchase order", main, 1440, connector="sap_s4",
             action="create_purchase_order", inputs={
                 "cost_center": "{{ input.cost_center }}", "vendor_name": "{{ input.vendor_name }}",
                 "description": "{{ input.item }}", "quantity": 1, "unit_price": "{{ input.amount }}",
                 "currency": "USD", "pr_number": "{{ nodes.create_pr.pr_number }}"}),
        node("zoho_vendor", "connector_action", "Zoho: create / find vendor", main, 1620, connector="zoho",
             action="create_vendor", inputs={"vendor_name": "{{ input.vendor_name }}"}),
        node("zoho_po", "connector_action", "Zoho: sync purchase order", main, 1800, connector="zoho",
             action="sync_purchase_order", inputs={
                 "po_number": "{{ nodes.create_po.po_number }}", "vendor_id": "{{ nodes.zoho_vendor.vendor_id }}",
                 "amount": "{{ nodes.create_po.net_value }}", "currency": "USD", "description": "{{ input.item }}"}),
        node("notify_done", "notification", "Notify requester: ordered", main, 1980, to="{{ initiator.email }}",
             subject="Ordered: {{ input.item }} (PO {{ nodes.create_po.po_number }})",
             body="Hi {{ initiator.name }},\n\nYour request for {{ input.item }} was approved and ordered.\n"
                  "SAP PO: {{ nodes.create_po.po_number }} (PR {{ nodes.create_pr.pr_number }})\n"
                  "Zoho PO: {{ nodes.zoho_po.purchaseorder_number }}\n"
                  "Expected delivery: {{ nodes.create_po.delivery_date }}"),
        node("end_ordered", "end", "Ordered", main, 2160, outcome="ordered"),
        node("notify_rejected", "notification", "Notify requester: rejected", side, 720, to="{{ initiator.email }}",
             subject="Request not approved: {{ input.item }}",
             body="Hi {{ initiator.name }},\n\nYour request for {{ input.item }} was not approved.\n"
                  "Manager comment: {{ nodes.manager_approval.comment || 'none' }}\n"
                  "Finance comment: {{ nodes.finance_approval.comment || 'n/a' }}"),
        node("end_rejected", "end", "Rejected", side, 900, outcome="rejected"),
        node("notify_budget", "notification", "Notify requester: no budget", side, 1260, to="{{ initiator.email }}",
             subject="Insufficient budget for {{ input.item }}",
             body="Cost center {{ input.cost_center }} has ${{ nodes.budget_check.available }} available, "
                  "which does not cover ${{ input.amount }}. Please choose another cost center or contact Finance."),
        node("end_budget", "end", "Insufficient budget", side, 1440, outcome="insufficient_budget"),
    ]
    edges = [
        edge("request", "needs_approval"),
        edge("needs_approval", "manager_approval", "true"),
        edge("needs_approval", "budget_check", "false"),
        edge("manager_approval", "needs_finance", "approved"),
        edge("manager_approval", "notify_rejected", "rejected"),
        edge("needs_finance", "finance_approval", "true"),
        edge("needs_finance", "budget_check", "false"),
        edge("finance_approval", "budget_check", "approved"),
        edge("finance_approval", "notify_rejected", "rejected"),
        edge("budget_check", "budget_ok"),
        edge("budget_ok", "create_pr", "true"),
        edge("budget_ok", "notify_budget", "false"),
        edge("create_pr", "create_po"),
        edge("create_po", "zoho_vendor"),
        edge("zoho_vendor", "zoho_po"),
        edge("zoho_po", "notify_done"),
        edge("notify_done", "end_ordered"),
        edge("notify_rejected", "end_rejected"),
        edge("notify_budget", "end_budget"),
    ]
    return {"nodes": nodes, "edges": edges}


def employee_onboarding(procurement_workflow_id: int) -> dict[str, Any]:
    main, side = 300, 680
    nodes = [
        node("new_joiner", "trigger", "HR: new joiner form", main, 0, trigger_type="form", fields=[
            {"name": "first_name", "label": "First name", "type": "text", "required": True, "example": "Priya"},
            {"name": "last_name", "label": "Last name", "type": "text", "required": True, "example": "Nair"},
            {"name": "email", "label": "Work email", "type": "text", "required": True,
             "example": "priya.nair@acme.example"},
            {"name": "department", "label": "Department", "type": "select", "required": True,
             "options": ["IT", "Finance", "HR", "Operations", "Sales"], "example": "IT"},
            {"name": "position", "label": "Position", "type": "text", "required": True, "example": "Data Engineer"},
            {"name": "start_date", "label": "Start date", "type": "date", "required": True, "example": "2027-01-11"},
            {"name": "manager_email", "label": "Hiring manager email", "type": "text", "required": True,
             "example": "marcus.manager@acme.example"},
            {"name": "cost_center", "label": "Cost center", "type": "select", "required": True,
             "options": COST_CENTER_OPTIONS, "example": "CC-1000"},
        ]),
        node("sap_employee", "connector_action", "SAP: create employee record", main, 180, connector="sap_s4",
             action="create_employee", inputs={
                 "first_name": "{{ input.first_name }}", "last_name": "{{ input.last_name }}",
                 "email": "{{ input.email }}", "department": "{{ input.department }}",
                 "position": "{{ input.position }}", "start_date": "{{ input.start_date }}",
                 "manager_email": "{{ input.manager_email }}", "cost_center": "{{ input.cost_center }}"}),
        node("zoho_user", "connector_action", "Zoho: create directory user", main, 360, connector="zoho",
             action="create_user", inputs={
                 "email": "{{ input.email }}", "first_name": "{{ input.first_name }}",
                 "last_name": "{{ input.last_name }}", "department": "{{ input.department }}"}),
        node("equipment", "form_input", "Manager: choose equipment", main, 540,
             title="Choose equipment for {{ input.first_name }} {{ input.last_name }}",
             instructions="{{ input.first_name }} joins as {{ input.position }} on {{ input.start_date }}. "
                          "Pick a laptop and accessories; this starts an IT procurement request.",
             assignee_type="expression", assignee_expression="{{ input.manager_email }}",
             fields=[
                 {"name": "laptop_model", "label": "Laptop", "type": "select", "required": True,
                  "options": ["MacBook Pro 14\"", "Dell Latitude 7450", "Lenovo ThinkPad X1 Carbon"]},
                 {"name": "accessories", "label": "Accessories", "type": "textarea"},
                 {"name": "estimated_cost", "label": "Estimated total cost (USD)", "type": "number", "required": True},
                 {"name": "vendor_name", "label": "Vendor", "type": "select", "required": True,
                  "options": ["Northwind Hardware", "Contoso Software"]},
             ]),
        node("procurement", "subworkflow", "Run IT procurement", main, 720, workflow_id=procurement_workflow_id,
             inputs={
                 "item": "{{ nodes.equipment.laptop_model }} for {{ input.first_name }} {{ input.last_name }}",
                 "category": "Hardware",
                 "amount": "{{ nodes.equipment.estimated_cost }}",
                 "vendor_name": "{{ nodes.equipment.vendor_name }}",
                 "cost_center": "{{ input.cost_center }}",
                 "justification": "New joiner starting {{ input.start_date }}. Accessories: "
                                  "{{ nodes.equipment.accessories || 'none' }}",
                 "manager_email": "{{ input.manager_email }}",
             }),
        node("manager_confirm", "approval", "Manager: confirm onboarding", main, 900,
             title="Confirm onboarding for {{ input.first_name }} {{ input.last_name }}",
             instructions="SAP personnel no. {{ nodes.sap_employee.personnel_number }}, Zoho user "
                          "{{ nodes.zoho_user.zuid }}. Equipment request outcome: {{ nodes.procurement.outcome }} "
                          "(PO {{ nodes.procurement.output.create_po.po_number || 'none' }}).",
             assignee_type="expression", assignee_expression="{{ input.manager_email }}"),
        node("wait_day_one", "delay", "Wait for day one (demo: 15s)", main, 1080, seconds=15),
        node("notify_welcome", "notification", "Notify new joiner + manager", main, 1260,
             to="{{ input.email }}, {{ input.manager_email }}",
             subject="Welcome aboard, {{ input.first_name }}!",
             body="Hi {{ input.first_name }},\n\nWelcome to the {{ input.department }} team. "
                  "Your accounts are ready (personnel no. {{ nodes.sap_employee.personnel_number }}).\n"
                  "Your equipment is on its way: PO {{ nodes.procurement.output.create_po.po_number || 'pending' }}."),
        node("end_done", "end", "Onboarded", main, 1440, outcome="onboarded"),
        node("notify_hr", "notification", "Notify HR: on hold", side, 1080, to="{{ initiator.email }}",
             subject="Onboarding on hold: {{ input.first_name }} {{ input.last_name }}",
             body="The hiring manager did not confirm onboarding. Comment: "
                  "{{ nodes.manager_confirm.comment || 'none' }}"),
        node("end_hold", "end", "On hold", side, 1260, outcome="on_hold"),
    ]
    edges = [
        edge("new_joiner", "sap_employee"),
        edge("sap_employee", "zoho_user"),
        edge("zoho_user", "equipment"),
        edge("equipment", "procurement"),
        edge("procurement", "manager_confirm"),
        edge("manager_confirm", "wait_day_one", "approved"),
        edge("manager_confirm", "notify_hr", "rejected"),
        edge("wait_day_one", "notify_welcome"),
        edge("notify_welcome", "end_done"),
        edge("notify_hr", "end_hold"),
    ]
    return {"nodes": nodes, "edges": edges}


USERS = [
    # (key, name, email, role, title, department, manager_key)
    ("alice", "Alice Admin", "alice.admin@acme.example", "admin", "Workflow Administrator", "IT", None),
    ("marcus", "Marcus Manager", "marcus.manager@acme.example", "approver", "Engineering Manager", "IT", None),
    ("fiona", "Fiona Finance", "fiona.finance@acme.example", "approver", "Finance Controller", "Finance", None),
    ("hannah", "Hannah HR", "hannah.hr@acme.example", "requester", "HR Business Partner", "HR", "marcus"),
    ("riya", "Riya Requester", "riya.requester@acme.example", "requester", "Software Engineer", "IT", "marcus"),
]
