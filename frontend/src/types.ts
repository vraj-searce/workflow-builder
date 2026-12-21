export type Role = 'requester' | 'approver' | 'admin'

export interface User {
  id: number
  name: string
  email: string
  role: Role
  title: string | null
  department: string | null
  manager_id: number | null
}

export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'select'

export interface FormField {
  name: string
  label?: string
  type: FieldType
  required?: boolean
  options?: string[]
  example?: string | number
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type NodeConfig = Record<string, any>

export interface NodeData extends Record<string, unknown> {
  label: string
  config: NodeConfig
  hasError?: boolean
  runStatus?: string
  /** Run view: off the hovered step's path. */
  dim?: boolean
  /** Run view: the hovered step. */
  highlight?: boolean
}

export interface DefNode {
  id: string
  type: string
  position: { x: number; y: number }
  data: { label: string; config: NodeConfig }
}

export interface DefEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
}

export interface Definition {
  nodes: DefNode[]
  edges: DefEdge[]
}

export interface WorkflowSummary {
  id: number
  name: string
  description: string | null
  current_version: number
  created_at: string
  updated_at: string
}

export interface Workflow extends WorkflowSummary {
  definition: Definition
}

export interface Version {
  id: number
  version: number
  note: string | null
  created_at: string
  created_by_id: number | null
}

export interface ValidationIssue {
  node_id: string | null
  message: string
}

export interface Step {
  id: number
  seq: number
  node_id: string
  node_type: string
  node_label: string | null
  status: string
  input: Record<string, unknown> | null
  output: Record<string, unknown> | null
  branch: string | null
  error: string | null
  started_at: string
  finished_at: string | null
}

export interface Task {
  id: number
  run_id: number
  node_id: string
  kind: 'approval' | 'form'
  title: string
  instructions: string | null
  assignee_user_id: number | null
  assignee_role: string | null
  assignee_email: string | null
  fields: FormField[] | null
  status: string
  decision: string | null
  comment: string | null
  response: Record<string, unknown> | null
  completed_by_id: number | null
  created_at: string
  completed_at: string | null
  workflow_name: string | null
  run_input: Record<string, unknown> | null
  can_act: boolean
}

export interface RunSummary {
  id: number
  workflow_id: number
  workflow_name: string
  version: number
  status: string
  outcome: string | null
  current_node_id: string | null
  started_by: User | null
  started_at: string
  finished_at: string | null
  parent_run_id: number | null
  error: string | null
  /** What the requester submitted. */
  input: Record<string, unknown> | null
  /** Label of the step the run is on, from the revision it runs. */
  current_step: string | null
}

export interface RunDetail extends RunSummary {
  context: Record<string, unknown>
  definition: Definition
  steps: Step[]
  tasks: Task[]
  children: RunSummary[]
}

export interface JsonSchema {
  type?: string
  properties?: Record<string, { type?: string; title?: string; description?: string; default?: unknown; anyOf?: { type?: string }[]; format?: string }>
  required?: string[]
}

export interface ActionCatalog {
  name: string
  title: string
  description: string
  input_schema: JsonSchema
  output_schema: JsonSchema
}

export interface ConnectorCatalog {
  key: string
  name: string
  description: string
  implementation: string
  actions: ActionCatalog[]
}

export interface MockRecord {
  id: number
  system: string
  entity: string
  external_id: string
  data: Record<string, unknown>
  run_id: number | null
  created_at: string
  updated_at: string
}
