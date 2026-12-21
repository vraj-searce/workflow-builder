import type { ButtonHTMLAttributes, ReactNode } from 'react'

/* ---------- actions ---------- */
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-blue text-white border border-blue hover:bg-blue-deep hover:border-blue-deep disabled:bg-grid disabled:border-grid disabled:text-white',
  // "success" is the go-ahead action (Run, Approve): same weight as primary, so blue stays the one action colour.
  success: 'bg-blue text-white border border-blue hover:bg-blue-deep hover:border-blue-deep disabled:bg-grid disabled:border-grid',
  secondary: 'bg-white text-ink border border-ink hover:bg-sheet disabled:border-rule-strong disabled:text-mute',
  danger: 'bg-white text-stop border border-stop/60 hover:border-stop hover:bg-stop/5 disabled:text-mute disabled:border-rule',
  ghost: 'text-ink-2 border border-transparent hover:text-ink hover:bg-paper disabled:text-mute',
}

export function Button({ variant = 'secondary', size = 'md', className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const sz = size === 'sm' ? 'h-7 px-2.5 text-[11px]' : 'h-9 px-3.5 text-[12px]'
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex shrink-0 select-none items-center justify-center gap-1.5 rounded-sq font-medium uppercase tracking-[0.08em] transition-colors duration-150 disabled:cursor-not-allowed ${sz} ${VARIANTS[variant]} ${className}`}
    />
  )
}

/* ---------- state: drawn as line form, readable without colour ---------- */
type Form = 'solid' | 'dashed' | 'struck' | 'double'
const STATE: Record<string, { form: Form; tone: string }> = {
  completed: { form: 'solid', tone: 'text-ink' },
  approved: { form: 'solid', tone: 'text-go' },
  running: { form: 'solid', tone: 'text-blue' },
  waiting: { form: 'dashed', tone: 'text-blue' },
  pending: { form: 'dashed', tone: 'text-blue' },
  failed: { form: 'double', tone: 'text-stop' },
  rejected: { form: 'double', tone: 'text-stop' },
  cancelled: { form: 'struck', tone: 'text-ink-3' },
}

export function StateGlyph({ form, className = '' }: { form: Form; className?: string }) {
  return (
    <svg width="18" height="10" viewBox="0 0 18 10" aria-hidden className={`shrink-0 ${className}`}>
      {form === 'solid' && <line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" strokeWidth="2.5" />}
      {form === 'dashed' && <line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3.5 2.5" />}
      {form === 'double' && <><line x1="1" y1="3" x2="17" y2="3" stroke="currentColor" strokeWidth="1.6" /><line x1="1" y1="7" x2="17" y2="7" stroke="currentColor" strokeWidth="1.6" /></>}
      {form === 'struck' && <><line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" strokeWidth="1" /><line x1="6" y1="9" x2="12" y2="1" stroke="currentColor" strokeWidth="1.4" /></>}
    </svg>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATE[status] ?? STATE.cancelled
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-medium ${s.tone}`}>
      <StateGlyph form={s.form} />
      <span className={status === 'cancelled' ? 'line-through decoration-1' : ''}>{status}</span>
    </span>
  )
}

/* ---------- containers ---------- */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`border border-rule bg-white ${className}`}>{children}</div>
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-ink pb-5">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-medium lowercase leading-[1.15] tracking-[-0.01em] text-black">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-[70ch] text-[14px] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Empty({ title, children, action }: { title?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-rule-strong bg-sheet/50 px-8 py-12 text-center">
      {title && <div className="font-display text-[18px] font-medium lowercase text-ink">{title}</div>}
      <p className="mx-auto mt-1.5 max-w-[52ch] text-[14px] text-ink-2">{children}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <div role="alert" className="flex gap-2.5 border border-stop/40 bg-stop/[0.04] px-3 py-2.5 text-[13px] text-stop">
      <StateGlyph form="double" className="mt-[5px]" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/* ---------- form controls ---------- */
export const inputCls =
  'w-full rounded-sq border border-rule-strong bg-white px-2.5 py-[7px] text-[14px] text-ink placeholder:text-ink-3/70 transition-colors duration-150 hover:border-ink-3 focus:border-blue focus:outline-none focus:ring-2 focus:ring-blue/15 disabled:bg-paper disabled:text-ink-2 disabled:hover:border-rule-strong'

export const monoInputCls = `${inputCls} font-mono text-[12px]`

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-2">{children}</span>
      {hint && <span className="truncate text-[11px] text-ink-3">{hint}</span>}
    </div>
  )
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3 border-b border-rule pb-1.5">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">{children}</h2>
      {aside && <span className="text-[12px] text-ink-3">{aside}</span>}
    </div>
  )
}

export function JsonView({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-[12px] text-ink-3">none</span>
  return (
    <pre className="max-h-72 overflow-auto border border-rule bg-sheet p-3 font-mono text-[11.5px] leading-relaxed text-navy">
      {JSON.stringify(value, null, 2)}
    </pre>
  )
}

/* ---------- identity ---------- */
/** Stand-in for the Searce ring mark; swap for the official logo asset from the brand Drive. */
export function RingMark({ size = 30, ring = '#0064FF' }: { size?: number; ring?: string }) {
  const w = size * 0.2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={(size - w) / 2} fill="none" stroke={ring} strokeWidth={w} />
    </svg>
  )
}

export function Avatar({ name, size = 32, className = '' }: { name: string; size?: number; className?: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-blue font-medium text-white ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.38) }}>{initials}</span>
  )
}

/* ---------- formatting (brand dates: DD-Mmm-YYYY) ---------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`
}

export function fmtTime(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${fmtDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function fmtClock(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** "manager_rejected" -> "manager rejected": stored codes read as words. */
export function humanize(code: string | null | undefined) {
  return code ? code.replace(/_/g, ' ') : '—'
}

export function duration(start: string, end: string | null) {
  const ms = (end ? new Date(end) : new Date()).getTime() - new Date(start).getTime()
  if (ms < 1000) return `${ms} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`
  return `${(ms / 3_600_000).toFixed(1)} h`
}
