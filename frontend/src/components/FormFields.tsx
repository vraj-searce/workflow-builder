import type { FormField } from '../types'
import { inputCls, Label } from './ui'

/** Renders a form from field definitions (trigger forms and Form Input tasks). */
export function FormFields({ fields, values, onChange }: {
  fields: FormField[]
  values: Record<string, unknown>
  onChange: (values: Record<string, unknown>) => void
}) {
  const set = (name: string, v: unknown) => onChange({ ...values, [name]: v })
  return (
    <div className="space-y-4">
      {fields.map((f) => {
        const value = (values[f.name] ?? '') as string | number
        const label = (
          <Label>
            {f.label || f.name}
            {f.required && <span className="text-stop" aria-label="required"> *</span>}
          </Label>
        )
        let control
        if (f.type === 'textarea') {
          control = <textarea className={inputCls} rows={3} value={value} onChange={(e) => set(f.name, e.target.value)} />
        } else if (f.type === 'select') {
          control = (
            <select className={inputCls} value={value} onChange={(e) => set(f.name, e.target.value)}>
              <option value="">Select…</option>
              {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          )
        } else {
          control = (
            <input
              className={inputCls}
              type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
              value={value}
              onChange={(e) => set(f.name, f.type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}
            />
          )
        }
        return <label key={f.name} className="block">{label}{control}</label>
      })}
    </div>
  )
}

export function exampleValues(fields: FormField[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter((f) => f.example !== undefined).map((f) => [f.name, f.example]))
}

export function missingRequired(fields: FormField[], values: Record<string, unknown>) {
  return fields.filter((f) => f.required && (values[f.name] === undefined || values[f.name] === '')).map((f) => f.label || f.name)
}
