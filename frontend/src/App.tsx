import { Check, ChevronsUpDown, Database, FilePlus2, Inbox as InboxIcon, PenTool, Rows3, Ticket, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { api, TASKS_CHANGED, useApi } from './api'
import { Avatar, RingMark } from './components/ui'
import { useUser } from './user'

export default function App() {
  const { user, isAdmin } = useUser()
  const { pathname } = useLocation()
  const at = (...prefixes: string[]) => prefixes.some((p) => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`)))
  const tasks = useApi(() => api.tasks(true), [user.id], 5000)
  const count = tasks.data?.length ?? 0
  const reloadTasks = tasks.reload
  useEffect(() => {
    window.addEventListener(TASKS_CHANGED, reloadTasks)
    return () => window.removeEventListener(TASKS_CHANGED, reloadTasks)
  }, [reloadTasks])

  return (
    <div className="flex h-full">
      <nav aria-label="Main" className="flex w-[84px] shrink-0 flex-col items-center bg-black pb-3 pt-4 text-white">
        <Link to="/" className="mb-6 flex flex-col items-center gap-1.5 focus-visible:outline-sky" aria-label="searce flow home">
          <RingMark size={30} />
          <span className="font-display text-[13px] font-medium lowercase leading-none tracking-[0.01em]">flow</span>
        </Link>
        <div className="flex w-full flex-col gap-1 px-2">
          {isAdmin ? (
            <>
              <RailLink to="/" icon={PenTool} label="Flows" active={at('/', '/workflows')} />
              <RailLink to="/runs" icon={Rows3} label="Runs" active={at('/runs')} />
              <RailLink to="/inbox" icon={InboxIcon} label="Tasks" count={count} active={at('/inbox')} />
              <RailLink to="/mock" icon={Database} label="Systems" active={at('/mock')} />
            </>
          ) : (
            <>
              <RailLink to="/" icon={Ticket} label="Tickets" active={at('/', '/tickets')} />
              <RailLink to="/new" icon={FilePlus2} label="New" active={at('/new')} />
              <RailLink to="/inbox" icon={InboxIcon} label="Tasks" count={count} active={at('/inbox')} />
            </>
          )}
        </div>
        <div className="mt-auto"><UserSwitcher /></div>
      </nav>
      <main className="min-w-0 flex-1 overflow-auto">
        {/* Remount pages on user switch so everything refetches with the new identity. */}
        <Outlet key={user.id} />
      </main>
    </div>
  )
}

function RailLink({ to, icon: Icon, label, count = 0, active }: { to: string; icon: LucideIcon; label: string; count?: number; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={`relative flex flex-col items-center gap-1 rounded-sq py-2.5 text-[10px] font-medium uppercase tracking-[0.1em] transition-colors duration-150 focus-visible:outline-sky ${
        active ? 'bg-blue text-white' : 'text-mute hover:bg-white/[0.08] hover:text-white'}`}>
      <Icon size={18} strokeWidth={1.75} />
      {label}
      {count > 0 && (
        <span aria-label={`${count} waiting`}
          className="tabular absolute right-2 top-1.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-white px-1 text-[10px] font-semibold tracking-normal text-black">
          {count}
        </span>
      )}
    </Link>
  )
}

/** Fake login: switch who you are acting as. */
function UserSwitcher() {
  const { user, users, setUserId } = useUser()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) {
        setOpen(false)
        if (e instanceof KeyboardEvent) ref.current?.querySelector('button')?.focus()
      }
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close) }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        aria-label={`Signed in as ${user.name}. Switch user`}
        className="group flex flex-col items-center gap-1 rounded-sq px-2 py-1.5 hover:bg-white/[0.08] focus-visible:outline-sky">
        <Avatar name={user.name} size={34} />
        <span className="flex max-w-[72px] items-center text-[11px] font-medium text-mute group-hover:text-white">
          <span className="truncate">{user.name.split(' ')[0]}</span><ChevronsUpDown size={10} className="ml-0.5 shrink-0" />
        </span>
      </button>
      {open && (
        <div role="group" aria-label="Act as" className="fixed bottom-3 left-[92px] z-50 w-[300px] border border-ink bg-white text-ink shadow-[0_12px_32px_-12px_rgba(0,0,0,0.35)]">
          <div className="border-b border-rule px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em]">Act as</div>
            <p className="mt-0.5 text-[12px] text-ink-3">Demo sign-in. Admins build workflows, requesters raise tickets, approvers decide.</p>
          </div>
          <ul className="py-1">
            {users.map((u) => (
              <li key={u.id}>
                <button type="button" aria-pressed={u.id === user.id}
                  onClick={() => { setUserId(u.id); setOpen(false) }}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-150 hover:bg-sheet ${u.id === user.id ? 'bg-sheet' : ''}`}>
                  <Avatar name={u.name} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{u.name}</span>
                    <span className="block truncate text-[12px] text-ink-3">{u.title ?? u.role} · {u.role}</span>
                  </span>
                  {u.id === user.id && <Check size={16} className="text-blue" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
