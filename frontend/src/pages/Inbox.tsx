import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, useApi } from '../api'
import { Tabs, tabPanelProps } from '../components/Tabs'
import { TaskAction } from '../components/TaskAction'
import { Empty, ErrorNote, fmtClock, fmtDate, humanize, PageHeader, StateGlyph } from '../components/ui'
import { ago, showValue, ticketNo } from '../lib/tickets'
import type { Task } from '../types'
import { useUser } from '../user'

type Tab = 'pending' | 'completed'

/** The decisions and forms assigned to you: what is waiting, and what you have already settled. */
export default function Inbox() {
  const { user, users, runPath } = useUser()
  const [tab, setTab] = useState<Tab>('pending')
  const pending = useApi(() => api.tasks(true, 'pending'), [user.id], 5000)
  const completed = useApi(() => api.tasks(true, 'completed'), [user.id], tab === 'completed' ? 8000 : false)
  const list = tab === 'pending' ? pending : completed
  const reloadAll = () => { pending.reload(); completed.reload() }
  const name = (id: number | null) => users.find((u) => u.id === id)?.name

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader title="my tasks"
        subtitle={tab === 'pending'
          ? pending.data?.length
            ? `${pending.data.length} ${pending.data.length === 1 ? 'decision is' : 'decisions are'} waiting on ${user.name}. Each ticket stays paused until you act.`
            : `Approvals and forms assigned to ${user.name}.`
          : `Everything ${user.name.split(' ')[0]} has already decided or filled in.`} />
      <Tabs label="Tasks" idBase="tasks" value={tab} onChange={(k) => setTab(k as Tab)} className="mb-6"
        tabs={[{ key: 'pending', label: 'Pending', count: pending.data?.length },
               { key: 'completed', label: 'Completed', count: completed.data?.length }]} />

      <div {...tabPanelProps('tasks', tab)}>
        <ErrorNote>{list.error}</ErrorNote>
        {!list.data && !list.error && <div aria-busy="true" className="space-y-5">{[0, 1].map((i) => <div key={i} className="h-40 animate-pulse border border-rule bg-paper/60" />)}</div>}
        {list.data?.length === 0 && tab === 'pending' && (
          <Empty title="nothing waiting on you">
            When a ticket reaches an approval or a form assigned to you, it lands here. To see someone else's queue, switch user from the avatar at the bottom of the left rail.
          </Empty>
        )}
        {list.data?.length === 0 && tab === 'completed' && (
          <Empty title="nothing decided yet">Approvals you give and forms you fill in are kept here, with your comment and the time.</Empty>
        )}
        <div className="space-y-6">
          {tab === 'pending' && pending.data?.map((t) => (
            <article key={t.id} className="grid grid-cols-[minmax(0,1fr)_340px] border border-ink bg-white">
              <div className="min-w-0 p-6">
                <h2 className="text-[19px] font-medium leading-snug text-black">{t.title}</h2>
                <Meta t={t} />
                {t.instructions && <p className="mt-3 max-w-[68ch] whitespace-pre-wrap text-[14px] leading-relaxed text-ink-2">{t.instructions}</p>}
                <Submitted t={t} />
              </div>
              <div className="flex flex-col border-l border-ink bg-sheet p-6">
                <div className="mb-4 flex items-baseline justify-between text-[12px] text-ink-3">
                  <Link to={runPath(t.run_id)} className="tabular inline-flex items-center gap-1 font-medium text-blue underline-offset-4 hover:underline">
                    {ticketNo(t.run_id)}<ArrowUpRight size={13} />
                  </Link>
                  <span className="tabular">Since {fmtDate(t.created_at)} {fmtClock(t.created_at).slice(0, 5)}</span>
                </div>
                <TaskAction task={t} onDone={reloadAll} />
              </div>
            </article>
          ))}

          {tab === 'completed' && completed.data?.map((t) => {
            const yes = t.decision === 'approved'
            const verdict = t.kind === 'approval' ? (yes ? 'Approved' : 'Declined') : 'Submitted'
            return (
              <article key={t.id} className="grid grid-cols-[minmax(0,1fr)_340px] border border-rule-strong bg-white">
                <div className="min-w-0 p-6">
                  <h2 className="text-[19px] font-medium leading-snug text-black">{t.title}</h2>
                  <Meta t={t} />
                  <Submitted t={t} />
                </div>
                <div className="flex flex-col border-l border-rule-strong bg-paper p-6">
                  <div className={`inline-flex items-center gap-2 text-[15px] font-medium ${t.kind === 'approval' ? (yes ? 'text-go' : 'text-stop') : 'text-ink'}`}>
                    <StateGlyph form={t.kind === 'approval' && !yes ? 'double' : 'solid'} />{verdict}
                  </div>
                  <p className="tabular mt-1 text-[12.5px] text-ink-3">
                    {t.completed_at && <>{fmtDate(t.completed_at)} {fmtClock(t.completed_at).slice(0, 5)}, {ago(t.completed_at)}</>}
                    {name(t.completed_by_id) && name(t.completed_by_id) !== user.name && <> by {name(t.completed_by_id)}</>}
                  </p>
                  {t.comment && <p className="mt-3 border border-rule bg-white px-3 py-2 text-[13.5px] leading-relaxed text-ink-2">{t.comment}</p>}
                  {t.kind === 'form' && t.response && Object.keys(t.response).length > 0 && (
                    <dl className="mt-3 space-y-1 text-[13px]">
                      {Object.entries(t.response).map(([k, v]) => (
                        <div key={k} className="flex gap-3"><dt className="w-28 shrink-0 truncate text-ink-3">{humanize(k)}</dt><dd className="tabular min-w-0 truncate text-ink" title={showValue(v)}>{showValue(v)}</dd></div>
                      ))}
                    </dl>
                  )}
                  <Link to={runPath(t.run_id)} className="tabular mt-auto inline-flex items-center gap-1 pt-4 text-[12.5px] font-medium text-blue underline-offset-4 hover:underline">
                    {ticketNo(t.run_id)}<ArrowUpRight size={13} />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Meta({ t }: { t: Task }) {
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-3">
      <span className="bg-wash px-1.5 py-px text-[11px] font-semibold uppercase tracking-[0.08em] text-blue-deep">{t.kind === 'form' ? 'Form' : 'Approval'}</span>
      <span>{t.workflow_name}</span>
    </p>
  )
}

function Submitted({ t }: { t: Task }) {
  if (!t.run_input || Object.keys(t.run_input).length === 0) return null
  return (
    <dl className="mt-5 grid grid-cols-2 border-t border-rule">
      {Object.entries(t.run_input).map(([k, v]) => (
        <div key={k} className="flex min-w-0 items-baseline gap-3 border-b border-rule py-1.5 pr-4 text-[13px]">
          <dt className="w-28 shrink-0 truncate text-[12px] capitalize text-ink-3">{humanize(k)}</dt>
          <dd className="tabular truncate text-ink" title={showValue(v)}>{showValue(v)}</dd>
        </div>
      ))}
    </dl>
  )
}
