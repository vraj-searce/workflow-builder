import { ChevronDown, ChevronRight, CornerDownRight } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, useApi } from '../api'
import { NODE_TYPES } from '../canvas/registry'
import { TaskAction } from '../components/TaskAction'
import { TicketChip } from '../components/TicketBits'
import { Avatar, Button, ErrorNote, fmtClock, fmtDate, humanize, SectionTitle, StateGlyph } from '../components/ui'
import { ago, outcomeLabel, PEOPLE_STEPS, showValue, taskForStep, ticketNo, ticketDuration, ticketState, ticketSubject } from '../lib/tickets'
import type { RunDetail, Step, Task } from '../types'
import { useUser } from '../user'

const TERMINAL = ['completed', 'failed', 'cancelled']

export default function TicketDetailPage() {
  const { id } = useParams()
  return <TicketDetail key={id} runId={Number(id)} />
}

function TicketDetail({ runId }: { runId: number }) {
  const { user, users, isAdmin } = useUser()
  const [poll, setPoll] = useState<number | false>(2000)
  const { data: run, error, reload } = useApi(() => api.run(runId), [runId], poll)
  const [cancelError, setCancelError] = useState<string>()
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  useEffect(() => { setPoll(run && TERMINAL.includes(run.status) ? false : 2000) }, [run?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !run) {
    return (
      <div className="mx-auto max-w-[1200px] px-10 py-10">
        <Crumbs id={runId} />
        <ErrorNote>{error}</ErrorNote>
        <p className="mt-4 text-[14px] text-ink-2">You can open tickets you raised, and tickets that wait on you. <Link to="/" className="text-blue underline underline-offset-4">Back to my tickets</Link></p>
      </div>
    )
  }
  if (!run) return <Skeleton />

  const state = ticketState(run)
  const pending = run.tasks.filter((t) => t.status === 'pending')
  const nameOf = (id: number | null) => users.find((u) => u.id === id)?.name
  const assignee = (t: Task) => nameOf(t.assignee_user_id) ?? t.assignee_email ?? `any ${t.assignee_role}`
  const canCancel = state === 'open' && (isAdmin || run.started_by?.id === user.id)
  const subject = ticketSubject(run)
  const trigger = run.definition.nodes.find((n) => n.type === 'trigger')
  const labels: Record<string, string> = Object.fromEntries(
    ((trigger?.data.config?.fields ?? []) as { name: string; label?: string }[]).map((f) => [f.name, f.label ?? humanize(f.name)]))

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-8">
      <Crumbs id={run.id} />
      <header className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-ink pb-5">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em] text-black">{subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-ink-2">
            <TicketChip run={run} size="lg" />
            <span>{run.workflow_name}</span>
            <span className="tabular text-ink-3">Opened {fmtDate(run.started_at)}, {ago(run.started_at)}</span>
          </div>
        </div>
        {canCancel && (
          <div className="flex items-center gap-2">
            {confirmCancel ? (
              <>
                <span className="text-[13px] text-ink-2">Withdraw this request?</span>
                <Button variant="danger" disabled={cancelling} onClick={async () => {
                  setCancelling(true); setCancelError(undefined)
                  try { await api.cancelRun(run.id) } catch (e) { setCancelError((e as Error).message) } finally { setCancelling(false); setConfirmCancel(false); reload() }
                }}>{cancelling ? 'Withdrawing…' : 'Withdraw'}</Button>
                <Button variant="ghost" onClick={() => setConfirmCancel(false)}>Keep</Button>
              </>
            ) : <Button variant="danger" onClick={() => setConfirmCancel(true)}>Withdraw request</Button>}
          </div>
        )}
      </header>
      {(cancelError || (run.error && state !== 'cancelled')) && <div className="mt-4"><ErrorNote>{cancelError ?? run.error}</ErrorNote></div>}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)_320px] gap-10">
        <div className="min-w-0 space-y-9">
          {pending.filter((t) => t.can_act).map((t) => (
            <section key={t.id} className="border-2 border-blue bg-white" aria-label="Needs your decision">
              <div className="flex items-center justify-between bg-blue px-4 py-2 text-white">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">Your turn</span>
                <span className="text-[11px] uppercase tracking-[0.1em] text-white/80">{t.kind === 'form' ? 'Form' : 'Approval'}</span>
              </div>
              <div className="p-5">
                <h2 className="text-[17px] font-medium leading-snug text-ink">{t.title}</h2>
                {t.instructions && <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-2">{t.instructions}</p>}
                <div className="mt-4"><TaskAction task={t} onDone={reload} /></div>
              </div>
            </section>
          ))}

          <StatusPanel run={run} pending={pending} assignee={assignee} />

          <section>
            <SectionTitle aside={`${run.steps.length} step${run.steps.length === 1 ? '' : 's'}${run.finished_at ? '' : ' so far'}`}>Progress</SectionTitle>
            <Timeline run={run} pending={pending} assignee={assignee} nameOf={nameOf} />
          </section>

          {run.input && Object.keys(run.input).length > 0 && (
            <section>
              <SectionTitle>What was asked for</SectionTitle>
              <dl className="grid grid-cols-2 border-t border-rule">
                {Object.entries(run.input).map(([k, v]) => (
                  <div key={k} className="min-w-0 border-b border-rule py-2.5 pr-5 text-[14px]">
                    <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">{labels[k] ?? humanize(k)}</dt>
                    <dd className="tabular mt-0.5 whitespace-pre-wrap break-words text-ink">{showValue(v)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        <aside aria-label="Ticket details" className="space-y-7">
          <section>
            <SectionTitle>Details</SectionTitle>
            <dl className="text-[13.5px]">
              <Row k="Ticket" v={<span className="tabular font-medium">{ticketNo(run.id)}</span>} />
              <Row k="Type" v={run.workflow_name} />
              <Row k="Requested by" v={run.started_by ? <span className="inline-flex items-center gap-2"><Avatar name={run.started_by.name} size={22} />{run.started_by.name}</span> : 'System'} />
              <Row k="Opened" v={<span className="tabular">{fmtDate(run.started_at)} {fmtClock(run.started_at).slice(0, 5)}</span>} />
              {run.finished_at && <Row k={state === 'closed' ? 'Closed' : 'Ended'} v={<span className="tabular">{fmtDate(run.finished_at)} {fmtClock(run.finished_at).slice(0, 5)}</span>} />}
              <Row k={run.finished_at ? 'Took' : 'Open for'} v={<span className="tabular">{ticketDuration(run.started_at, run.finished_at)}</span>} />
              {outcomeLabel(run) && <Row k="Outcome" v={<span className="font-medium capitalize">{outcomeLabel(run)}</span>} />}
            </dl>
          </section>
          {run.children.length > 0 && (
            <section>
              <SectionTitle>Raised from this ticket</SectionTitle>
              {run.children.map((c) => (
                <Link key={c.id} to={`/tickets/${c.id}`} className="flex items-center gap-2 border-b border-rule py-2 text-[13.5px] transition-colors hover:bg-sheet">
                  <CornerDownRight size={14} className="shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{c.workflow_name}</span>
                  <TicketChip run={c} />
                </Link>
              ))}
            </section>
          )}
          {isAdmin && (
            <Link to={`/runs/${run.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-blue underline-offset-4 hover:underline">Open the drawing <ChevronRight size={13} /></Link>
          )}
        </aside>
      </div>
    </div>
  )
}

function Crumbs({ id }: { id: number }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[12.5px] text-ink-3">
      <Link to="/" className="hover:text-ink">My tickets</Link><ChevronRight size={12} />
      <span className="tabular text-ink">{ticketNo(id)}</span>
    </nav>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-rule py-2">
      <dt className="text-ink-3">{k}</dt>
      <dd className="min-w-0 truncate text-right text-ink">{v}</dd>
    </div>
  )
}

/** The one-glance answer: where is it, and who is it waiting on. */
function StatusPanel({ run, pending, assignee }: { run: RunDetail; pending: Task[]; assignee: (t: Task) => string }) {
  const state = ticketState(run)
  let head: string, sub: ReactNode
  if (state === 'open') {
    const t = pending[0]
    head = t ? `Waiting on ${assignee(t)}` : run.children.some((c) => !TERMINAL.includes(c.status)) ? 'Waiting on a related request' : 'In progress'
    sub = <>{run.current_step ? <>{run.current_step}. </> : null}{t ? `Since ${fmtClock(t.created_at).slice(0, 5)}, ${ago(t.created_at)}.` : 'The system is working on it. This page refreshes on its own.'}</>
  } else if (state === 'closed') {
    head = `Closed: ${outcomeLabel(run) ?? 'done'}`
    sub = <>Settled {fmtDate(run.finished_at)} after {ticketDuration(run.started_at, run.finished_at)}.</>
  } else if (state === 'cancelled') {
    head = 'Withdrawn'
    sub = <>The request was withdrawn on {fmtDate(run.finished_at)} and will not be processed.</>
  } else {
    head = 'Needs attention'
    sub = 'Something stopped this ticket before it finished. An administrator can look into it.'
  }
  return (
    <section aria-label="Status" className="border border-ink bg-white">
      <div className="flex items-center gap-2 border-b border-rule bg-paper px-5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">
        <StateGlyph form={state === 'open' ? 'dashed' : state === 'closed' ? 'solid' : state === 'cancelled' ? 'struck' : 'double'}
          className={state === 'open' ? 'text-blue' : state === 'stuck' ? 'text-stop' : state === 'closed' ? 'text-ink' : 'text-ink-3'} />
        Status
      </div>
      <div className="px-5 py-4">
        <div className="font-display text-[24px] font-medium leading-tight text-black">{head}</div>
        <p className="mt-1 text-[14px] text-ink-2">{sub}</p>
      </div>
    </section>
  )
}

type Item = { kind: 'step'; step: Step } | { kind: 'auto'; steps: Step[] }

function Timeline({ run, pending, assignee, nameOf }: { run: RunDetail; pending: Task[]; assignee: (t: Task) => string; nameOf: (id: number | null) => string | undefined }) {
  const items = useMemo(() => {
    const out: Item[] = []
    for (const s of run.steps) {
      const major = PEOPLE_STEPS.has(s.node_type) || s.status !== 'completed'
      const last = out[out.length - 1]
      if (major) out.push({ kind: 'step', step: s })
      else if (last?.kind === 'auto') last.steps.push(s)
      else out.push({ kind: 'auto', steps: [s] })
    }
    return out
  }, [run.steps])

  return (
    <ol>
      {items.map((it, i) => {
        const next = items[i + 1]
        const nextWaiting = next?.kind === 'step' && (next.step.status === 'waiting' || next.step.status === 'running')
        const isLast = i === items.length - 1
        return (
          <li key={it.kind === 'step' ? it.step.id : `auto-${it.steps[0].id}`} className="relative grid grid-cols-[40px_minmax(0,1fr)] gap-4 pb-6 last:pb-0">
            {!isLast && <span aria-hidden className={`absolute left-[15px] top-8 bottom-0 w-0 border-l-2 ${nextWaiting ? 'border-dashed border-blue' : 'border-blue'}`} />}
            {it.kind === 'auto'
              ? <AutoGroup steps={it.steps} />
              : <StepItem step={it.step} run={run} pending={pending} assignee={assignee} nameOf={nameOf} />}
          </li>
        )
      })}
    </ol>
  )
}

function Chip({ type, waiting }: { type: string; waiting?: boolean }) {
  const def = NODE_TYPES[type]
  const Icon = def?.icon
  const chip = <span className={`grid h-8 w-8 place-items-center ${def?.chip ?? 'bg-white ring-1 ring-inset ring-rule-strong'}`}>{Icon && <Icon size={15} strokeWidth={1.75} />}</span>
  return waiting ? <span className="waiting-border z-[1] block h-9 w-9 p-[2px]"><span className="block bg-white">{chip}</span></span> : <span className="z-[1] block">{chip}</span>
}

function StepItem({ step, run, pending, assignee, nameOf }: { step: Step; run: RunDetail; pending: Task[]; assignee: (t: Task) => string; nameOf: (id: number | null) => string | undefined }) {
  const done = taskForStep(step, run.tasks)
  const waitingTask = step.status === 'waiting' ? pending.find((t) => t.node_id === step.node_id) : undefined
  const by = done ? nameOf(done.completed_by_id) : undefined
  const waiting = step.status === 'waiting' || step.status === 'running'
  let title = step.node_label ?? humanize(step.node_type)
  let line: ReactNode = null
  if (step.node_type === 'trigger') { title = 'Request submitted'; line = run.started_by ? `By ${run.started_by.name}` : null }
  else if (step.node_type === 'end') { line = outcomeLabel(run) ? <span className="capitalize">{outcomeLabel(run)}</span> : null }
  else if (waitingTask) line = <span className="font-medium text-blue">Waiting on {assignee(waitingTask)}</span>
  else if (waiting) line = <span className="font-medium text-blue">In progress</span>
  else if (step.status === 'failed' && (step.error === 'Cancelled' || run.status === 'cancelled')) line = <span className="text-ink-3">Withdrawn before it was settled</span>
  else if (step.status === 'failed') line = <span className="text-stop">Stopped with an error</span>
  else if (done?.kind === 'approval') {
    const yes = done.decision === 'approved'
    line = <span className={`inline-flex items-center gap-1.5 font-medium ${yes ? 'text-go' : 'text-stop'}`}><StateGlyph form={yes ? 'solid' : 'double'} />{yes ? 'Approved' : 'Declined'}{by && <span className="font-normal text-ink-2">by {by}</span>}</span>
  } else if (done?.kind === 'form') line = <span className="text-ink-2">Completed{by ? ` by ${by}` : ''}</span>

  return (
    <>
      <Chip type={step.node_type} waiting={waiting} />
      <div className="min-w-0 pt-0.5">
        <div className="flex items-baseline justify-between gap-4">
          <span className={`text-[15px] font-medium leading-snug ${step.status === 'cancelled' ? 'text-ink-3 line-through' : 'text-ink'}`}>{title}</span>
          <span className="tabular shrink-0 text-[12px] text-ink-3">{fmtDate(step.started_at)} {fmtClock(step.finished_at ?? step.started_at).slice(0, 5)}</span>
        </div>
        {line && <div className="mt-0.5 text-[13.5px]">{line}</div>}
        {done?.comment && <p className="mt-2 border border-rule bg-paper px-3 py-2 text-[13.5px] leading-relaxed text-ink-2">{done.comment}</p>}
        {step.error && step.error !== 'Cancelled' && <div className="mt-2"><ErrorNote>{step.error}</ErrorNote></div>}
      </div>
    </>
  )
}

function AutoGroup({ steps }: { steps: Step[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span className="z-[1] grid h-8 w-8 place-items-center bg-white ring-1 ring-inset ring-rule-strong"><StateGlyph form="solid" className="text-ink-3" /></span>
      <div className="min-w-0 pt-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1.5 text-[13.5px] text-ink-2 transition-colors hover:text-ink">
          {steps.length} automatic step{steps.length === 1 ? '' : 's'}
          <ChevronDown size={14} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <ul className="mt-2 space-y-1 border-l border-rule pl-3 text-[13px] text-ink-2">
            {steps.map((s) => <li key={s.id} className="flex items-baseline justify-between gap-4"><span>{s.node_label ?? humanize(s.node_type)}</span><span className="tabular text-[12px] text-ink-3">{fmtClock(s.started_at)}</span></li>)}
          </ul>
        )}
      </div>
    </>
  )
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10" aria-busy="true" aria-label="Loading ticket">
      <div className="h-3 w-40 animate-pulse bg-rule" />
      <div className="mt-4 h-8 w-96 animate-pulse bg-rule" />
      <div className="mt-10 grid grid-cols-[1fr_320px] gap-10"><div className="h-64 animate-pulse bg-paper" /><div className="h-64 animate-pulse bg-paper" /></div>
    </div>
  )
}

