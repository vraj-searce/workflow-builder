import { useState } from 'react'
import { Tabs, tabPanelProps } from '../components/Tabs'
import { Link } from 'react-router-dom'
import { api, useApi } from '../api'
import { Empty, ErrorNote, fmtDate, fmtTime, PageHeader } from '../components/ui'
import type { MockRecord } from '../types'

const SYSTEMS = [
  { key: 'sap_s4', label: 'SAP S/4HANA', note: 'Cost centers, requisitions, purchase orders and employees.' },
  { key: 'zoho', label: 'Zoho', note: 'Vendors, synced purchase orders and directory users.' },
  { key: 'email', label: 'Email outbox', note: 'Every notification a run sent. Nothing leaves this machine.' },
]

export default function MockData() {
  const [system, setSystem] = useState('sap_s4')
  const { data, error } = useApi(api.mockData, [], 4000)
  const records = (data ?? []).filter((r) => r.system === system)
  const byEntity = new Map<string, MockRecord[]>()
  for (const r of records) byEntity.set(r.entity, [...(byEntity.get(r.entity) ?? []), r])
  const current = SYSTEMS.find((s) => s.key === system)!

  return (
    <div className="mx-auto max-w-[1200px] px-10 py-10">
      <PageHeader
        title="mock systems"
        subtitle="What the mocked connectors wrote. Swap in the real SAP and Zoho connectors and these records land in the real systems instead."
        actions={<span className="border border-ink-3 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2">Mode · mock</span>}
      />
      <Tabs label="System" idBase="mock" value={system} onChange={setSystem} className="mb-2"
        tabs={SYSTEMS.map((s) => ({ key: s.key, label: s.label, count: (data ?? []).filter((r) => r.system === s.key).length }))} />
      <p className="mb-8 text-[13px] text-ink-3">{current.note}</p>
      <div {...tabPanelProps('mock', system)}>
      <ErrorNote>{error}</ErrorNote>
      {data && records.length === 0 && <Empty title="no records yet">Run a workflow that calls {current.label} and its records appear here.</Empty>}
      {system === 'email' ? <Outbox records={records} /> : (
        <div className="space-y-10">
          {[...byEntity.entries()].map(([entity, rows]) => <EntityTable key={entity} entity={entity} rows={rows} />)}
        </div>
      )}
      </div>
    </div>
  )
}

function EntityTable({ entity, rows }: { entity: string; rows: MockRecord[] }) {
  const all = [...new Set(rows.flatMap((r) => Object.keys(r.data)))]
  const numeric = new Set(all.filter((c) => rows.every((r) => r.data[c] == null || typeof r.data[c] === 'number')))
  // Read like a register: identifiers, then names, then the rest, figures, dates, and status last.
  const ranked = all.map((c, i) => ({ c, i, w: rank(c, numeric.has(c), rows) })).sort((a, b) => a.w - b.w || a.i - b.i).map((x) => x)
  // Over nine columns, drop from the middle of the register (plain text) rather than the status at its end.
  const columns = (ranked.length > 9 ? [...ranked.filter((x) => x.w !== 2).concat(ranked.filter((x) => x.w === 2)).slice(0, 9)].sort((a, b) => a.w - b.w || a.i - b.i) : ranked).map((x) => x.c)
  return (
    <section>
      <h2 className="mb-3 flex items-baseline gap-2 font-display text-[18px] font-medium lowercase text-black">
        {entity.replace(/_/g, ' ')}s <span className="tabular font-sans text-[13px] font-normal text-ink-3">{rows.length}</span>
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-ink text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-2">
              {columns.map((c) => <th key={c} scope="col" className={`whitespace-nowrap pb-2 pr-5 font-semibold ${numeric.has(c) ? 'text-right' : ''}`}>{c.replace(/_/g, ' ')}</th>)}
              <th scope="col" className="pb-2 text-right font-semibold">Run</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="h-10 border-b border-rule transition-colors hover:bg-sheet">
                {columns.map((c) => (
                  <td key={c} className={`max-w-56 truncate whitespace-nowrap pr-5 ${numeric.has(c) ? 'tabular text-right text-ink' : 'text-ink-2'}`}>{fmt(r.data[c])}</td>
                ))}
                <td className="text-right">
                  {r.run_id
                    ? <Link className="tabular text-[13px] font-medium text-blue underline-offset-4 hover:underline" to={`/runs/${r.run_id}`}>#{r.run_id}</Link>
                    : <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">Seed</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Outbox({ records }: { records: MockRecord[] }) {
  return (
    <ol className="border-t border-ink">
      {records.map((r) => {
        const d = r.data as { to: string[]; subject: string; body: string; sent_at: string; workflow?: string }
        return (
          <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_180px] gap-8 border-b border-rule py-5">
            <div className="min-w-0">
              <div className="text-[16px] font-medium text-ink">{d.subject}</div>
              <div className="mt-0.5 truncate text-[12.5px] text-ink-3">To {d.to.join(', ')}</div>
              {d.body && <p className="mt-3 max-w-[72ch] whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{d.body}</p>}
            </div>
            <div className="text-right text-[12px] text-ink-3">
              {r.run_id && <Link className="tabular font-medium text-blue underline-offset-4 hover:underline" to={`/runs/${r.run_id}`}>Run #{r.run_id}</Link>}
              <div className="tabular mt-0.5">{fmtTime(d.sent_at)}</div>
              <div className="tabular mt-0.5 text-[11px] tracking-[0.04em]">{r.external_id}</div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function rank(c: string, isNumber: boolean, rows: MockRecord[]) {
  if (/(^id$|_id$|number$|_no$|code$|^key$)/i.test(c)) return 0
  if (/(name|title|subject)/i.test(c)) return 1
  if (/(status|state)$/i.test(c)) return 5
  if (rows.some((r) => typeof r.data[c] === 'string' && ISO_DATE.test(r.data[c] as string))) return 4
  return isNumber ? 3 : 2
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(T.*)?$/

function fmt(v: unknown) {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'number') return v.toLocaleString()
  if (typeof v === 'string') {
    const m = ISO_DATE.exec(v)
    // Date-only values are calendar days: format the parts as written, so no timezone can shift them.
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
      return m[4] ? fmtDate(v) : `${m[3]}-${MONTHS[+m[2] - 1]}-${m[1]}`
    }
    return v
  }
  return JSON.stringify(v)
}
