import type { Node } from '@xyflow/react'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../api'
import { inputCls, Label, monoInputCls } from '../components/ui'
import type { FieldType, FormField, NodeConfig, NodeData } from '../types'
import { NODE_TYPES, OP_SYMBOL, UNARY_OPS } from './registry'
import { NodeMetaContext } from './WorkflowNode'

type Patch = { label?: string; config?: NodeConfig }

export function ConfigPanel({ node, nodes, readOnly, workflowId, onChange }: {
  node: Node<NodeData>
  nodes: Node<NodeData>[]
  readOnly: boolean
  workflowId?: number
  onChange: (id: string, patch: Patch) => void
}) {
  const def = NODE_TYPES[node.type ?? '']
  const config = node.data.config ?? {}
  const set = (patch: NodeConfig) => onChange(node.id, { config: { ...config, ...patch } })
  const Form = FORMS[node.type ?? '']

  return (
    <div className="space-y-5">
    <fieldset disabled={readOnly} className="space-y-4">
      <div className="-mx-5 mb-1 flex items-center gap-3 border-b border-rule px-5 pb-4">
        {def && <span className={`grid h-10 w-10 shrink-0 place-items-center ${def.chip}`}><def.icon size={18} strokeWidth={1.75} /></span>}
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-deep">{def?.label ?? node.type}</div>
          <div className="truncate font-display text-[17px] font-medium leading-tight text-black">{node.data.label || 'Untitled step'}</div>
          <div className="font-mono text-[11px] text-ink-3">{node.id}</div>
        </div>
      </div>
      <Field label="Label">
        <input className={inputCls} value={node.data.label} onChange={(e) => onChange(node.id, { label: e.target.value })} />
      </Field>
      {Form && <Form config={config} set={set} nodeId={node.id} workflowId={workflowId} />}
    </fieldset>
    <Variables nodes={nodes} currentId={node.id} />
    </div>
  )
}

interface FormProps { config: NodeConfig; set: (p: NodeConfig) => void; nodeId: string; workflowId?: number }

const FORMS: Record<string, (p: FormProps) => ReactNode> = {
  trigger: ({ config, set }) => (
    <>
      <Field label="Started by">
        <select className={inputCls} value={config.trigger_type ?? 'manual'} onChange={(e) => set({ trigger_type: e.target.value })}>
          <option value="manual">Manual (no input)</option>
          <option value="form">Form submission</option>
        </select>
      </Field>
      {config.trigger_type === 'form' && <FieldsEditor fields={config.fields ?? []} onChange={(fields) => set({ fields })} />}
    </>
  ),

  form_input: ({ config, set }) => (
    <>
      <Field label="Task title" hint="templates allowed">
        <input className={inputCls} value={config.title ?? ''} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="Instructions">
        <textarea className={inputCls} rows={3} value={config.instructions ?? ''} onChange={(e) => set({ instructions: e.target.value })} />
      </Field>
      <AssigneeEditor config={config} set={set} />
      <FieldsEditor fields={config.fields ?? []} onChange={(fields) => set({ fields })} />
    </>
  ),

  approval: ({ config, set }) => (
    <>
      <Field label="Task title" hint="templates allowed">
        <input className={inputCls} value={config.title ?? ''} onChange={(e) => set({ title: e.target.value })} placeholder="Approve {{ input.item }}" />
      </Field>
      <Field label="Instructions for the approver">
        <textarea className={inputCls} rows={4} value={config.instructions ?? ''} onChange={(e) => set({ instructions: e.target.value })} />
      </Field>
      <AssigneeEditor config={config} set={set} />
    </>
  ),

  condition: ({ config, set }) => {
    const rules: { left: string; op: string; right: string }[] = config.rules ?? []
    const update = (i: number, patch: Partial<(typeof rules)[number]>) =>
      set({ rules: rules.map((r, j) => (i === j ? { ...r, ...patch } : r)) })
    return (
      <>
        <Field label="Go down 'Yes' when">
          <select className={inputCls} value={config.match ?? 'all'} onChange={(e) => set({ match: e.target.value })}>
            <option value="all">all rules match</option>
            <option value="any">any rule matches</option>
          </select>
        </Field>
        {rules.map((r, i) => (
          <div key={i} className="space-y-1.5 border border-rule bg-paper p-2.5">
            <input className={monoInputCls} placeholder="{{ input.amount }}" value={r.left}
              onChange={(e) => update(i, { left: e.target.value })} />
            <div className="flex gap-1.5">
              <select className={inputCls} value={r.op} onChange={(e) => update(i, { op: e.target.value })}>
                {Object.entries(OP_SYMBOL).map(([op, sym]) => <option key={op} value={op}>{sym}</option>)}
              </select>
              {!UNARY_OPS.includes(r.op) && (
                <input className={inputCls} placeholder="value" value={r.right ?? ''} onChange={(e) => update(i, { right: e.target.value })} />
              )}
              <IconButton title="Remove rule" onClick={() => set({ rules: rules.filter((_, j) => j !== i) })}><Trash2 size={14} /></IconButton>
            </div>
          </div>
        ))}
        <AddButton onClick={() => set({ rules: [...rules, { left: '', op: 'eq', right: '' }] })}>Add rule</AddButton>
      </>
    )
  },

  connector_action: function ConnectorForm({ config, set }) {
    const { connectors } = useContext(NodeMetaContext)
    const connector = connectors.find((c) => c.key === config.connector)
    const action = connector?.actions.find((a) => a.name === config.action)
    const props = action?.input_schema.properties ?? {}
    const required = action?.input_schema.required ?? []
    const inputs: Record<string, unknown> = config.inputs ?? {}
    return (
      <>
        <Field label="Connector">
          <select className={inputCls} value={config.connector ?? ''} onChange={(e) => set({ connector: e.target.value, action: '', inputs: {} })}>
            <option value="">Choose…</option>
            {connectors.map((c) => <option key={c.key} value={c.key}>{c.name} ({c.implementation})</option>)}
          </select>
        </Field>
        {connector && (
          <Field label="Action">
            <select className={inputCls} value={config.action ?? ''} onChange={(e) => set({ action: e.target.value, inputs: {} })}>
              <option value="">Choose…</option>
              {connector.actions.map((a) => <option key={a.name} value={a.name}>{a.title}</option>)}
            </select>
          </Field>
        )}
        {action?.description && <p className="text-[12.5px] leading-relaxed text-ink-3">{action.description}</p>}
        {Object.keys(props).length > 0 && (
          <div className="space-y-2.5 border border-rule p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2">Input mapping</div>
            {Object.entries(props).map(([name, p]) => (
              <Field key={name} label={<>{p.title ?? name}{required.includes(name) && <span className="text-stop"> *</span>}</>}
                hint={schemaType(p)}>
                <input className={monoInputCls} value={String(inputs[name] ?? '')}
                  placeholder={p.description ?? (p.default !== undefined && p.default !== null ? `default: ${p.default}` : '{{ input.… }}')}
                  onChange={(e) => set({ inputs: { ...inputs, [name]: e.target.value } })} />
              </Field>
            ))}
          </div>
        )}
      </>
    )
  },

  notification: ({ config, set }) => (
    <>
      <Field label="To" hint="comma-separated, templates allowed">
        <input className={monoInputCls} value={config.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
      </Field>
      <Field label="Subject">
        <input className={inputCls} value={config.subject ?? ''} onChange={(e) => set({ subject: e.target.value })} />
      </Field>
      <Field label="Body">
        <textarea className={inputCls} rows={6} value={config.body ?? ''} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <p className="text-[12.5px] leading-relaxed text-ink-3">Emails are mocked: they appear under Mock systems → Email outbox.</p>
    </>
  ),

  delay: ({ config, set }) => (
    <Field label="Wait (seconds)">
      <input className={inputCls} type="number" min={1} value={config.seconds ?? ''} onChange={(e) => set({ seconds: Number(e.target.value) })} />
    </Field>
  ),

  subworkflow: function SubWorkflowForm({ config, set, workflowId }) {
    const { workflows } = useContext(NodeMetaContext)
    const [fields, setFields] = useState<FormField[]>([])
    useEffect(() => {
      if (!config.workflow_id) return setFields([])
      api.startForm(Number(config.workflow_id)).then((r) => setFields(r.fields)).catch(() => setFields([]))
    }, [config.workflow_id])
    const inputs: Record<string, unknown> = config.inputs ?? {}
    return (
      <>
        <Field label="Workflow to run">
          <select className={inputCls} value={config.workflow_id ?? ''} onChange={(e) => set({ workflow_id: e.target.value ? Number(e.target.value) : null, inputs: {} })}>
            <option value="">Choose…</option>
            {workflows.filter((w) => w.id !== workflowId).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
        {fields.length > 0 && (
          <div className="space-y-2.5 border border-rule p-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2">Pass into its trigger form</div>
            {fields.map((f) => (
              <Field key={f.name} label={<>{f.label || f.name}{f.required && <span className="text-stop"> *</span>}</>}>
                <input className={monoInputCls} value={String(inputs[f.name] ?? '')}
                  onChange={(e) => set({ inputs: { ...inputs, [f.name]: e.target.value } })} />
              </Field>
            ))}
          </div>
        )}
        <p className="text-[12.5px] leading-relaxed text-ink-3">This step waits until the other workflow finishes. Its outcome is available as <code>outcome</code>.</p>
      </>
    )
  },

  end: ({ config, set }) => (
    <Field label="Outcome" hint="shown on the run, e.g. approved, rejected">
      <input className={inputCls} value={config.outcome ?? ''} onChange={(e) => set({ outcome: e.target.value })} />
    </Field>
  ),
}

// ---- building blocks ------------------------------------------------------------------------------
function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <label className="block"><Label hint={hint}>{label}</Label>{children}</label>
}

function IconButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} aria-label={props.title} className="grid h-9 w-9 shrink-0 place-items-center rounded-sq text-ink-3 transition-colors hover:bg-stop/[0.06] hover:text-stop" />
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-blue hover:text-blue-deep">
      <Plus size={14} /> {children}
    </button>
  )
}

function schemaType(p: { type?: string; anyOf?: { type?: string }[]; format?: string }) {
  const t = p.type ?? p.anyOf?.map((a) => a.type).filter((x) => x !== 'null').join(' | ')
  return p.format ? `${t} (${p.format})` : t
}

function AssigneeEditor({ config, set }: { config: NodeConfig; set: (p: NodeConfig) => void }) {
  const { users } = useContext(NodeMetaContext)
  const kind = config.assignee_type ?? 'user'
  return (
    <div className="space-y-2 border border-rule p-3">
      <Field label="Assigned to">
        <select className={inputCls} value={kind} onChange={(e) => set({ assignee_type: e.target.value })}>
          <option value="user">A specific person</option>
          <option value="initiator_manager">The initiator's manager</option>
          <option value="role">Anyone with a role</option>
          <option value="expression">Email from the run (template)</option>
        </select>
      </Field>
      {kind === 'user' && (
        <select className={inputCls} value={config.assignee_user_id ?? ''} onChange={(e) => set({ assignee_user_id: Number(e.target.value) || null })}>
          <option value="">Choose a person…</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.title}</option>)}
        </select>
      )}
      {kind === 'role' && (
        <select className={inputCls} value={config.assignee_role ?? ''} onChange={(e) => set({ assignee_role: e.target.value })}>
          <option value="">Choose a role…</option>
          <option value="approver">approver</option>
          <option value="admin">admin</option>
          <option value="requester">requester</option>
        </select>
      )}
      {kind === 'expression' && (
        <input className={monoInputCls} placeholder="{{ input.manager_email || initiator.manager_email }}"
          value={config.assignee_expression ?? ''} onChange={(e) => set({ assignee_expression: e.target.value })} />
      )}
    </div>
  )
}

const FIELD_TYPES: FieldType[] = ['text', 'textarea', 'number', 'date', 'select']

function FieldsEditor({ fields, onChange }: { fields: FormField[]; onChange: (f: FormField[]) => void }) {
  const update = (i: number, patch: Partial<FormField>) => onChange(fields.map((f, j) => (i === j ? { ...f, ...patch } : f)))
  return (
    <div className="space-y-2">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2">Form fields</div>
      {fields.map((f, i) => (
        <div key={i} className="space-y-1.5 border border-rule bg-paper p-2.5">
          <div className="flex gap-1.5">
            <input className={inputCls} placeholder="Label" value={f.label ?? ''} onChange={(e) => {
              const label = e.target.value
              // Keep the machine name in sync until someone edits it by hand.
              const auto = !f.name || f.name === slug(f.label ?? '')
              update(i, { label, ...(auto ? { name: slug(label) } : {}) })
            }} />
            <IconButton title="Remove field" onClick={() => onChange(fields.filter((_, j) => j !== i))}><Trash2 size={14} /></IconButton>
          </div>
          <div className="flex gap-1.5">
            <input className={monoInputCls} placeholder="name" value={f.name} onChange={(e) => update(i, { name: e.target.value })} />
            <select className={inputCls} value={f.type} onChange={(e) => update(i, { type: e.target.value as FieldType })}>
              {FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          {f.type === 'select' && (
            <input className={inputCls} placeholder="Options, comma-separated" value={(f.options ?? []).join(', ')}
              onChange={(e) => update(i, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
          )}
          <label className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
            <input type="checkbox" className="accent-blue" checked={!!f.required} onChange={(e) => update(i, { required: e.target.checked })} /> Required
          </label>
        </div>
      ))}
      <AddButton onClick={() => onChange([...fields, { name: '', label: '', type: 'text' }])}>Add field</AddButton>
    </div>
  )
}

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

function Variables({ nodes, currentId }: { nodes: Node<NodeData>[]; currentId: string }) {
  const meta = useContext(NodeMetaContext)
  const [copied, setCopied] = useState<string>()
  const groups: { id: string; title: string; paths: string[] }[] = [
    { id: 'initiator', title: 'Initiator', paths: ['name', 'email', 'manager_email', 'department'].map((k) => `initiator.${k}`) },
  ]
  for (const n of nodes) {
    if (n.id === currentId) continue
    const def = NODE_TYPES[n.type ?? '']
    if (!def) continue
    const keys = def.outputs(n.data.config ?? {}, meta)
    if (!keys.length) continue
    groups.push({
      id: n.id,
      title: n.data.label,
      paths: keys.map((k) => (n.type === 'trigger' ? `input.${k}` : `nodes.${n.id}.${k}`)),
    })
  }
  const copy = (p: string) => {
    navigator.clipboard?.writeText(`{{ ${p} }}`)
    setCopied(p)
    setTimeout(() => setCopied(undefined), 1200)
  }
  return (
    <details className="group border border-rule bg-sheet/60">
      <summary className="cursor-pointer select-none px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2 hover:text-ink">Available variables</summary>
      <div className="max-h-80 space-y-3 overflow-y-auto px-3 pb-3">
        <p className="text-[12px] text-ink-3">Click to copy. Use <code className="font-mono text-navy">{'{{ a || b }}'}</code> for a fallback.</p>
        {groups.map((g) => (
          <div key={g.id}>
            <div className="mb-1 truncate text-[11px] font-semibold text-ink">{g.title}</div>
            <div className="flex flex-wrap gap-1">
              {g.paths.map((p) => (
                <button key={p} type="button" onClick={() => copy(p)}
                  className="inline-flex items-center gap-1 border border-grid bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-blue-deep transition-colors hover:border-blue hover:text-blue">
                  {copied === p ? 'copied' : p} <Copy size={9} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}
