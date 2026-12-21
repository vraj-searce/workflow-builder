import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'

export interface TitleCell { k: string; v: ReactNode; tone?: 'ok' | 'bad' | 'blue' }

/**
 * The drawing's title block: the sheet's identity, set in the bottom-right corner like an
 * engineering drawing. In the editor it is the version control; in a run it is the run record.
 * It folds down to its title row so it never has to sit on top of the drawing; below a tall
 * desktop screen (a projector, a laptop) it starts folded, so the drawing reads first.
 */
export function TitleBlock({ title, code, cells, children }: {
  title: ReactNode
  code: ReactNode
  cells: TitleCell[]
  children?: ReactNode
}) {
  const [open, setOpen] = useState(() => window.innerHeight >= 1000)
  return (
    <div className="w-[408px] border border-ink bg-white text-ink shadow-[0_14px_30px_-22px_rgba(0,22,48,0.55)]">
      {open && children}
      <div className={`flex items-center gap-3 px-3 py-2 ${open ? 'border-b border-ink' : ''}`}>
        <span className="min-w-0 flex-1 truncate font-display text-[16px] font-medium lowercase leading-tight text-black">{title}</span>
        <span className="tabular shrink-0 text-[11px] font-medium tracking-[0.06em] text-ink-2">{code}</span>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Fold title block' : 'Unfold title block'}
          className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-sq text-ink-3 transition-colors hover:bg-sheet hover:text-ink">
          <ChevronDown size={14} className={`transition-transform duration-200 ${open ? '' : 'rotate-180'}`} />
        </button>
      </div>
      {open && (
        <dl className="grid grid-cols-3">
          {cells.map((c, i) => (
            <div key={c.k} className={`min-w-0 px-3 py-1.5 ${i % 3 !== 2 ? 'border-r' : ''} ${i < cells.length - 3 ? 'border-b' : ''} border-rule`}>
              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">{c.k}</dt>
              <dd className={`tabular truncate text-[12.5px] font-medium ${
                c.tone === 'ok' ? 'text-go' : c.tone === 'bad' ? 'text-stop' : c.tone === 'blue' ? 'text-blue' : 'text-ink'}`}>{c.v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
