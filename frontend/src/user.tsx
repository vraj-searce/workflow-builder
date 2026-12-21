import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, USER_KEY } from './api'
import type { User } from './types'

interface UserCtx {
  user: User | null
  users: User[]
  setUserId: (id: number) => void
  isAdmin: boolean
  /** Where a run lives for this person: admins get the drawing, everyone else the ticket. */
  runPath: (id: number) => string
}

const Ctx = createContext<UserCtx>({ user: null, users: [], setUserId: () => {}, isAdmin: false, runPath: (id) => `/tickets/${id}` })

export function UserProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>([])
  const [userId, setUserIdState] = useState<number | null>(() => Number(localStorage.getItem(USER_KEY)) || null)
  const [error, setError] = useState<string>()

  useEffect(() => {
    api.users().then(setUsers).catch((e) => setError(String(e.message ?? e)))
  }, [])

  // Default to the first admin so a fresh browser lands somewhere useful.
  useEffect(() => {
    if (!users.length) return
    if (!users.some((u) => u.id === userId)) setUserId((users.find((u) => u.role === 'admin') ?? users[0]).id)
  }, [users, userId])

  const setUserId = (id: number) => {
    localStorage.setItem(USER_KEY, String(id))
    setUserIdState(id)
  }

  const user = users.find((u) => u.id === userId) ?? null
  if (error) return <div className="p-10 text-[14px] text-stop">Could not reach the searce flow API: {error}</div>
  if (!user) return <div className="grid h-full place-items-center bg-black"><span className="sr-only">Loading</span></div>
  return <Ctx.Provider value={{ user, users, setUserId, isAdmin: user.role === 'admin', runPath: (id) => (user.role === 'admin' ? `/runs/${id}` : `/tickets/${id}`) }}>{children}</Ctx.Provider>
}

export const useUser = () => useContext(Ctx) as UserCtx & { user: User }
