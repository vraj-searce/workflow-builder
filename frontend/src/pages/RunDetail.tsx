import { Background, BackgroundVariant, Controls, Panel, ReactFlow, ReactFlowProvider, type Node, type ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowRight, ChevronDown, ChevronRight, CornerDownRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { decorateEdge, edgeTypes, laneEdges } from '../canvas/edges'
import { NODE_TYPES, type NodeMeta } from '../canvas/registry'
import { TitleBlock } from '../canvas/TitleBlock'
import { GRID, NODE_W, NodeMetaContext, nodeTypes } from '../canvas/WorkflowNode'
import { TaskAction } from '../components/TaskAction'
import { Avatar, Button, duration, ErrorNote, fmtClock, fmtDate, humanize, JsonView, SectionTitle, StateGlyph, StatusBadge } from '../components/ui'
import type { NodeData, RunDetail as Run, Step } from '../types'
import { useUser } from '../user'

const TERMINAL = ['completed', 'failed', 'cancelled']
const BRANCH_WORD: Record<string, string> = { true: 'yes', false: 'no' }

// Keyed by id so moving between parent and child runs starts from a clean slate (data, graph viewport).
export default function RunDetailPage() {
  const { id } = useParams()
  return <RunDetail key={id} runId={Number(id)} />
}

function RunDetail({ runId }: { runId: number }) {
  const { user, users } = useUser()
  const [poll, setPoll] = useState<number | false>(2000)
  const { data: run, error, reload } = useApi(() => api.run(runId), [runId], poll)
  const [meta, setMeta] = useState<NodeMeta>({ connectors: [], users, workflows: [] })
  const [cancelError, setCancelError] = useState<string>()
  const [cancelling, setCancelling] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => { setPoll(run && TERMINAL.includes(run.status) ? false : 2000) }, [run?.status]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    Promise.all([api.connectors(), api.workflows()]).then(([connectors, workflows]) => setMeta({ connectors, users, workflows }))
  }, [users])

  if (error) return <div className="p-8"><ErrorNote>{error}</ErrorNote></div>
  if (!run) return <RunSkeleton />

  const pending = run.tasks.filter((t) => t.status === 'pending')
  const canCancel = !TERMINAL.includes(run.status) && (user.role === 'admin' || run.started_by?.id === user.id)
  const assignee = (t: (typeof pending)[number]) =>
    users.find((u) => u.id === t.assignee_user_id)?.name ?? t.assignee_email ?? `any ${t.assignee_role}`

  return (
    <NodeMetaContext.Provider value={meta}>
      <div className="flex h-full flex-col">
        <header className="shrink-0 border-b border-rule bg-white px-6 pb-4 pt-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12px] text-ink-3">
            <Link to="/runs" className="hover:text-ink">Runs</Link><ChevronRight size={12} />
            {run.parent_run_id && <><Link to={`/runs/${run.parent_run_id}`} className="tabular hover:text-ink">#{run.parent_run_id}</Link><ChevronRight size={12} /></>}
            <span className="tabular text-ink">#{run.id}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="font-display text-[24px] font-medium lowercase leading-tight text-black">
              {run.workflow_name} <span className="tabular font-sans text-[15px] font-normal text-ink-3">run #{run.id}</span>
            </h1>
            <span className="border border-rule px-2 py-0.5"><StatusBadge status={run.status} /></span>
            {run.outcome && <span className="text-[14px] text-ink-2">Outcome <span className="font-medium text-ink">{humanize(run.outcome)}</span></span>}
            {canCancel && (
              <Button className="ml-auto" variant="danger" disabled={cancelling} onClick={async () => {
                setCancelling(true)
                setCancelError(undefined)
                try {
                  await api.cancelRun(run.id)
                } catch (e) {
                  setCancelError((e as Error).message)
                } finally {
                  setCancelling(false)
                  reload()
                }
              }}>{cancelling ? 'Cancelling…' : 'Cancel run'}</Button>
            )}
          </div>
          {(run.error || cancelError) && <div className="mt-3"><ErrorNote>{cancelError ?? run.error}</ErrorNote></div>}
        </header>

        <div className="flex min-h-0 flex-1">
          <div className="sheet min-w-0 flex-1 bg-sheet">
            <ReactFlowProvider><RunGraph run={run} hovered={hovered} /></ReactFlowProvider>
          </div>
          <aside aria-label="Run record" className="w-[420px] shrink-0 space-y-6 overflow-y-auto border-l border-rule bg-white p-5">
            {pending.map((t) => (
              <section key={t.id} className="relative border-2 border-blue bg-white">
                <div className="flex items-center justify-between gap-3 bg-blue px-4 py-2 text-white">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                    {t.can_act ? 'Your turn' : `Waiting on ${assignee(t)}`}
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.1em] text-white/80">{t.kind === 'form' ? 'Form' : 'Approval'}</span>
                </div>
                <div className="p-4">
                  <h2 className="text-[16px] font-medium leading-snug text-ink">{t.title}</h2>
                  <div className="mt-1.5 flex items-center gap-2 text-[12.5px] text-ink-3">
                    <Avatar name={assignee(t)} size={20} /> Assigned to {assignee(t)}
                  </div>
                  {t.instructions && <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{t.instructions}</p>}
                  <div className="mt-4">
                    {t.can_act
                      ? <TaskAction task={t} onDone={reload} />
                      : <p className="border-t border-rule pt-3 text-[12.5px] text-ink-3">Switch to {assignee(t)} from the avatar in the left rail to act on this.</p>}
                  </div>
                </div>
              </section>
            ))}
            {run.status === 'waiting' && !pending.length && (
              <p className="flex items-center gap-2.5 border border-dashed border-blue/60 bg-sheet px-3 py-2.5 text-[13px] text-navy">
                <StateGlyph form="dashed" className="text-blue" />
                {run.children.some((c) => !TERMINAL.includes(c.status)) ? 'Waiting for a sub-workflow to finish.' : 'Waiting on a timer. This page refreshes on its own.'}
              </p>
            )}
            {run.children.length > 0 && (
              <section>
                <SectionTitle>Sub-workflow runs</SectionTitle>
                {run.children.map((c) => (
                  <Link key={c.id} to={`/runs/${c.id}`} className="flex items-center gap-2 border-b border-rule py-2 text-[13.5px] transition-colors hover:bg-sheet">
                    <CornerDownRight size={14} className="text-ink-3" />
                    <span className="tabular text-ink-3">#{c.id}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{c.workflow_name}</span>
                    <StatusBadge status={c.status} />
                  </Link>
                ))}
              </section>
            )}
            <section>
              <SectionTitle aside={`${run.steps.length} step${run.steps.length === 1 ? '' : 's'}`}>Step log</SectionTitle>
              <ol>
                {run.steps.map((s) => <StepRow key={s.id} step={s} onHover={setHovered} />)}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </NodeMetaContext.Provider>
  )
}

function StepRow({ step, onHover }: { step: Step; onHover: (id: string | null) => void }) {
  const [open, setOpen] = useState(step.status === 'failed')
  const def = NODE_TYPES[step.node_type]
  const Icon = def?.icon
  return (
    <li className="border-b border-rule" onMouseEnter={() => onHover(step.node_id)} onMouseLeave={() => onHover(null)}>
      <button type="button" aria-expanded={open} className="grid w-full grid-cols-[22px_28px_1fr_auto] items-center gap-2 py-2 text-left transition-colors hover:bg-sheet" onClick={() => setOpen(!open)}>
        <span className="tabular text-right text-[11px] text-ink-3">{step.seq}</span>
        {Icon ? <span className={`grid h-7 w-7 place-items-center ${def.chip}`}><Icon size={13} strokeWidth={1.75} /></span> : <span />}
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-medium text-ink">{step.node_label}</span>
          <span className="tabular block text-[11.5px] text-ink-3">
            {fmtClock(step.started_at)}{step.finished_at && ` · ${duration(step.started_at, step.finished_at)}`}
            {step.branch && step.branch !== 'default' && <> · <span className="inline-flex items-center gap-0.5 font-medium text-ink-2"><ArrowRight size={11} strokeWidth={2} aria-hidden />{BRANCH_WORD[step.branch] ?? humanize(step.branch)}</span></>}
          </span>
        </span>
        <span className="flex items-center gap-1.5 pr-1">
          <StatusBadge status={step.status} />
          <ChevronDown size={14} className={`text-ink-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-3 pb-3 pl-[60px] pr-1">
          {step.error && <ErrorNote>{step.error}</ErrorNote>}
          <div><div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2">Input</div><JsonView value={step.input} /></div>
          <div><div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2">Output</div><JsonView value={step.output} /></div>
        </div>
      )}
    </li>
  )
}

function RunGraph({ run, hovered }: { run: Run; hovered: string | null }) {
  const { nodes, edges } = useMemo(() => {
    const lastStep = new Map<string, Step>()
    for (const s of run.steps) lastStep.set(s.node_id, s)
    const nodes: Node<NodeData>[] = run.definition.nodes.map((n) => ({
      id: n.id, type: n.type, position: n.position, draggable: false, selectable: false,
      data: {
        label: n.data.label, config: n.data.config ?? {}, runStatus: lastStep.get(n.id)?.status ?? 'unvisited',
        highlight: hovered === n.id, dim: hovered !== null && hovered !== n.id,
      },
    }))
    const lanes = laneEdges(run.definition.edges, run.definition.nodes)
    const edges = run.definition.edges.map((e) => {
      const src = lastStep.get(e.source)
      const taken = !!src && src.status === 'completed' && (src.branch ?? 'default') === (e.sourceHandle ?? 'default') && lastStep.has(e.target)
      return decorateEdge(e, { run: taken ? 'taken' : 'untaken', lane: lanes.get(e.id) })
    })
    return { nodes, edges }
  }, [run, hovered])

  // Tall workflows become unreadable when fitted whole, so start at a readable zoom on the current node.
  // A completed run has nothing left to point at: show the whole drawing so the taken path reads end to end.
  const focus = run.status === 'completed' ? undefined : run.definition.nodes.find((n) => n.id === run.current_node_id)
  const onInit = (rf: ReactFlowInstance<Node<NodeData>>) => {
    if (focus) rf.setCenter(focus.position.x + NODE_W / 2, focus.position.y + 100, { zoom: 1 })
    else rf.fitView({ padding: 0.15, maxZoom: 1 })
  }
  return (
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={onInit}
      nodesConnectable={false} proOptions={{ hideAttribution: true }} minZoom={0.2}>
      <Background id="minor" variant={BackgroundVariant.Lines} gap={GRID} color="#e4efff" lineWidth={1} />
      <Background id="major" variant={BackgroundVariant.Lines} gap={GRID * 4} color="#c9deff" lineWidth={1} />
      <Controls showInteractive={false} position="bottom-left" />
      <Panel position="bottom-right">
        <TitleBlock
          title={run.workflow_name}
          code={`RUN-${String(run.id).padStart(4, '0')}`}
          cells={[
            { k: 'Revision', v: run.version },
            { k: 'Started by', v: run.started_by?.name ?? 'system' },
            { k: 'Date', v: fmtDate(run.started_at) },
            { k: 'Started', v: fmtClock(run.started_at) },
            { k: 'Duration', v: duration(run.started_at, run.finished_at) },
            { k: 'Outcome', v: humanize(run.outcome ?? run.status), tone: run.status === 'failed' ? 'bad' : run.status === 'completed' ? 'ok' : 'blue' },
          ]}
        />
      </Panel>
    </ReactFlow>
  )
}

function RunSkeleton() {
  return (
    <div className="flex h-full flex-col" aria-busy="true" aria-label="Loading run">
      <div className="h-[92px] shrink-0 border-b border-rule px-6 pt-4">
        <div className="h-3 w-24 animate-pulse bg-rule" />
        <div className="mt-3 h-6 w-72 animate-pulse bg-rule" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex-1 bg-sheet" />
        <div className="w-[420px] space-y-3 border-l border-rule p-5">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse bg-paper" />)}
        </div>
      </div>
    </div>
  )
}
