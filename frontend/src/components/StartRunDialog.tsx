import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { FormField } from '../types'
import { useUser } from '../user'
import { exampleValues, FormFields, missingRequired } from './FormFields'
import { Button, ErrorNote } from './ui'

export function StartRunDialog({ workflowId, workflowName, onClose }: { workflowId: number; workflowName: string; onClose: () => void }) {
  const navigate = useNavigate()
  const { isAdmin, runPath } = useUser()
  const [fields, setFields] = useState<FormField[] | null>(null)
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.startForm(workflowId).then((r) => setFields(r.fields)).catch((e) => setError(e.message))
  }, [workflowId])

  const submit = async () => {
    const missing = missingRequired(fields ?? [], values)
    if (missing.length) return setError(`Please fill in: ${missing.join(', ')}`)
    setBusy(true)
    try {
      const run = await api.startRun(workflowId, values)
      navigate(runPath(run.id))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const examples = fields ? exampleValues(fields) : {}
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#001630]/45 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="start-run-title"
        className="flex max-h-[90vh] w-full max-w-[540px] flex-col border border-ink bg-white shadow-[0_30px_70px_-30px_rgba(0,22,48,0.6)]"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <div className="flex items-start justify-between gap-4 border-b border-ink px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h2 id="start-run-title" className="truncate font-display text-[22px] font-medium lowercase leading-tight text-black">{workflowName}</h2>
            <p className="mt-1 text-[13px] text-ink-3">{isAdmin ? 'Starts on the current revision. You can follow it step by step once it starts.' : 'Your ticket opens as soon as you submit. You can follow it from My tickets.'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-sq text-ink-2 transition-colors hover:bg-sheet hover:text-ink"><X size={18} /></button>
        </div>
        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {fields === null && !error && (
            <div className="space-y-4" aria-busy="true">{[0, 1, 2].map((i) => <div key={i}><div className="mb-2 h-2.5 w-24 animate-pulse bg-rule" /><div className="h-9 animate-pulse bg-paper" /></div>)}</div>
          )}
          {fields?.length === 0 && <p className="text-[14px] text-ink-2">This request needs nothing more from you. Submit it to open the ticket.</p>}
          {fields && fields.length > 0 && <FormFields fields={fields} values={values} onChange={setValues} />}
          <ErrorNote>{error}</ErrorNote>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-rule bg-paper px-6 py-3.5">
          <div>
            {Object.keys(examples).length > 0 && (
              <Button variant="ghost" onClick={() => setValues({ ...examples })}>Fill example data</Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} disabled={busy || fields === null}>{busy ? (isAdmin ? 'Starting…' : 'Submitting…') : isAdmin ? 'Start run' : 'Submit request'}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
