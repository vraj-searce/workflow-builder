import { FilePlus2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { SheetThumb } from '../canvas/SheetThumb'
import type { Workflow } from '../types'

/** Start a workflow: a blank sheet, or a copy of one of the examples to adapt. */
export function NewWorkflowDialog({ examples, onClose }: { examples: Workflow[]; onClose: () => void }) {
  const navigate = useNavigate()
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#001630]/45 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="new-wf-title"
        className="flex max-h-[90vh] w-full max-w-[760px] flex-col border border-ink bg-white shadow-[0_30px_70px_-30px_rgba(0,22,48,0.6)]"
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <div className="flex items-start justify-between gap-4 border-b border-ink px-6 pb-4 pt-5">
          <div>
            <h2 id="new-wf-title" className="font-display text-[22px] font-medium lowercase leading-tight text-black">new workflow</h2>
            <p className="mt-1 text-[13px] text-ink-3">Draw one from a blank sheet, or copy an example and change what you need. Nothing goes live until you create it.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-sq text-ink-2 transition-colors hover:bg-sheet hover:text-ink"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto p-6">
          <button ref={first} type="button" onClick={() => navigate('/workflows/new')}
            className="group flex w-full items-center gap-5 border border-ink bg-white p-4 text-left transition-colors hover:bg-sheet">
            <span className="grid h-[72px] w-[112px] shrink-0 place-items-center border border-dashed border-rule-strong bg-sheet text-blue"><FilePlus2 size={22} strokeWidth={1.5} /></span>
            <span className="min-w-0">
              <span className="block font-display text-[18px] font-medium lowercase text-black">blank sheet</span>
              <span className="mt-0.5 block text-[13px] text-ink-2">Starts with a request form and an end. Add approvals, system actions and emails between them.</span>
            </span>
          </button>
          <h3 className="mb-3 mt-6 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2">Or copy an example</h3>
          <ul className="grid grid-cols-2 gap-3">
            {examples.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => navigate(`/workflows/new?from=${w.id}`)}
                  className="flex h-full w-full items-center gap-3 border border-rule-strong bg-white p-3 text-left transition-colors hover:border-ink hover:bg-sheet">
                  <span className="w-[112px] shrink-0 border border-rule"><SheetThumb definition={w.definition} /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium text-ink">{w.name}</span>
                    <span className="tabular block text-[12px] text-ink-3">{w.definition.nodes.length} steps</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
