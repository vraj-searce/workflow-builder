import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ConnectorCatalog, Definition, FormField, MockRecord, RunDetail, RunSummary, Task, User,
  ValidationIssue, Version, Workflow, WorkflowSummary,
} from './types'

export class ApiError extends Error {
  status: number
  issues: ValidationIssue[]
  constructor(status: number, detail: unknown) {
    const d = detail as { message?: string; errors?: ValidationIssue[] } | { msg: string; loc: string[] }[] | string | undefined
    const message = typeof d === 'string' ? d
      : Array.isArray(d) ? d.map((e) => `${e.loc.slice(1).join('.')}: ${e.msg}`).join('; ')
      : d?.message
    super(message || `Request failed (${status})`)
    this.status = status
    this.issues = d && typeof d === 'object' && !Array.isArray(d) && d.errors ? d.errors : []
  }
}

export const USER_KEY = 'wb.userId'
/** Fired after a task is completed so the inbox badge refreshes immediately. */
export const TASKS_CHANGED = 'wb:tasks-changed'

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const userId = localStorage.getItem(USER_KEY)
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(userId ? { 'X-User-Id': userId } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.detail)
  return data as T
}

interface SaveBody { name: string; description: string | null; definition: Definition; note?: string | null }

export const api = {
  users: () => request<User[]>('GET', '/users'),
  connectors: () => request<ConnectorCatalog[]>('GET', '/connectors'),
  workflows: () => request<WorkflowSummary[]>('GET', '/workflows'),
  workflow: (id: number) => request<Workflow>('GET', `/workflows/${id}`),
  createWorkflow: (body: SaveBody) => request<Workflow>('POST', '/workflows', body),
  saveWorkflow: (id: number, body: SaveBody) => request<Workflow>('PUT', `/workflows/${id}`, body),
  deleteWorkflow: (id: number) => request<void>('DELETE', `/workflows/${id}`),
  versions: (id: number) => request<Version[]>('GET', `/workflows/${id}/versions`),
  version: (id: number, v: number) => request<Version & { definition: Definition }>('GET', `/workflows/${id}/versions/${v}`),
  validate: (definition: Definition, workflowId?: number) =>
    request<{ valid: boolean; errors: ValidationIssue[] }>('POST', '/workflows/validate', { definition, workflow_id: workflowId }),
  startForm: (id: number) => request<{ fields: FormField[] }>('GET', `/workflows/${id}/start-form`),
  startRun: (workflowId: number, input: Record<string, unknown>) =>
    request<RunDetail>('POST', '/runs', { workflow_id: workflowId, input }),
  runs: (params: { workflow_id?: number; status?: string; mine?: boolean; limit?: number } = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))
    return request<RunSummary[]>('GET', `/runs?${q}`)
  },
  run: (id: number) => request<RunDetail>('GET', `/runs/${id}`),
  cancelRun: (id: number) => request<RunDetail>('POST', `/runs/${id}/cancel`),
  tasks: (mine = true, status: 'pending' | 'completed' | 'all' = 'pending') => request<Task[]>('GET', `/tasks?mine=${mine}&status=${status}`),
  completeTask: (id: number, body: { decision?: string; values?: Record<string, unknown>; comment?: string }) =>
    request<RunDetail>('POST', `/tasks/${id}/complete`, body).then((r) => {
      window.dispatchEvent(new Event(TASKS_CHANGED))
      return r
    }),
  mockData: () => request<MockRecord[]>('GET', '/mock-data'),
}

/** Minimal data hook: load on mount / when deps change, optional polling, manual reload. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[], pollMs?: number | false) {
  const [data, setData] = useState<T | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const fnRef = useRef(fn)
  fnRef.current = fn
  // Responses from an older request (e.g. before deps changed) are dropped.
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const id = ++latest.current
    try {
      const result = await fnRef.current()
      if (id !== latest.current) return
      setData(result)
      setError(undefined)
    } catch (e) {
      if (id !== latest.current) return
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (id === latest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    setData(undefined)
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    if (!pollMs) return
    const t = setInterval(reload, pollMs)
    return () => clearInterval(t)
  }, [pollMs, reload])

  return { data, error, loading, reload, setData }
}
