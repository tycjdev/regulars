import type { RouteObject } from 'react-router'
import Landing from './pages/Landing'
import NotFound from './pages/NotFound'
import AppError from './pages/AppError'

/** Load a page's code only when someone opens it, so the landing page stays small and fast. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

export const routes: RouteObject[] = [{
  // Any page that fails to load shows a friendly screen instead of the developer error.
  errorElement: <AppError />,
  children: [
  { path: '/', element: <Landing /> },
  { path: '/f/:key', lazy: page(() => import('./pages/LeadFormPage')) },
  { path: '/changelog', lazy: page(() => import('./pages/Changelog')) },
  {
    lazy: page(() => import('./pages/AuthRoot')),
    children: [
      { path: '/login', lazy: page(() => import('./pages/auth/Login')) },
      { path: '/signup', lazy: page(() => import('./pages/auth/Signup')) },
      { path: '/forgot', lazy: page(() => import('./pages/auth/ForgotPassword')) },
      { path: '/reset', lazy: page(() => import('./pages/auth/ResetPassword')) },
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
              { path: 'tasks', lazy: page(() => import('./pages/app/Tasks')) },
              { path: 'ask', lazy: page(() => import('./pages/app/Ask')) },
              { path: 'deals', lazy: page(() => import('./pages/app/Deals')) },
              { path: 'deals/new', lazy: page(() => import('./pages/app/DealEdit')) },
              { path: 'deals/:dealId', lazy: page(() => import('./pages/app/DealEdit')) },
              { path: 'settings', lazy: page(() => import('./pages/app/Settings')) },
              { path: 'billing', lazy: page(() => import('./pages/app/Billing')) },
              { path: 'contacts', lazy: page(() => import('./pages/app/Contacts')) },
              { path: 'contacts/import', lazy: page(() => import('./pages/app/ImportContacts')) },
              { path: 'contacts/new', lazy: page(() => import('./pages/app/ContactEdit')) },
              { path: 'contacts/:contactId', lazy: page(() => import('./pages/app/ContactEdit')) },
              { path: 'companies', lazy: page(() => import('./pages/app/Companies')) },
              { path: 'companies/new', lazy: page(() => import('./pages/app/CompanyEdit')) },
              { path: 'companies/:orgId', lazy: page(() => import('./pages/app/CompanyEdit')) },
              { path: 'fields', lazy: page(() => import('./pages/app/Fields')) },
              { path: 'activity', lazy: page(() => import('./pages/app/Activity')) },
              { path: 'team', lazy: page(() => import('./pages/app/Team')) },
              { path: 'help', lazy: page(() => import('./pages/app/Help')) },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]}]
