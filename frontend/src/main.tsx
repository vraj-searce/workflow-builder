import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import type { ReactNode } from 'react'
import App from './App'
import './index.css'
import Editor from './pages/Editor'
import Inbox from './pages/Inbox'
import MockData from './pages/MockData'
import NewRequest from './pages/NewRequest'
import RunDetail from './pages/RunDetail'
import Runs from './pages/Runs'
import TicketDetail from './pages/TicketDetail'
import Tickets from './pages/Tickets'
import Workflows from './pages/Workflows'
import { UserProvider, useUser } from './user'

/** Building and system views are for admins; everyone else works from tickets. */
function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useUser()
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />
}
function Home() {
  return useUser().isAdmin ? <Workflows /> : <Tickets />
}

const router = createBrowserRouter([
  {
    element: <App />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/new', element: <NewRequest /> },
      { path: '/tickets/:id', element: <TicketDetail /> },
      { path: '/inbox', element: <Inbox /> },
      { path: '/workflows/new', element: <AdminOnly><Editor /></AdminOnly> },
      { path: '/workflows/:id', element: <AdminOnly><Editor /></AdminOnly> },
      { path: '/runs', element: <AdminOnly><Runs /></AdminOnly> },
      { path: '/runs/:id', element: <AdminOnly><RunDetail /></AdminOnly> },
      { path: '/mock', element: <AdminOnly><MockData /></AdminOnly> },
      // A mistyped address lands on the home page rather than the router's developer error screen.
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UserProvider>
      <RouterProvider router={router} />
    </UserProvider>
  </StrictMode>,
)
