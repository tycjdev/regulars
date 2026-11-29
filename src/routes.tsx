import type { RouteObject } from 'react-router'
import Landing from './pages/Landing'
import NotFound from './pages/NotFound'

/** Load a page's code only when someone opens it, so the landing page stays small and fast. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

export const routes: RouteObject[] = [
  { path: '/', element: <Landing /> },
  {
    lazy: page(() => import('./pages/AuthRoot')),
    children: [
      { path: '/login', lazy: page(() => import('./pages/auth/Login')) },
      { path: '/signup', lazy: page(() => import('./pages/auth/Signup')) },
      { path: '/invite/:token', lazy: page(() => import('./pages/AcceptInvite')) },
      {
        lazy: page(() => import('./pages/auth/RequireAuth')),
        children: [
          { path: '/app', lazy: page(() => import('./pages/app/AppHome')) },
          { path: '/app/new', lazy: page(() => import('./pages/app/NewWorkspace')) },
          {
            path: '/app/w/:wsId',
            lazy: page(() => import('./pages/app/WorkspaceLayout')),
            children: [
              { index: true, lazy: page(() => import('./pages/app/WorkspaceHome')) },
              { path: 'team', lazy: page(() => import('./pages/app/Team')) },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]
