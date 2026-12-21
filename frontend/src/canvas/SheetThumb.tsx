import type { Definition } from '../types'

const NODE_W = 240
const NODE_H = 72
const BLACK = new Set(['trigger', 'end'])
const HUMAN = new Set(['approval', 'form_input'])

/** A workflow's drawing at index-card size: its real steps and lines, on the sheet grid. */
export function SheetThumb({ definition, width = 176, height = 112 }: { definition: Definition; width?: number; height?: number }) {
  const ns = definition.nodes
  if (!ns.length) return <div style={{ width, height }} className="bg-sheet" />
  const xs = ns.map((n) => n.position.x)
  const ys = ns.map((n) => n.position.y)
  const minX = Math.min(...xs), minY = Math.min(...ys)
  const w = Math.max(...xs) - minX + NODE_W
  const h = Math.max(...ys) - minY + NODE_H
  const pad = 10
  const k = Math.min((width - pad * 2) / w, (height - pad * 2) / h)
  const ox = (width - w * k) / 2 - minX * k
  const oy = (height - h * k) / 2 - minY * k
  const pos = new Map(ns.map((n) => [n.id, n]))
  const id = `g${Math.abs(hash(definition.nodes.map((n) => n.id).join()))}`

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: "100%", height: "auto" }} role="img" aria-label={`Drawing with ${ns.length} steps`} className="block bg-sheet">
      <defs>
        <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M8 0H0V8" fill="none" stroke="#e4efff" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill={`url(#${id})`} />
      <g fill="none" stroke="#232324" strokeWidth="0.75">
        {definition.edges.map((e) => {
          const s = pos.get(e.source), t = pos.get(e.target)
          if (!s || !t) return null
          const offset = e.sourceHandle === 'approved' || e.sourceHandle === 'true' ? -0.3 : e.sourceHandle === 'rejected' || e.sourceHandle === 'false' ? 0.3 : 0
          const x1 = ox + (s.position.x + NODE_W / 2 + offset * NODE_W) * k
          const y1 = oy + (s.position.y + NODE_H) * k
          const x2 = ox + (t.position.x + NODE_W / 2) * k
          const y2 = oy + t.position.y * k
          const my = y2 > y1 ? (y1 + y2) / 2 : y1 + 4
          return <path key={e.id} d={`M${x1} ${y1}V${my}H${x2}V${y2}`} opacity={offset > 0 ? 0.55 : 1} />
        })}
      </g>
      {ns.map((n) => (
        <rect key={n.id} x={ox + n.position.x * k} y={oy + n.position.y * k} width={NODE_W * k} height={NODE_H * k}
          fill={BLACK.has(n.type) ? '#000' : HUMAN.has(n.type) ? '#0064ff' : '#fff'}
          stroke={BLACK.has(n.type) ? '#000' : HUMAN.has(n.type) ? '#0064ff' : '#232324'} strokeWidth="0.75" />
      ))}
    </svg>
  )
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}
