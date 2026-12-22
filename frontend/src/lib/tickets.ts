import type { RunSummary, Step, Task } from '../types'
import { humanize } from '../components/ui'

/** A run, as the people who raise and approve requests know it: a ticket. */
export const ticketNo = (id: number) => `TKT-${String(id).padStart(4, '0')}`

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')

/** A ticket's subject, read from what was submitted: no workflow has to declare one. */
export function ticketSubject(run: Pick<RunSummary, 'input' | 'workflow_name'>): string {
  const s = rawSubject(run)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function rawSubject(run: Pick<RunSummary, 'input' | 'workflow_name'>): string {
  const i = run.input ?? {}
  const direct = str(i.subject) || str(i.title) || str(i.summary) || str(i.item)
  if (direct) return direct
  const person = [str(i.first_name), str(i.last_name)].filter(Boolean).join(' ')
  if (str(i.system) && str(i.access_level)) return `${str(i.access_level)} access to ${str(i.system)}${person ? ` for ${person}` : ''}`
  if (person) return `${person}${str(i.position) ? `, ${str(i.position)}` : ''}`
  return run.workflow_name
}

export type TicketState = 'open' | 'closed' | 'cancelled' | 'stuck'

/** Run status in ticket words: a run that is waiting or running is open; a finished one is closed with an outcome. */
export function ticketState(run: Pick<RunSummary, 'status'>): TicketState {
  if (run.status === 'completed') return 'closed'
  if (run.status === 'cancelled') return 'cancelled'
  if (run.status === 'failed') return 'stuck'
  return 'open'
}

export const STATE_LABEL: Record<TicketState, string> = { open: 'Open', closed: 'Closed', cancelled: 'Cancelled', stuck: 'Needs attention' }

export const outcomeLabel = (run: Pick<RunSummary, 'outcome'>) => (run.outcome ? humanize(run.outcome) : null)

/** Steps a person takes part in; everything else is the system working. */
export const PEOPLE_STEPS = new Set(['trigger', 'form_input', 'approval', 'end'])

/**
 * The finished task behind a human step. A step that ran twice (a loop) has one task per run of
 * it, so pick the one raised closest to when this step started rather than the latest.
 */
export function taskForStep(step: Step, tasks: Task[]): Task | undefined {
  const at = new Date(step.started_at).getTime()
  return tasks
    .filter((t) => t.node_id === step.node_id && t.status === 'completed')
    .sort((a, b) => Math.abs(new Date(a.created_at).getTime() - at) - Math.abs(new Date(b.created_at).getTime() - at))[0]
}

/** A submitted value as text: no "null" or "[object Object]" on screen. */
export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') return v.toLocaleString()
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** How long a ticket took or has been open, in the words a requester uses ("under a minute", "20 h"). */
export function ticketDuration(start: string, end: string | null, now = Date.now()) {
  const s = Math.max(0, ((end ? new Date(end).getTime() : now) - new Date(start).getTime()) / 1000)
  if (s < 60) return 'under a minute'
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h`
  const d = Math.floor(s / 86400)
  return `${d} day${d === 1 ? '' : 's'}`
}

/** "12 min ago", "3 h ago", "2 d ago": for a ticket's age at a glance, with the exact date next to it. */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} d ago`
}
