import { StateGlyph } from './ui'
import { outcomeLabel, STATE_LABEL, ticketState, type TicketState } from '../lib/tickets'
import type { RunSummary } from '../types'

const FORM: Record<TicketState, { form: 'solid' | 'dashed' | 'struck' | 'double'; tone: string }> = {
  open: { form: 'dashed', tone: 'text-blue' },
  closed: { form: 'solid', tone: 'text-ink' },
  cancelled: { form: 'struck', tone: 'text-ink-3' },
  stuck: { form: 'double', tone: 'text-stop' },
}

/** A ticket's state: glyph in the drawing's line forms, then the word. Readable without colour. */
export function TicketChip({ run, size = 'md' }: { run: Pick<RunSummary, 'status'>; size?: 'md' | 'lg' }) {
  const state = ticketState(run)
  const f = FORM[state]
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${f.tone} ${size === 'lg' ? 'text-[14px]' : 'text-[12.5px]'}`}>
      <StateGlyph form={f.form} />
      <span className={state === 'cancelled' ? 'line-through decoration-1' : ''}>{STATE_LABEL[state]}</span>
    </span>
  )
}

/** What the ticket is doing now (open) or how it ended (closed). */
export function TicketProgress({ run }: { run: Pick<RunSummary, 'status' | 'outcome' | 'current_step' | 'error'> }) {
  const state = ticketState(run)
  if (state === 'open') return <span className="text-ink-2">{run.current_step ? <>At <span className="font-medium text-ink">{run.current_step}</span></> : 'Starting'}</span>
  if (state === 'closed') return <span className="font-medium capitalize text-ink">{outcomeLabel(run) ?? 'Done'}</span>
  if (state === 'stuck') return <span className="text-stop">Something went wrong</span>
  return <span className="text-ink-3">Withdrawn by the requester</span>
}
