import { useCallback, useMemo, useState } from 'react'
import { Bell, CarFront, ChartNoAxesColumn, ClipboardList, Files, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { Link, Navigate, useLocation, useMatch, useNavigate } from 'react-router'
import { AccountPage, roleLabels } from '../features/access/AccountPage'
import { Brand, isPublicPage, PublicAccess, SignIn } from '../features/access/AccessPages'
import { AdminRequests, AdminUsers } from '../features/administration/Administration'
import { MailPage } from '../features/administration/MailPage'
import { AuditPage } from '../features/audit/AuditPage'
import { DocumentsPage } from '../features/documents/DocumentsPage'
import { NotificationsPage } from '../features/notifications/NotificationsPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { MyRequests } from '../features/permissions/Permissions'
import { Reception } from '../features/workshop/Reception'
import { Workbench } from '../features/workshop/Workbench'
import { createApi, errorMessage, type Account } from '../shared/api'

type Session = { token: string; account: Account }

const publicApi = createApi()
const privatePaths = new Set(['/taller', '/recepcion', '/documentos', '/avisos', '/reportes', '/cuenta', '/cuenta/solicitudes', '/administracion', '/administracion/usuarios', '/administracion/solicitudes', '/administracion/auditoria', '/administracion/correo'])

function canReturnTo(path: unknown): path is string {
  if (typeof path !== 'string') return false
  const pathname = path.split('?')[0]
  return privatePaths.has(pathname) || /^\/ordenes\/[^/\\?#]+$/.test(pathname)
}

export function App() {
  const [session, setSession] = useState<Session>()
  const [signInNotice, setSignInNotice] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname
  const orderId = useMatch('/ordenes/:orderId')?.params.orderId
  const token = session?.token

  const expire = useCallback(() => {
    setSession((current) => current?.token === token ? undefined : current)
    setSignInNotice('Tu sesión terminó. Inicia sesión para continuar.')
  }, [token])
  const api = useMemo(() => createApi(token, expire), [token, expire])

  async function signIn(email: string, password: string) {
    const result = await publicApi<{ token: string }>('/access/login', { method: 'POST', body: { email, password } })
    const account = await createApi(result.token)<Account>('/access/me')
    setSignInNotice('')
    setLogoutError('')
    setSession({ token: result.token, account })
  }

  function endSession(message = '') {
    setSignInNotice(message)
    setSession(undefined)
    navigate('/entrar', { replace: true })
  }

  async function refreshAccount() {
    const account = await api<Account>('/access/me')
    setSession((current) => current && current.token === token ? { ...current, account } : current)
  }

  async function signOut() {
    setLoggingOut(true)
    setLogoutError('')
    try {
      await api('/access/logout', { method: 'POST' })
      endSession()
    } catch (error) {
      setLogoutError(errorMessage(error))
    } finally {
      setLoggingOut(false)
    }
  }

  if (path === '/entrar') {
    const next = location.state?.returnTo
    return session ? <Navigate to={canReturnTo(next) ? next : '/taller'} replace /> : <SignIn onSignIn={signIn} notice={signInNotice} />
  }

  if (isPublicPage(path)) return <PublicAccess key={path} api={publicApi} path={path} />

  if (!privatePaths.has(path) && !orderId) return <Navigate to="/taller" replace />

  if (!session) return <Navigate to="/entrar" replace state={{ returnTo: path + location.search }} />

  const account = session.account
  const isAdmin = account.role === 'Administrator'
  const inAdministration = path.startsWith('/administracion')
  const inAccount = path.startsWith('/cuenta')
  const inWorkshop = path === '/taller' || Boolean(orderId)

  function page() {
    if (path === '/recepcion') return <Reception api={api} />
    if (path === '/documentos') return <DocumentsPage api={api} account={account} />
    if (path === '/avisos') return <NotificationsPage api={api} />
    if (path === '/reportes') return <ReportsPage api={api} account={account} />
    if (path === '/cuenta') return <AccountPage account={account} api={api} onPasswordChanged={endSession} />
    if (path === '/cuenta/solicitudes') return isAdmin ? <Navigate to="/cuenta" replace /> : <MyRequests api={api} />
    if (inAdministration && !isAdmin) return <Forbidden />
    if (path === '/administracion') return <Navigate to="/administracion/usuarios" replace />
    if (path === '/administracion/usuarios') return <AdminUsers api={api} actor={account} onRoleChanged={refreshAccount} onPasswordReset={endSession} />
    if (path === '/administracion/auditoria') return <AuditPage api={api} />
    if (path === '/administracion/correo') return <MailPage api={api} />
    if (path === '/administracion/solicitudes') return <AdminRequests api={api} actor={account} />
    return <Workbench api={api} account={account} orderId={orderId} />
  }

  return (
    <>
      <a className="skip-link" href="#main">Ir al contenido</a>
      <header className="app-header">
        <div className="app-header-inner">
          <Link className="brand" to="/taller" aria-label="TallerOS, mesa de trabajo"><Brand /></Link>
          <nav className="app-nav" aria-label="Navegación principal">
            <Link to="/taller" aria-label="Mesa de trabajo" aria-current={inWorkshop ? 'page' : undefined}><ClipboardList size={19} aria-hidden /> <span>Mesa de trabajo</span></Link>
            <Link to="/recepcion" aria-label="Recepción" aria-current={path === '/recepcion' ? 'page' : undefined}><CarFront size={19} aria-hidden /> <span>Recepción</span></Link>
            <Link to="/documentos" aria-label="Documentos" aria-current={path === '/documentos' ? 'page' : undefined}><Files size={19} aria-hidden /> <span>Documentos</span></Link>
            <Link to="/reportes" aria-label="Reportes" aria-current={path === '/reportes' ? 'page' : undefined}><ChartNoAxesColumn size={19} aria-hidden /> <span>Reportes</span></Link>
            <Link to="/avisos" aria-label="Notificaciones" aria-current={path === '/avisos' ? 'page' : undefined}><Bell size={19} aria-hidden /> <span>Notificaciones</span></Link>
            {isAdmin && <Link to="/administracion/usuarios" aria-label="Administración" aria-current={inAdministration ? 'page' : undefined}><ShieldCheck size={19} aria-hidden /> <span>Administración</span></Link>}
          </nav>
          <div className="account">
            <div className="account-name"><strong>{account.name}</strong><span>{roleLabels[account.role]}</span></div>
            <Link to="/cuenta" className="account-link" aria-label="Mi cuenta" aria-current={inAccount ? 'page' : undefined}>
              <UserRound size={19} aria-hidden />
            </Link>
            <button className="icon-button sign-out" type="button" onClick={signOut} disabled={loggingOut} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={19} aria-hidden /></button>
          </div>
        </div>
      </header>
      {logoutError && <p className="notice notice-error logout-notice" role="alert">{logoutError}</p>}
      {page()}
    </>
  )
}

function Forbidden() {
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <section className="empty-panel">
        <div className="empty-icon"><ShieldCheck size={24} aria-hidden /></div>
        <h1>Acceso reservado a Administradores</h1>
        <p>Tu cuenta puede continuar con las operaciones del taller.</p>
        <Link className="button primary" to="/taller">Volver a la mesa</Link>
      </section>
    </main>
  )
}
