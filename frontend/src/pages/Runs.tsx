import { CornerDownRight } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { Tabs, tabPanelProps } from '../components/Tabs'
import { Avatar, duration, Empty, ErrorNote, fmtClock, fmtDate, humanize, inputCls, PageHeader, StateGlyph, StatusBadge } from '../components/ui'

const STATUSES = [
  { key: '', label: 'All' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'completed', label: 'Completed' },
  { key: 'failed', label: 'Failed' },
  { key: 'cancelled', label: 'Cancelled' },
]

export default function Runs() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const workflowId = Number(params.get('workflow')) || undefined
  const status = params.get('status') ?? ''
  const workflows = useApi(api.workflows, [])
  // Unfiltered by status, so the tab counts stay true; the status tab filters client-side.
  const { data: all, error } = useApi(() => api.runs({ workflow_id: workflowId }), [workflowId], 4000)
  const data = all?.filter((r) => !status || r.status === status)

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader title="runs" subtitle="Every execution, where it is now, and how it ended." actions={
        <label className="flex items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">Workflow</span>
          <select className={`${inputCls} w-56`} value={workflowId ?? ''} onChange={(e) => setFilter('workflow', e.target.value)}>
            <option value="">All workflows</option>
            {workflows.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      } />

      <Tabs label="Filter by status" idBase="runs" value={status} onChange={(k) => setFilter('status', k)} className="mb-4"
        tabs={STATUSES.map((s) => ({ key: s.key, label: s.label, count: all?.filter((r) => !s.key || r.status === s.key).length }))} />
      <div {...tabPanelProps('runs', status)}>

      <ErrorNote>{error}</ErrorNote>
      {data?.length === 0 && (
        <Empty title={status ? `no ${status} runs` : 'no runs yet'}>
          {status ? 'Nothing matches this filter right now.' : 'Start one from the Workflows page; it appears here the moment it begins.'}
        </Empty>
      )}
      {!!data?.length && (
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-ink text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2">
              {['Run', 'Workflow', 'Status', 'Outcome / now at', 'Started by', 'Started', 'Duration'].map((h, i) => (
                <th key={h} scope="col" className={`pb-2 pr-4 font-semibold ${i === 6 ? 'pr-0 text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} onClick={() => navigate(`/runs/${r.id}`)}
                className="h-11 cursor-pointer border-b border-rule transition-colors duration-100 hover:bg-sheet">
                <td className="pr-4"><Link className="tabular text-[13px] font-medium text-blue underline-offset-4 hover:underline" to={`/runs/${r.id}`} onClick={(e) => e.stopPropagation()}>#{r.id}</Link></td>
                <td className="pr-4">
                  <span className="font-medium text-ink">{r.workflow_name}</span>
                  <span className="tabular ml-2 text-[11px] font-medium tracking-[0.06em] text-ink-3">REV {r.version}</span>
                  {r.parent_run_id && <span className="ml-2 inline-flex items-center gap-1 text-[12px] text-ink-3"><CornerDownRight size={12} />from #{r.parent_run_id}</span>}
                </td>
                <td className="pr-4"><StatusBadge status={r.status} /></td>
                <td className="pr-4 text-ink-2">
                  {r.outcome ? <span className="font-medium text-ink">{humanize(r.outcome)}</span>
                    : r.status === 'waiting' ? <span className="inline-flex items-center gap-1.5 text-blue"><StateGlyph form="dashed" />{r.current_step ?? humanize(r.current_node_id)}</span>
                    : '—'}
                </td>
                <td className="pr-4">
                  {r.started_by ? <span className="inline-flex items-center gap-2 text-ink"><Avatar name={r.started_by.name} size={22} />{r.started_by.name}</span> : <span className="text-ink-3">system</span>}
                </td>
                <td className="tabular pr-4 text-ink-2">{fmtDate(r.started_at)} <span className="text-ink-3">{fmtClock(r.started_at)}</span></td>
                <td className="tabular text-right text-ink-2">{duration(r.started_at, r.finished_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </div>
    </div>
  )
}
