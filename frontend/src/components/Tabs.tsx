import { useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface TabDef { key: string; label: ReactNode; count?: number }

/**
 * Tab bar with the full keyboard pattern: arrows move and select, Home/End jump, only the
 * selected tab is in the tab order. Pair it with an element carrying `id={panelId}` and
 * `role="tabpanel"` around the content the tabs switch.
 */
export function Tabs({ tabs, value, onChange, label, idBase, className = '', bare = false }: {
  tabs: TabDef[]; value: string; onChange: (key: string) => void; label: string; idBase: string; className?: string; bare?: boolean
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const move = (e: KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].key)
    refs.current[tabs[next].key]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className={`flex gap-7 ${bare ? '' : 'border-b border-rule'} ${className}`}>
      {tabs.map((t, i) => {
        const on = t.key === value
        return (
          <button key={t.key} ref={(el) => { refs.current[t.key] = el }} type="button" role="tab" id={`${idBase}-tab-${t.key}`}
            aria-selected={on} aria-controls={`${idBase}-panel`} tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)} onKeyDown={(e) => move(e, i)}
            className={`-mb-px flex items-center gap-2 border-b-2 pb-2.5 text-[13px] font-medium transition-colors ${on ? 'border-blue text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>
            {t.label}
            {t.count !== undefined && <span className={`tabular text-[12px] ${on ? 'text-blue' : 'text-ink-3'}`}>{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export const tabPanelProps = (idBase: string, key: string) =>
  ({ role: 'tabpanel' as const, id: `${idBase}-panel`, 'aria-labelledby': `${idBase}-tab-${key}` })
