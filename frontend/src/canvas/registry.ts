/**
 * Front-end registry of node types: palette entry, look, branches and default config.
 * Adding a node type = an entry here + a config form in ConfigPanel.tsx + a handler in
 * backend/app/engine/nodes.py. Branch ids must match the handler's `branches`.
 */
import {
  CheckCircle2, Clock, FileInput, GitBranch, Mail, Play, Plug, Square, Workflow as WorkflowIcon, type LucideIcon,
} from 'lucide-react'
import type { ConnectorCatalog, NodeConfig, User, WorkflowSummary } from '../types'

export interface Branch { id: string; label: string }

export interface NodeMeta {
  connectors: ConnectorCatalog[]
  users: User[]
  workflows: WorkflowSummary[]
}

export interface NodeTypeDef {
  type: string
  label: string
  description: string
  icon: LucideIcon
  /** Tailwind classes for the icon cell: black for terminals, blue wash for human steps, outline for automatic ones. */
  chip: string
  /** Empty = terminal node; one entry with id 'default' = single unlabeled output. */
  branches: Branch[]
  defaultLabel: string
  defaultConfig: () => NodeConfig
  summary: (config: NodeConfig, meta: NodeMeta) => string
  /** Human steps pause the run until someone acts. */
  human?: boolean
  /** Output keys other nodes can reference as {{ nodes.<id>.<key> }}. */
  outputs: (config: NodeConfig, meta: NodeMeta) => string[]
}

const DEFAULT: Branch[] = [{ id: 'default', label: '' }]

function assigneeSummary(c: NodeConfig, meta: NodeMeta) {
  switch (c.assignee_type) {
    case 'user': return meta.users.find((u) => u.id === Number(c.assignee_user_id))?.name ?? 'No assignee'
    case 'role': return `Any ${c.assignee_role ?? '…'}`
    case 'initiator_manager': return "Initiator's manager"
    case 'expression': return c.assignee_expression || 'No assignee'
    default: return 'No assignee'
  }
}

export const NODE_TYPES: Record<string, NodeTypeDef> = {
  trigger: {
    type: 'trigger', label: 'Trigger', description: 'Starts the workflow, manually or from a form.',
    icon: Play, chip: 'bg-black text-white', branches: DEFAULT, defaultLabel: 'Start',
    defaultConfig: () => ({ trigger_type: 'form', fields: [] }),
    summary: (c) => c.trigger_type === 'form' ? `Form · ${(c.fields ?? []).length} fields` : 'Manual start',
    outputs: (c) => (c.fields ?? []).map((f: { name: string }) => f.name),
  },
  form_input: {
    type: 'form_input', human: true, label: 'Form input', description: 'Pause and ask someone to fill in fields.',
    icon: FileInput, chip: 'bg-wash text-blue-deep', branches: DEFAULT, defaultLabel: 'Collect details',
    defaultConfig: () => ({ title: '', assignee_type: 'initiator_manager', fields: [] }),
    summary: (c, m) => `${assigneeSummary(c, m)} · ${(c.fields ?? []).length} fields`,
    outputs: (c) => [...(c.fields ?? []).map((f: { name: string }) => f.name), 'submitted_by'],
  },
  approval: {
    type: 'approval', human: true, label: 'Approval', description: 'Pause until the assignee approves or rejects.',
    icon: CheckCircle2, chip: 'bg-wash text-blue-deep',
    branches: [{ id: 'approved', label: 'Approved' }, { id: 'rejected', label: 'Rejected' }],
    defaultLabel: 'Approval', defaultConfig: () => ({ title: '', instructions: '', assignee_type: 'initiator_manager' }),
    summary: assigneeSummary,
    outputs: () => ['decision', 'comment', 'decided_by', 'decided_at'],
  },
  condition: {
    type: 'condition', label: 'Condition', description: 'If / else on values from the run.',
    icon: GitBranch, chip: 'bg-white text-ink ring-1 ring-inset ring-rule-strong',
    branches: [{ id: 'true', label: 'Yes' }, { id: 'false', label: 'No' }],
    defaultLabel: 'Condition', defaultConfig: () => ({ match: 'all', rules: [{ left: '', op: 'eq', right: '' }] }),
    summary: (c) => (c.rules ?? []).map((r: { left: string; op: string; right: string }) =>
      `${r.left.replace(/[{}]/g, '').trim()} ${OP_SYMBOL[r.op] ?? r.op} ${r.right ?? ''}`).join(c.match === 'any' ? ' or ' : ' and '),
    outputs: () => ['result'],
  },
  connector_action: {
    type: 'connector_action', label: 'Connector action', description: 'Call an SAP or Zoho operation.',
    icon: Plug, chip: 'bg-white text-ink ring-1 ring-inset ring-rule-strong', branches: DEFAULT, defaultLabel: 'Connector action',
    defaultConfig: () => ({ connector: '', action: '', inputs: {} }),
    summary: (c, m) => {
      const conn = m.connectors.find((x) => x.key === c.connector)
      const action = conn?.actions.find((a) => a.name === c.action)
      return conn ? `${conn.name} · ${action?.title ?? 'choose action'}` : 'Choose a connector'
    },
    outputs: (c, m) => Object.keys(m.connectors.find((x) => x.key === c.connector)?.actions
      .find((a) => a.name === c.action)?.output_schema.properties ?? {}),
  },
  notification: {
    type: 'notification', label: 'Notification', description: 'Send an email (mocked to the outbox).',
    icon: Mail, chip: 'bg-white text-ink ring-1 ring-inset ring-rule-strong', branches: DEFAULT, defaultLabel: 'Notify',
    defaultConfig: () => ({ to: '{{ initiator.email }}', subject: '', body: '' }),
    summary: (c) => `To ${c.to || '…'}`,
    outputs: () => ['message_id', 'to'],
  },
  delay: {
    type: 'delay', label: 'Delay', description: 'Wait for a fixed time, then continue.',
    icon: Clock, chip: 'bg-white text-ink ring-1 ring-inset ring-rule-strong', branches: DEFAULT, defaultLabel: 'Wait',
    defaultConfig: () => ({ seconds: 30 }),
    summary: (c) => `Wait ${c.seconds ?? 0}s`,
    outputs: () => ['waited_seconds', 'resumed_at'],
  },
  subworkflow: {
    type: 'subworkflow', label: 'Sub-workflow', description: 'Run another workflow and wait for it.',
    icon: WorkflowIcon, chip: 'bg-white text-ink ring-1 ring-inset ring-rule-strong', branches: DEFAULT, defaultLabel: 'Run workflow',
    defaultConfig: () => ({ workflow_id: null, inputs: {} }),
    summary: (c, m) => m.workflows.find((w) => w.id === Number(c.workflow_id))?.name ?? 'Choose a workflow',
    outputs: () => ['child_run_id', 'status', 'outcome', 'output'],
  },
  end: {
    type: 'end', label: 'End', description: 'Finish the run with an outcome.',
    icon: Square, chip: 'bg-black text-white', branches: [], defaultLabel: 'End',
    defaultConfig: () => ({ outcome: 'completed' }),
    summary: (c) => `Outcome: ${c.outcome || 'completed'}`,
    outputs: () => ['outcome'],
  },
}

export const PALETTE_ORDER = ['trigger', 'form_input', 'approval', 'condition', 'connector_action', 'notification', 'delay', 'subworkflow', 'end']

export const OP_SYMBOL: Record<string, string> = {
  eq: '=', neq: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', contains: 'contains',
  is_true: 'is true', is_false: 'is false', is_empty: 'is empty', not_empty: 'is set',
}
export const UNARY_OPS = ['is_true', 'is_false', 'is_empty', 'not_empty']
