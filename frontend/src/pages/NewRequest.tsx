import { ArrowRight, PenTool, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useUser } from '../user'
import { api, useApi } from '../api'
import { StartRunDialog } from '../components/StartRunDialog'
import { Empty, ErrorNote, inputCls, PageHeader } from '../components/ui'
import type { WorkflowSummary } from '../types'

/** The catalogue of things a person can ask for. Request types only: no drawings, no revisions. */
export default function NewRequest() {
  const { data, error } = useApi(api.workflows, [])
  const [picked, setPicked] = useState<WorkflowSummary>()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, users, setUserId } = useUser()
  const admin = users.find((u) => u.role === 'admin')
  // ?type=<id>&as=<user> opens that request's form directly, as that person: the builder's hand-off after
  // creating one. The switch happens here, not in the editor, because the editor is admin-only and would
  // bounce a requester home before the navigation landed.
  useEffect(() => {
    const as = Number(params.get('as'))
    // Only alongside a request type: a bare ?as= link never changes who you are acting as.
    if (as && params.get('type') && as !== user.id && users.some((u) => u.id === as)) { setUserId(as); return }
    const t = Number(params.get('type'))
    const wf = t ? data?.find((w) => w.id === t) : undefined
    if (wf) { setPicked(wf); setParams({}, { replace: true }) }
  }, [data, params, setParams, user.id, users, setUserId])
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = data?.filter((w) => !q || `${w.name} ${w.description ?? ''}`.toLowerCase().includes(q))

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader title="new request" subtitle="Pick what you need. You will fill in a short form, and the ticket opens straight away so you can follow it."
        actions={
          <label className="relative block w-64">
            <span className="sr-only">Search request types</span>
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className={`${inputCls} pl-8`} placeholder="Search request types" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        } />
      <ErrorNote>{error}</ErrorNote>
      {!data && !error && (
        <div aria-busy="true" className="grid grid-cols-2 gap-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[168px] animate-pulse border border-rule bg-paper/60" />)}</div>
      )}
      {shown?.length === 0 && <Empty title="no request types match">Nothing matches that search. Clear it to see everything you can ask for.</Empty>}
      <ul className="grid grid-cols-2 gap-5">
        {shown?.map((w) => (
          <li key={w.id}>
            <button type="button" onClick={() => setPicked(w)}
              className="group flex h-full w-full flex-col border border-ink bg-white text-left transition-colors duration-150 hover:bg-sheet focus-visible:bg-sheet">
              <span className="flex-1 px-5 pb-5 pt-5">
                <span className="block font-display text-[22px] font-medium lowercase leading-tight text-black">{w.name}</span>
                <span className="mt-2 block max-w-[52ch] text-[14px] leading-relaxed text-ink-2">{w.description || 'Raise a request and follow it here.'}</span>
              </span>
              <span className="flex items-center justify-between border-t border-rule px-5 py-3 text-[12px] font-medium uppercase tracking-[0.08em] text-blue">
                Raise this request
                <ArrowRight size={15} strokeWidth={2} className="transition-transform duration-150 group-hover:translate-x-1" aria-hidden />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {admin && data && (
        <div className="mt-10 flex items-center gap-4 border-t border-rule pt-5 text-[13.5px] text-ink-2">
          <PenTool size={16} className="shrink-0 text-ink-3" />
          <span>Missing something? Request types are built in the workflow builder, usually in minutes.</span>
          <button type="button" onClick={() => { setUserId(admin.id); navigate('/?new=1') }}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.08em] text-blue hover:text-blue-deep">
            Build one as {admin.name.split(' ')[0]} <ArrowRight size={14} />
          </button>
        </div>
      )}
      {picked && <StartRunDialog workflowId={picked.id} workflowName={picked.name} onClose={() => setPicked(undefined)} />}
    </div>
  )
}
