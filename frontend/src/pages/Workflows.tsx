import { Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { SheetThumb } from '../canvas/SheetThumb'
import { NewWorkflowDialog } from '../components/NewWorkflowDialog'
import { StartRunDialog } from '../components/StartRunDialog'
import { Button, Empty, ErrorNote, fmtDate, PageHeader } from '../components/ui'
import type { WorkflowSummary } from '../types'
import { useUser } from '../user'

async function loadRegister() {
  const [list, runs] = await Promise.all([api.workflows(), api.runs()])
  const details = await Promise.all(list.map((w) => api.workflow(w.id)))
  const runCount: Record<number, { total: number; open: number }> = {}
  for (const r of runs) {
    const c = (runCount[r.workflow_id] ??= { total: 0, open: 0 })
    c.total++
    if (r.status === 'waiting' || r.status === 'running') c.open++
  }
  return details.map((w) => ({ ...w, runs: runCount[w.id] ?? { total: 0, open: 0 } }))
}

export default function Workflows() {
  const { isAdmin } = useUser()
  const { data, error, reload } = useApi(loadRegister, [])
  const [running, setRunning] = useState<WorkflowSummary>()
  const [confirmDelete, setConfirmDelete] = useState<number>()
  // ?new=1 opens the chooser directly (the hand-off from a requester's "Build one" link).
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(() => params.get('new') === '1')

  const remove = async (id: number) => {
    await api.deleteWorkflow(id)
    setConfirmDelete(undefined)
    reload()
  }

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader
        title="workflows"
        subtitle={isAdmin
          ? 'Every process drawn as a sheet. Open one to edit it, or start a run.'
          : 'Start a process, or open its drawing to see how it runs. Admins can edit.'}
        actions={isAdmin && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={14} strokeWidth={2.25} /> New workflow</Button>}
      />
      <ErrorNote>{error}</ErrorNote>
      {data?.length === 0 && (
        <Empty title="no workflows yet" action={isAdmin && <Link to="/workflows/new" tabIndex={-1}><Button variant="primary">Draw the first one</Button></Link>}>
          A workflow is a sheet of steps: a trigger, the people and systems involved, and an end for every branch.
        </Empty>
      )}
      {!data && !error && (
        <div aria-busy="true" className="divide-y divide-rule border-y border-rule">
          {[0, 1, 2].map((i) => <div key={i} className="flex gap-6 py-4"><div className="h-[112px] w-[176px] animate-pulse bg-sheet" /><div className="flex-1 space-y-2 pt-2"><div className="h-4 w-48 animate-pulse bg-rule" /><div className="h-3 w-96 animate-pulse bg-paper" /></div></div>)}
        </div>
      )}
      {!!data?.length && (
        <div role="table" aria-label="Workflows" className="border-b border-rule">
          <div role="row" className="grid grid-cols-[176px_minmax(0,1fr)_56px_56px_80px_104px_224px] items-end gap-6 border-b border-ink pb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2">
            <span role="columnheader">Sheet</span>
            <span role="columnheader">Workflow</span>
            <span role="columnheader">Rev</span>
            <span role="columnheader">Steps</span>
            <span role="columnheader">Runs</span>
            <span role="columnheader">Updated</span>
            <span role="columnheader" aria-label="Actions" />
          </div>
          {data.map((wf) => (
            <div role="row" key={wf.id} className="group grid grid-cols-[176px_minmax(0,1fr)_56px_56px_80px_104px_224px] items-center gap-6 border-b border-rule py-4 last:border-b-0">
              <div role="cell">
                <Link to={`/workflows/${wf.id}`} aria-label={`Open ${wf.name}`} className="block border border-rule transition-colors duration-150 group-hover:border-ink">
                  <SheetThumb definition={wf.definition} />
                </Link>
              </div>
              <div role="cell" className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <Link to={`/workflows/${wf.id}`} className="truncate font-display text-[18px] font-medium lowercase leading-tight text-black underline-offset-4 hover:underline">{wf.name}</Link>
                  <span className="tabular shrink-0 text-[11px] font-medium tracking-[0.06em] text-ink-3">WF-{String(wf.id).padStart(3, '0')}</span>
                </div>
                <p className="mt-1 line-clamp-2 max-w-[62ch] text-[13.5px] leading-relaxed text-ink-2">{wf.description || 'No description.'}</p>
              </div>
              <span role="cell" className="tabular text-[14px] text-ink">{wf.current_version}</span>
              <span role="cell" className="tabular text-[14px] text-ink">{wf.definition.nodes.length}</span>
              <span role="cell" className="tabular text-[14px] text-ink">
                <Link to={`/runs?workflow=${wf.id}`} className="underline-offset-4 hover:underline">{wf.runs.total}</Link>
                {wf.runs.open > 0 && <span className="block text-[11.5px] text-blue">{wf.runs.open} open</span>}
              </span>
              <span role="cell" className="tabular text-[13px] text-ink-2">{fmtDate(wf.updated_at)}</span>
              <div role="cell" className="flex items-center justify-end gap-2">
                {isAdmin && confirmDelete === wf.id ? (
                  <>
                    <Button variant="danger" onClick={() => remove(wf.id)}>Delete</Button>
                    <Button variant="ghost" onClick={() => setConfirmDelete(undefined)}>Keep</Button>
                  </>
                ) : (
                  <>
                    <Link to={`/workflows/${wf.id}`} tabIndex={-1}><Button>{isAdmin ? 'Edit' : 'View'}</Button></Link>
                    <Button variant="primary" onClick={() => setRunning(wf)}><Play size={12} strokeWidth={2.5} /> Run</Button>
                    {isAdmin && (
                      <button type="button" title={`Delete ${wf.name}`} aria-label={`Delete ${wf.name}`} onClick={() => setConfirmDelete(wf.id)}
                        className="grid h-9 w-9 place-items-center rounded-sq text-ink-3 transition-colors hover:bg-stop/[0.06] hover:text-stop">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {creating && <NewWorkflowDialog examples={data ?? []} onClose={() => { setCreating(false); setParams({}, { replace: true }) }} />}
      {running && <StartRunDialog workflowId={running.id} workflowName={running.name} onClose={() => setRunning(undefined)} />}
    </div>
  )
}
