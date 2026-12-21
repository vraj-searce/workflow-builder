import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { AlertTriangle } from 'lucide-react'
import { createContext, useContext } from 'react'
import { StateGlyph, StatusBadge } from '../components/ui'
import type { NodeData } from '../types'
import { NODE_TYPES, type NodeMeta } from './registry'

export const NodeMetaContext = createContext<NodeMeta>({ connectors: [], users: [], workflows: [] })

/** Steps are drafted as cells 10 grid units wide (24px unit). */
export const GRID = 24
export const NODE_W = 240

export function WorkflowNode({ type, data, selected }: NodeProps<Node<NodeData>>) {
  const meta = useContext(NodeMetaContext)
  const def = NODE_TYPES[type]
  if (!def) return <div className="border border-stop bg-white p-2 text-[12px] text-stop">Unknown step type: {type}</div>
  const Icon = def.icon
  const summary = def.summary(data.config ?? {}, meta)
  const run = data.runStatus as string | undefined
  const waiting = run === 'waiting' || run === 'running'
  const unvisited = run === 'unvisited'
  const dimmed = data.dim === true

  const frame = data.hasError
    ? 'border-stop ring-2 ring-stop/25'
    : run === 'failed' ? 'border-stop border-2'
    : waiting ? 'border-transparent'
    : unvisited ? 'border-rule-strong'
    : 'border-ink'

  return (
    <div
      style={{ width: NODE_W }}
      className={`relative bg-white transition-[opacity,box-shadow] duration-200 ${frame} border ${
        selected ? 'outline-2 outline-offset-[3px] outline-blue' : ''} ${
        unvisited ? 'opacity-45' : ''} ${dimmed ? 'opacity-25' : ''} ${
        data.highlight ? 'shadow-[0_10px_28px_-14px_rgba(0,100,255,0.65)]' : ''}`}
    >
      {waiting && <span aria-hidden className="waiting-border pointer-events-none absolute -inset-px" />}
      {type !== 'trigger' && <Handle type="target" position={Position.Top} />}
      <div className="flex items-stretch">
        <span className={`grid w-12 shrink-0 place-items-center ${def.chip}`}>
          <Icon size={17} strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-deep">{def.label}</span>
            {run && !unvisited && (run === 'completed'
              ? <span title="completed" className="text-ink"><StateGlyph form="solid" /></span>
              : <StatusBadge status={run} />)}
            {data.hasError && <AlertTriangle size={13} className="text-stop" aria-label="Has a problem" />}
          </div>
          <div className={`truncate text-[14px] font-medium leading-snug text-ink ${run === 'cancelled' ? 'line-through' : ''}`}>
            {data.label}
          </div>
        </div>
      </div>
      {summary && (
        <div className="truncate border-t border-rule px-3 py-1.5 text-[12px] text-ink-2" title={summary}>{summary}</div>
      )}
      {def.branches.length === 1 && <Handle type="source" position={Position.Bottom} />}
      {def.branches.length === 2 && (
        <>
          <div className="flex justify-between border-t border-rule px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em]">
            <span className="text-blue-deep">{def.branches[0].label}</span>
            <span className="text-blue-deep">{def.branches[1].label}</span>
          </div>
          {def.branches.map((b, i) => (
            <Handle key={b.id} id={b.id} type="source" position={Position.Bottom}
              className={`handle-${b.id}`} style={{ left: i === 0 ? '20%' : '80%' }} />
          ))}
        </>
      )}
    </div>
  )
}

export const nodeTypes = Object.fromEntries(Object.keys(NODE_TYPES).map((t) => [t, WorkflowNode]))
