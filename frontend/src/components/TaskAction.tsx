import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import type { Task } from '../types'
import { FormFields, missingRequired } from './FormFields'
import { Button, ErrorNote, inputCls } from './ui'

/** Approve / reject or fill-in controls for a pending task. */
export function TaskAction({ task, onDone }: { task: Task; onDone: () => void }) {
  const [comment, setComment] = useState('')
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (body: Parameters<typeof api.completeTask>[1]) => {
    setBusy(true)
    setError(undefined)
    try {
      await api.completeTask(task.id, body)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  if (task.kind === 'form') {
    const fields = task.fields ?? []
    return (
      <div className="space-y-3">
        <FormFields fields={fields} values={values} onChange={setValues} />
        <ErrorNote>{error}</ErrorNote>
        <Button variant="primary" disabled={busy} onClick={() => {
          const missing = missingRequired(fields, values)
          if (missing.length) return setError(`Please fill in: ${missing.join(', ')}`)
          submit({ values })
        }}>Submit</Button>
      </div>
    )
  }
  return (
    <div className="space-y-2.5">
      <textarea className={inputCls} rows={2} aria-label="Comment" placeholder="Comment (optional, shared with the requester)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <Button variant="success" disabled={busy} onClick={() => submit({ decision: 'approved', comment })}><Check size={14} strokeWidth={2.5} /> Approve</Button>
        <Button variant="danger" disabled={busy} onClick={() => submit({ decision: 'rejected', comment })}><X size={14} strokeWidth={2.5} /> Reject</Button>
      </div>
    </div>
  )
}
