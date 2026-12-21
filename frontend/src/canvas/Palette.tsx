import { NODE_TYPES, PALETTE_ORDER } from './registry'

export const DRAG_TYPE = 'application/x-workflow-node'

const GROUPS: { title: string; types: string[] }[] = [
  { title: 'Start and finish', types: ['trigger', 'end'] },
  { title: 'People', types: ['form_input', 'approval'] },
  { title: 'Logic and systems', types: PALETTE_ORDER.filter((t) => !['trigger', 'end', 'form_input', 'approval'].includes(t)) },
]

export function Palette() {
  return (
    <aside aria-label="Step types" className="flex w-[232px] shrink-0 flex-col overflow-y-auto border-r border-rule bg-white">
      <div className="border-b border-rule px-4 pb-3 pt-4">
        <h2 className="font-display text-[16px] font-medium lowercase text-black">steps</h2>
        <p className="mt-0.5 text-[12px] leading-snug text-ink-3">Drag onto the sheet, then draw from a step's bottom port to the next step.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.title} className="px-2 pb-1 pt-3">
          <h3 className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3">{g.title}</h3>
          {g.types.map((type) => {
            const def = NODE_TYPES[type]
            const Icon = def.icon
            return (
              <div
                key={type}
                draggable
                title={def.description}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, type)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                className="group flex cursor-grab items-center gap-2.5 rounded-sq px-2 py-1.5 transition-colors duration-150 hover:bg-sheet active:cursor-grabbing"
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center ${def.chip}`}><Icon size={16} strokeWidth={1.75} /></span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink">{def.label}</span>
                  <span className="line-clamp-2 block text-[11.5px] leading-snug text-ink-3">{def.description}</span>
                </span>
              </div>
            )
          })}
        </section>
      ))}
      <p className="mt-auto border-t border-rule px-4 py-3 text-[11.5px] leading-relaxed text-ink-3">
        Select a step or line and press <kbd className="border border-rule-strong px-1 font-sans text-[10.5px]">Delete</kbd> to remove it.
      </p>
    </aside>
  )
}
