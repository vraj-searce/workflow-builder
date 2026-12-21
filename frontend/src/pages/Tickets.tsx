import { ChevronRight, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { TicketChip, TicketProgress } from '../components/TicketBits'
import { Tabs, tabPanelProps } from '../components/Tabs'
import { Button, Empty, ErrorNote, fmtClock, fmtDate, inputCls, PageHeader } from '../components/ui'
import { ago, ticketNo, ticketState, ticketSubject } from '../lib/tickets'
import { useUser } from '../user'

/** Home for everyone who is not building workflows: your tickets, their status and their history. */
export default function Tickets() {
  const { user } = useUser()
  const [params, setParams] = useSearchParams()
  const tab = ['open', 'closed', 'all'].includes(params.get('show') ?? '') ? params.get('show')! : 'open'
  const [query, setQuery] = useState('')
  // Sub-requests raised by a workflow show up inside their parent ticket, not as tickets of their own.
  const { data: all, error } = useApi(() => api.runs({ mine: true, limit: 500 }).then((l) => l.filter((r) => r.parent_run_id === null)), [user.id], 5000)
  const waitingOnMe = useApi(() => api.tasks(true), [user.id], 5000)

  const open = all?.filter((r) => ticketState(r) === 'open') ?? []
  const closed = all?.filter((r) => ticketState(r) !== 'open') ?? []
  const shown = useMemo(() => {
    const base = tab === 'open' ? open : tab === 'closed' ? closed : all ?? []
    const q = query.trim().toLowerCase()
    return q ? base.filter((r) => `${ticketNo(r.id)} ${ticketSubject(r)} ${r.workflow_name} ${r.outcome ?? ''} ${r.current_step ?? ''}`.toLowerCase().includes(q)) : base
  }, [all, tab, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const attention = waitingOnMe.data?.length ?? 0

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader title="my tickets"
        subtitle={`Everything ${user.name.split(' ')[0]} has asked for, where it stands now, and how each one ended.`}
        actions={<Link to="/new" tabIndex={-1}><Button variant="primary"><Plus size={14} strokeWidth={2.25} /> New request</Button></Link>} />

      {/* Figures, set like the cells of a title block. */}
      <dl className="mb-9 grid grid-cols-4 border border-ink bg-white" aria-label="Ticket totals">
        <Stat k="Open" v={all ? open.length : '·'} tone="blue" />
        <Stat k="Closed" v={all ? closed.length : '·'} />
        <Stat k="Total raised" v={all?.length ?? '·'} />
        <Stat k="Waiting on you" v={waitingOnMe.data ? attention : '·'} hint={attention > 0 ? 'Open tasks' : undefined} to={attention > 0 ? '/inbox' : undefined} last />
      </dl>

      <div className="mb-4 flex items-end justify-between gap-6 border-b border-rule">
        <Tabs label="Tickets" idBase="tickets" value={tab} onChange={(k) => setParams(k === 'open' ? {} : { show: k })} bare className="flex-1"
          tabs={[{ key: 'open', label: 'Open', count: all ? open.length : undefined },
                 { key: 'closed', label: 'Closed', count: all ? closed.length : undefined },
                 { key: 'all', label: 'All', count: all?.length }]} />
        <label className="relative mb-2 block w-64">
          <span className="sr-only">Search tickets</span>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className={`${inputCls} pl-8`} placeholder="Search tickets" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <div {...tabPanelProps('tickets', tab)}>
        <ErrorNote>{error}</ErrorNote>
        {!all && !error && (
          <div aria-busy="true" className="divide-y divide-rule border-y border-rule">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-[76px] animate-pulse bg-paper/60" />)}
          </div>
        )}
        {all && shown.length === 0 && (
          <Empty title={query ? 'no tickets match' : tab === 'open' ? 'nothing open' : tab === 'closed' ? 'nothing closed yet' : 'no tickets yet'}
            action={!query && <Link to="/new" tabIndex={-1}><Button variant="primary">Raise a request</Button></Link>}>
            {query ? 'Try a ticket number, a subject, or a status.'
              : tab === 'open' ? 'Every request you raised has been settled. New ones show up here the moment you submit them.'
              : tab === 'closed' ? 'Requests move here once they are approved, declined or resolved.'
              : 'Raise a request and follow it here, step by step, until it closes.'}
          </Empty>
        )}
        {shown.length > 0 && (
          <ol className="border-t border-ink">
            {shown.map((r) => (
              <li key={r.id}>
                <Link to={`/tickets/${r.id}`}
                  className="group grid grid-cols-[84px_minmax(0,1fr)_240px_132px_20px] items-center gap-6 border-b border-rule px-1 py-4 transition-colors duration-100 hover:bg-sheet focus-visible:bg-sheet">
                  <span className="tabular text-[12px] font-medium tracking-[0.06em] text-ink-3">{ticketNo(r.id)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-medium leading-snug text-black">{ticketSubject(r)}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-ink-3">{r.workflow_name}</span>
                  </span>
                  <span className="min-w-0 space-y-1 text-[13px]">
                    <span className="block"><TicketChip run={r} /></span>
                    <span className="block truncate"><TicketProgress run={r} /></span>
                  </span>
                  <span className="tabular text-[12.5px] text-ink-2">
                    <span className="block">{fmtDate(r.started_at)}</span>
                    <span className="block text-ink-3">{fmtClock(r.started_at).slice(0, 5)} · {ago(r.started_at)}</span>
                  </span>
                  <ChevronRight size={16} className="text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

function Stat({ k, v, tone, hint, to, last }: { k: string; v: number | string; tone?: 'blue'; hint?: string; to?: string; last?: boolean }) {
  const body = (
    <div className={`px-5 py-4 ${last ? '' : 'border-r border-rule'}`}>
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">{k}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className={`tabular font-display text-[32px] font-medium leading-none ${tone === 'blue' ? 'text-blue' : 'text-black'}`}>{v}</span>
        {hint && <span className="text-[12px] font-medium text-blue">{hint} →</span>}
      </dd>
    </div>
  )
  return to ? <Link to={to} className="block transition-colors hover:bg-sheet">{body}</Link> : body
}
