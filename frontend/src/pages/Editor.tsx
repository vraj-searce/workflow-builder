import {
  Background, BackgroundVariant, Controls, Panel, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Play, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api'
import { ConfigPanel } from '../canvas/ConfigPanel'
import { decorateEdge, edgeTypes, laneEdges, stripEdge } from '../canvas/edges'
import { DRAG_TYPE, Palette } from '../canvas/Palette'
import { NODE_TYPES, type NodeMeta } from '../canvas/registry'
import { TitleBlock } from '../canvas/TitleBlock'
import { GRID, NODE_W, NodeMetaContext, nodeTypes } from '../canvas/WorkflowNode'
import { StartRunDialog } from '../components/StartRunDialog'
import { Button, ErrorNote, fmtDate, inputCls, Label, SectionTitle, StateGlyph } from '../components/ui'
import type { Definition, NodeData, ValidationIssue, Version, Workflow } from '../types'
import { useUser } from '../user'

type WFNode = Node<NodeData>

// A blank sheet still opens with a working request form, so a new workflow is raisable the moment it is saved.
const NEW_DEFINITION: Definition = {
  nodes: [
    { id: 'start', type: 'trigger', position: { x: 0, y: 0 }, data: { label: 'Request form', config: { trigger_type: 'form', fields: [
      { name: 'subject', label: 'What do you need?', type: 'text', required: true, example: 'New monitor for home office' },
      { name: 'details', label: 'Details', type: 'textarea', example: 'My current one flickers.' },
    ] } } },
    { id: 'end', type: 'end', position: { x: 0, y: 216 }, data: { label: 'Done', config: { outcome: 'completed' } } },
  ],
  edges: [{ id: 'e-start-end', source: 'start', target: 'end', sourceHandle: null }],
}

// Keyed by workflow, so creating one (new → its id) or copying starts each sheet from a clean slate.
export default function EditorPage() {
  const { id } = useParams()
  const [search] = useSearchParams()
  return <ReactFlowProvider key={`${id ?? 'new'}-${search.get('from') ?? ''}`}><Editor /></ReactFlowProvider>
}

function Editor() {
  const { id } = useParams()
  const workflowId = id ? Number(id) : undefined
  const navigate = useNavigate()
  const location = useLocation()
  const [search] = useSearchParams()
  const copyFrom = !id && Number(search.get('from')) ? Number(search.get('from')) : undefined
  const { isAdmin, users: people } = useUser()
  const [justCreated, setJustCreated] = useState(() => !!(location.state as { created?: boolean } | null)?.created)
  // The guide is for a blank sheet; a copied example already shows how it is done.
  const [showGuide, setShowGuide] = useState(!id && !search.get('from'))
  const readOnly = !isAdmin
  const { screenToFlowPosition, setViewport, setCenter } = useReactFlow()
  const sheetRef = useRef<HTMLDivElement>(null)

  const [nodes, setNodes, onNodesChangeBase] = useNodesState<WFNode>([])
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<Edge>([])
  const [workflow, setWorkflow] = useState<Workflow>()
  const [name, setName] = useState('Untitled workflow')
  const [description, setDescription] = useState('')
  const [note, setNote] = useState('')
  const [versions, setVersions] = useState<Version[]>([])
  const [viewing, setViewing] = useState<number | null>(null)
  const [issues, setIssues] = useState<ValidationIssue[] | null>(null)
  const [dirty, setDirtyState] = useState(false)
  // Bumped on every edit, so a save only clears "dirty" if nothing changed while it was in flight.
  const revision = useRef(0)
  const setDirty = useCallback((value: boolean) => {
    if (value) revision.current++
    setDirtyState(value)
  }, [])
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<string>()
  const [loadError, setLoadError] = useState<string>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showRun, setShowRun] = useState(false)
  const [meta, setMeta] = useState<NodeMeta>({ connectors: [], users: [], workflows: [] })
  const [runsByVersion, setRunsByVersion] = useState<Record<number, number>>({})
  const [showRevisions, setShowRevisions] = useState(false)

  const applyDefinition = useCallback((def: Definition) => {
    setNodes(def.nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: { label: n.data.label, config: n.data.config ?? {} } })))
    setEdges(def.edges.map((e) => decorateEdge(e)))
    setSelectedId(null)
    setIssues(null)
    setDirty(false)
    // Tall sheets fitted whole become unreadable. Open at full size on the top of the drawing,
    // centred in the space left of the title block, so step names read at their set size.
    const opening = [...def.nodes].sort((a, b) => a.position.y - b.position.y).slice(0, 7)
    if (!opening.length) return
    const minX = Math.min(...opening.map((n) => n.position.x))
    const maxX = Math.max(...opening.map((n) => n.position.x)) + NODE_W
    const minY = Math.min(...opening.map((n) => n.position.y))
    setTimeout(() => {
      const paneW = sheetRef.current?.clientWidth ?? 900
      setViewport({ x: Math.max(48, (paneW - 432 - (maxX - minX)) / 2) - minX, y: 48 - minY, zoom: 1 })
    }, 30)
  }, [setNodes, setEdges, setViewport])

  useEffect(() => {
    Promise.all([api.connectors(), api.users(), api.workflows()])
      .then(([connectors, users, workflows]) => setMeta({ connectors, users, workflows }))
      .catch((e) => setLoadError(e.message))
  }, [])

  useEffect(() => {
    if (!workflowId) {
      if (copyFrom) {
        // Start from an example: its drawing, under a new name, saved as a workflow of its own.
        api.workflow(copyFrom).then((wf) => {
          setName(`${wf.name} (copy)`)
          setDescription(wf.description ?? '')
          applyDefinition(wf.definition)
          setDirty(true)
        }).catch((e) => setLoadError(e.message))
      } else applyDefinition(NEW_DEFINITION)
      return
    }
    api.workflow(workflowId).then((wf) => {
      setWorkflow(wf)
      setName(wf.name)
      setDescription(wf.description ?? '')
      setViewing(null)
      applyDefinition(wf.definition)
    }).catch((e) => setLoadError(e.message))
    api.versions(workflowId).then(setVersions).catch(() => {})
    api.runs({ workflow_id: workflowId }).then((runs) => {
      const counts: Record<number, number> = {}
      for (const r of runs) counts[r.version] = (counts[r.version] ?? 0) + 1
      setRunsByVersion(counts)
    }).catch(() => {})
  }, [workflowId, copyFrom, applyDefinition]) // eslint-disable-line react-hooks/exhaustive-deps

  // Track unsaved edits; selection and measurement changes don't count.
  const onNodesChange = useCallback((changes: NodeChange<WFNode>[]) => {
    if (changes.some((c) => c.type !== 'select' && c.type !== 'dimensions')) setDirty(true)
    onNodesChangeBase(changes)
  }, [onNodesChangeBase])
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    if (changes.some((c) => c.type !== 'select')) setDirty(true)
    onEdgesChangeBase(changes)
  }, [onEdgesChangeBase])

  const onConnect = useCallback((c: Connection) => {
    const handle = c.sourceHandle ?? null
    setEdges((eds) => [
      // One connection per output handle: a new one replaces the old.
      ...eds.filter((e) => !(e.source === c.source && (e.sourceHandle ?? null) === handle)),
      decorateEdge({ id: `e-${c.source}-${handle ?? 'out'}-${c.target}`, source: c.source, target: c.target, sourceHandle: handle }),
    ])
    setDirty(true)
  }, [setEdges])

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault()
    const type = e.dataTransfer.getData(DRAG_TYPE)
    const def = NODE_TYPES[type]
    if (!def || readOnly) return
    const raw = screenToFlowPosition({ x: e.clientX - NODE_W / 2, y: e.clientY - 30 })
    const position = { x: Math.round(raw.x / GRID) * GRID, y: Math.round(raw.y / GRID) * GRID }
    let n = nodes.filter((x) => x.type === type).length + 1
    while (nodes.some((x) => x.id === `${type}_${n}`)) n++
    const id = `${type}_${n}`
    setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })),
      { id, type, position, selected: true, data: { label: def.defaultLabel, config: def.defaultConfig() } }])
    setSelectedId(id)
    setDirty(true)
  }, [screenToFlowPosition, setNodes, readOnly, nodes, setDirty])

  const updateNode = useCallback((nodeId: string, patch: { label?: string; config?: NodeData['config'] }) => {
    setNodes((ns) => ns.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...patch } } : n)))
    setDirty(true)
  }, [setNodes])

  const definition = (): Definition => ({
    nodes: nodes.map((n) => ({ id: n.id, type: n.type!, position: n.position, data: { label: n.data.label, config: n.data.config } })),
    edges: edges.map(stripEdge),
  })

  const validate = async () => {
    const res = await api.validate(definition(), workflowId)
    setIssues(res.errors)
  }

  const save = async () => {
    setBusy(true)
    setFlash(undefined)
    const savedRevision = revision.current
    try {
      const body = { name, description: description || null, definition: definition(), note: note || (viewing ? `Restored from rev ${viewing}` : null) }
      if (!workflowId) {
        const wf = await api.createWorkflow(body)
        navigate(`/workflows/${wf.id}`, { replace: true, state: { created: true } })
        return
      }
      const wf = await api.saveWorkflow(workflowId, body)
      setWorkflow(wf)
      setVersions(await api.versions(workflowId))
      setViewing(null)
      setIssues(null)
      setNote('')
      if (revision.current === savedRevision) setDirty(false)
      setFlash(`Saved as revision ${wf.current_version}`)
      setTimeout(() => setFlash(undefined), 3000)
    } catch (e) {
      if (e instanceof ApiError && e.issues.length) setIssues(e.issues)
      else setIssues([{ node_id: null, message: (e as Error).message }])
    } finally {
      setBusy(false)
    }
  }

  const loadVersion = async (v: number) => {
    if (!workflowId || !workflow) return
    if (v === workflow.current_version) {
      setViewing(null)
      applyDefinition(workflow.definition)
    } else {
      const ver = await api.version(workflowId, v)
      setViewing(v)
      applyDefinition(ver.definition)
    }
  }

  const focusNode = (nodeId: string | null) => {
    const n = nodes.find((x) => x.id === nodeId)
    if (!n) return
    setNodes((ns) => ns.map((x) => ({ ...x, selected: x.id === n.id })))
    setSelectedId(n.id)
    setCenter(n.position.x + NODE_W / 2, n.position.y + 40, { zoom: 1, duration: 300 })
  }

  const errorIds = useMemo(() => new Set((issues ?? []).map((i) => i.node_id).filter(Boolean)), [issues])
  const displayNodes = useMemo(
    () => nodes.map((n) => (errorIds.has(n.id) ? { ...n, data: { ...n.data, hasError: true } } : n)),
    [nodes, errorIds],
  )
  const selected = nodes.find((n) => n.id === selectedId) ?? null
  // Lines that skip rows run in gutters; give each its own lane so parallel lines never stack.
  const displayEdges = useMemo(() => {
    const lanes = laneEdges(edges, nodes)
    return edges.map((e) => (lanes.has(e.id) || e.data?.lane !== undefined ? { ...e, data: { ...e.data, lane: lanes.get(e.id) } } : e))
  }, [edges, nodes])

  if (loadError) return <div className="p-8"><ErrorNote>{loadError}</ErrorNote></div>

  const shownRev = viewing ?? workflow?.current_version
  const shownVersion = versions.find((v) => v.version === shownRev)
  const author = meta.users.find((u) => u.id === shownVersion?.created_by_id)?.name
  const validity = issues === null
    ? { v: 'Not checked', tone: undefined }
    : issues.length === 0 ? { v: 'Valid', tone: 'ok' as const } : { v: `${issues.length} problem${issues.length > 1 ? 's' : ''}`, tone: 'bad' as const }

  return (
    <NodeMetaContext.Provider value={meta}>
      <div className="flex h-full flex-col">
        {/* Toolbar */}
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-rule bg-white px-4">
          <Link to="/" aria-label="Back to workflows" className="grid h-9 w-9 place-items-center rounded-sq text-ink-2 transition-colors hover:bg-sheet hover:text-ink"><ArrowLeft size={18} /></Link>
          <input aria-label="Workflow name" value={name} onChange={(e) => { setName(e.target.value); setDirty(true) }} disabled={readOnly}
            className="min-w-0 max-w-md flex-1 rounded-sq border border-transparent px-2 py-1 font-display text-[20px] font-medium lowercase leading-tight text-black transition-colors hover:border-rule focus:border-blue focus:outline-none disabled:bg-transparent disabled:hover:border-transparent" />
          {workflow && (
            <span className={`tabular shrink-0 border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${viewing ? 'border-hold-soft bg-hold-soft/15 text-hold' : 'border-ink text-ink'}`}>
              Rev {shownRev}{viewing ? ' · older' : ' · current'}
            </span>
          )}
          {shownVersion && !dirty && !flash && (
            <span className="tabular hidden shrink-0 text-[12.5px] text-ink-3 xl:inline">
              {shownVersion.version === 1 ? 'Drawn' : 'Edited'} {fmtDate(shownVersion.created_at)}{author && ` by ${author}`}
            </span>
          )}
          {!workflowId && <span className="shrink-0 border border-ink-3 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">New · unsaved</span>}
          <span aria-live="polite" className="flex min-w-0 items-center gap-1.5 truncate text-[13px]">
            {dirty && <span className="flex items-center gap-1.5 text-hold"><StateGlyph form="dashed" />Unsaved changes</span>}
            {flash && <span className="flex items-center gap-1 text-go"><Check size={15} />{flash}</span>}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {!readOnly && <Button onClick={validate}>Validate</Button>}
            {!readOnly && (
              <Button variant="primary" onClick={save} disabled={busy}>
                {busy ? 'Saving…' : workflowId ? `Save revision ${(workflow?.current_version ?? 0) + 1}` : 'Create workflow'}
              </Button>
            )}
            {workflow && (
              <Button variant={readOnly ? 'primary' : 'secondary'} onClick={() => setShowRun(true)} title={dirty ? 'Runs use the last saved revision' : undefined}>
                <Play size={13} strokeWidth={2.25} /> Run
              </Button>
            )}
          </div>
        </header>
        {viewing && (
          <div className="flex items-center gap-2 border-b border-hold-soft/60 bg-hold-soft/15 px-5 py-2 text-[13px] text-hold">
            <StateGlyph form="dashed" />
            You are looking at revision {viewing}. {readOnly ? '' : `Saving restores it as revision ${(workflow?.current_version ?? 0) + 1}.`}
            <button type="button" className="ml-auto font-medium underline underline-offset-2" onClick={() => workflow && loadVersion(workflow.current_version)}>Back to current</button>
          </div>
        )}

        {justCreated && workflow && (() => {
          const requester = people.find((u) => u.role === 'requester' && /requester/i.test(u.name)) ?? people.find((u) => u.role === 'requester')
          return (
            <div role="status" className="flex items-center gap-3 border-b border-blue/30 bg-wash px-5 py-2.5 text-[13.5px] text-navy">
              <Check size={16} className="text-blue" />
              <span><span className="font-medium">{workflow.name}</span> is live. Requesters can raise it from New request straight away.</span>
              {requester && (
                <button type="button" onClick={() => navigate(`/new?type=${workflow.id}&as=${requester.id}`)}
                  className="ml-auto inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.08em] text-blue hover:text-blue-deep">
                  Raise it as {requester.name.split(' ')[0]} <ArrowRight size={14} />
                </button>
              )}
              <button type="button" aria-label="Dismiss" onClick={() => { setJustCreated(false); navigate(location.pathname, { replace: true, state: null }) }}
                className={`${requester ? '' : 'ml-auto '}grid h-7 w-7 place-items-center rounded-sq text-navy/70 hover:bg-white/60 hover:text-navy`}><X size={15} /></button>
            </div>
          )
        })()}

        <div className="flex min-h-0 flex-1">
          {!readOnly && <Palette />}
          <div ref={sheetRef} className="sheet relative min-w-0 flex-1 bg-sheet" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }} onDrop={onDrop}>
            <ReactFlow
              nodes={displayNodes}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onSelectionChange={({ nodes: sel }) => setSelectedId(sel[0]?.id ?? null)}
              isValidConnection={(c) => c.source !== c.target}
              nodesDraggable={!readOnly}
              nodesConnectable={!readOnly}
              deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
              snapToGrid
              snapGrid={[GRID, GRID]}
              minZoom={0.2}
              proOptions={{ hideAttribution: true }}
            >
              <Background id="minor" variant={BackgroundVariant.Lines} gap={GRID} color="#e4efff" lineWidth={1} />
              <Background id="major" variant={BackgroundVariant.Lines} gap={GRID * 4} color="#c9deff" lineWidth={1} />
              <Controls showInteractive={false} position="bottom-left" />
              {showGuide && !readOnly && (
                <Panel position="top-right">
                  <section aria-label="How to build a workflow" className="w-[300px] border border-ink bg-white shadow-[0_14px_30px_-22px_rgba(0,22,48,0.55)]">
                    <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
                      <h2 className="font-display text-[16px] font-medium lowercase text-black">build your own</h2>
                      <button type="button" aria-label="Hide guide" onClick={() => setShowGuide(false)}
                        className="-mr-1 grid h-6 w-6 place-items-center rounded-sq text-ink-3 hover:bg-sheet hover:text-ink"><X size={14} /></button>
                    </div>
                    <ol className="space-y-2.5 px-4 py-3 text-[13px] leading-snug text-ink-2">
                      {[
                        <>Click <span className="font-medium text-ink">Request form</span> to choose what people fill in.</>,
                        <>Drag steps from the left onto the sheet: an approval, a system action, an email.</>,
                        <>Draw a line from a step's bottom port to the next step's top port.</>,
                        <>Every branch ends in an <span className="font-medium text-ink">End</span>. Then <span className="font-medium text-ink">Create workflow</span>.</>,
                      ].map((t, i) => (
                        <li key={i} className="grid grid-cols-[20px_1fr] gap-2">
                          <span className="tabular grid h-5 w-5 place-items-center bg-black text-[11px] font-semibold text-white">{i + 1}</span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                </Panel>
              )}
              <Panel position="bottom-right">
                <TitleBlock
                  title={name || 'untitled workflow'}
                  code={workflow ? `WF-${String(workflow.id).padStart(3, '0')}` : 'WF-NEW'}
                  cells={[
                    { k: 'Revision', v: workflow ? `${shownRev} of ${workflow.current_version}` : 'draft', tone: viewing ? 'bad' : undefined },
                    { k: 'Drawn by', v: author ?? (workflow ? '—' : 'you') },
                    { k: 'Date', v: shownVersion ? fmtDate(shownVersion.created_at) : '—' },
                    { k: 'Steps', v: nodes.length },
                    { k: 'Validity', v: validity.v, tone: validity.tone },
                    { k: 'Runs on rev', v: shownRev ? runsByVersion[shownRev] ?? 0 : '—' },
                  ]}
                >
                  {versions.length > 0 && (
                    <>
                      <button type="button" onClick={() => setShowRevisions(!showRevisions)} aria-expanded={showRevisions}
                        className="flex w-full items-center justify-between border-b border-ink bg-paper px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-2 transition-colors hover:bg-sheet hover:text-ink">
                        Revisions ({versions.length})
                        <ChevronDown size={13} className={`transition-transform duration-200 ${showRevisions ? '' : 'rotate-180'}`} />
                      </button>
                      {showRevisions && (
                        <ol className="max-h-56 overflow-y-auto border-b border-ink">
                          {[...versions].sort((a, b) => b.version - a.version).map((v) => (
                            <li key={v.version}>
                              <button type="button" onClick={() => loadVersion(v.version)}
                                className={`grid w-full grid-cols-[44px_1fr_auto] items-baseline gap-2 border-b border-rule px-3 py-1.5 text-left text-[12px] transition-colors last:border-b-0 hover:bg-sheet ${v.version === shownRev ? 'bg-wash' : ''}`}>
                                <span className="tabular text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">Rev {v.version}</span>
                                <span className="truncate text-ink-2">{v.note || (v.version === 1 ? 'Initial revision' : 'No note')}</span>
                                <span className="tabular text-[11px] text-ink-3">{fmtDate(v.created_at)}</span>
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </>
                  )}
                </TitleBlock>
              </Panel>
            </ReactFlow>
          </div>

          {/* Right panel */}
          <aside aria-label="Configuration" className="w-[340px] shrink-0 overflow-y-auto border-l border-rule bg-white p-5">
            {issues && (
              <div className={`mb-5 border p-3 ${issues.length ? 'border-stop/40 bg-stop/[0.04]' : 'border-go/40 bg-go/[0.05]'}`}>
                {issues.length === 0 ? (
                  <div className="flex items-center gap-2 text-[13px] font-medium text-go"><StateGlyph form="solid" /> Every branch reaches an end. Ready to save.</div>
                ) : (
                  <>
                    <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-stop">
                      <AlertTriangle size={15} /> {issues.length} problem{issues.length > 1 ? 's' : ''} to fix before saving
                    </div>
                    <ul className="space-y-1.5">
                      {issues.map((i, k) => (
                        <li key={k}>
                          <button type="button" className="text-left text-[12.5px] leading-snug text-stop underline-offset-2 hover:underline disabled:no-underline" disabled={!i.node_id}
                            onClick={() => focusNode(i.node_id)}>{i.message}</button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
            {selected ? (
              <ConfigPanel node={selected} nodes={nodes} readOnly={readOnly} workflowId={workflowId} onChange={updateNode} />
            ) : (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-[18px] font-medium lowercase text-black">workflow settings</h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
                    {readOnly
                      ? 'You can read this workflow. Switch to an admin to change it.'
                      : 'Select a step on the sheet to configure it. Each save is a new revision; runs already under way keep the revision they started on.'}
                  </p>
                </div>
                <label className="block">
                  <Label>Description</Label>
                  <textarea className={inputCls} rows={4} value={description} disabled={readOnly}
                    onChange={(e) => { setDescription(e.target.value); setDirty(true) }} />
                </label>
                {!readOnly && workflowId && (
                  <label className="block">
                    <Label hint="optional">Revision note</Label>
                    <input className={inputCls} value={note} placeholder="What changed in this revision?" onChange={(e) => setNote(e.target.value)} />
                  </label>
                )}
                <div>
                  <SectionTitle>On this sheet</SectionTitle>
                  <ul className="space-y-1 text-[13px] text-ink-2">
                    {Object.entries(nodes.reduce<Record<string, number>>((acc, n) => { acc[n.type!] = (acc[n.type!] ?? 0) + 1; return acc }, {}))
                      .map(([t, c]) => (
                        <li key={t} className="flex justify-between"><span>{NODE_TYPES[t]?.label ?? t}</span><span className="tabular text-ink">{c}</span></li>
                      ))}
                  </ul>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
      {showRun && workflow && <StartRunDialog workflowId={workflow.id} workflowName={workflow.name} onClose={() => setShowRun(false)} />}
    </NodeMetaContext.Provider>
  )
}
