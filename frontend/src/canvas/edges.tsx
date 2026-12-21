import { BaseEdge, getSmoothStepPath, MarkerType, type Edge, type EdgeProps } from '@xyflow/react'
import type { DefEdge, DefNode } from '../types'

const INK = '#232324'
const BLUE = '#0064ff'
const HAIR = '#c9c9ce'
const NODE_W = 240
const ROW = 120 // vertical room one row of steps takes
const NODE_H = 72

export interface DraftedEdgeData extends Record<string, unknown> {
  run?: 'taken' | 'untaken'
  /** Set when another step sits on the straight path: the line runs in a gutter, in this lane. */
  lane?: number
}

/**
 * A drafted line. Short hops are orthogonal steps; a line that skips rows leaves its port, runs
 * down a gutter clear of the step column and comes back in above its target, so no line ever
 * passes underneath a step. Branches are named on the step's own footer, above their ports.
 */
export function DraftedEdge({ id, sourceX, sourceY, targetX, targetY, data, markerEnd, style }: EdgeProps<Edge<DraftedEdgeData>>) {
  const run = data?.run
  const color = run === 'taken' ? BLUE : run === 'untaken' ? HAIR : INK
  const skips = data?.lane !== undefined && targetY > sourceY
  let path: string
  if (skips) {
    const right = targetX >= sourceX - NODE_W * 0.3
    const gx = (right ? Math.max(sourceX, targetX) + NODE_W * 0.5 + 28 : Math.min(sourceX, targetX) - NODE_W * 0.5 - 28)
      + (right ? 1 : -1) * 14 * (data?.lane ?? 0)
    const y1 = sourceY + 18
    const y2 = targetY - 18
    path = `M${sourceX},${sourceY} V${y1} H${gx} V${y2} H${targetX} V${targetY}`
  } else {
    // Steps set close together get a short stub, or the line would loop back above its target.
    const gap = targetY - sourceY
    ;[path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, borderRadius: 0, offset: gap > 0 ? Math.max(6, Math.min(18, gap / 2)) : 18 })
  }
  return (
    <BaseEdge id={id} path={path} markerEnd={markerEnd}
      style={{ ...style, stroke: color, strokeWidth: run === 'taken' ? 2.25 : run === 'untaken' ? 1 : 1.25 }} />
  )
}

export const edgeTypes = { drafted: DraftedEdge }

/** Turn a stored edge into a drafted edge. In a run, state is carried by line form: taken solid blue, untaken hairline. */
export function decorateEdge(e: DefEdge | Edge, opts: { run?: 'taken' | 'untaken'; lane?: number } = {}): Edge<DraftedEdgeData> {
  const color = opts.run === 'taken' ? BLUE : opts.run === 'untaken' ? HAIR : INK
  return {
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    type: 'drafted',
    className: opts.run === 'taken' ? 'edge-taken' : undefined,
    zIndex: opts.run === 'taken' ? 1 : 0,
    data: { run: opts.run, lane: opts.lane },
    markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
  }
}

/**
 * Lines that would pass under another step go round it in a gutter; each gets its own lane per
 * column so parallel gutter lines never stack. A line with a clear straight path gets no lane.
 */
export function laneEdges<T extends DefEdge | Edge>(edges: T[], nodes: Pick<DefNode, 'id' | 'position'>[]): Map<string, number> {
  const pos = new Map(nodes.map((n) => [n.id, n.position]))
  const lanes = new Map<string, number>()
  const used = new Map<number, number>() // gutter column (rounded x) -> next lane
  for (const e of edges) {
    const s = pos.get(e.source), t = pos.get(e.target)
    if (!s || !t || t.y - s.y <= ROW + NODE_H || Math.abs(t.x - s.x) >= NODE_W * 0.9) continue
    const left = Math.min(s.x, t.x), right = Math.max(s.x, t.x) + NODE_W
    const blocked = nodes.some((n) => n.id !== e.source && n.id !== e.target
      && n.position.y > s.y + NODE_H / 2 && n.position.y < t.y - NODE_H / 2
      && n.position.x < right && n.position.x + NODE_W > left)
    if (!blocked) continue
    const col = Math.round(Math.max(s.x, t.x) / 48)
    const lane = used.get(col) ?? 0
    used.set(col, lane + 1)
    lanes.set(e.id, lane)
  }
  return lanes
}

export function stripEdge(e: Edge): DefEdge {
  return { id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null }
}
