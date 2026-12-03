import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CircleAlert, ClipboardList, LogOut, Wrench, CarFront } from 'lucide-react'
import { Link, Navigate, useLocation, useMatch, useNavigate } from 'react-router'
import { createApi, errorMessage, type Account } from '../shared/api'
import { Reception } from '../features/workshop/Reception'
import { Workbench } from '../features/workshop/Workbench'

type Session = { token: string; account: Account }

const publicApi = createApi()

export function App() {
  const [session, setSession] = useState<Session>()
  const [expired, setExpired] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const orderId = useMatch('/ordenes/:orderId')?.params.orderId

  const expire = useCallback(() => {
    setSession(undefined)
    setExpired(true)
  }, [])
  const api = useMemo(() => createApi(session?.token, expire), [session?.token, expire])

  async function signIn(email: string, password: string) {
    const result = await publicApi<{ token: string }>('/access/login', { method: 'POST', body: { email, password } })
    const account = await createApi(result.token)<Account>('/access/me')
    const next = location.state?.returnTo
    const destination = typeof next === 'string' && /^\/(taller|recepcion|ordenes\/[^/?#]+)(\?|$)/.test(next) ? next : '/taller'
    setExpired(false)
    setLogoutError('')
    setSession({ token: result.token, account })
    navigate(destination, { replace: true })
  }

  async function signOut() {
    setLoggingOut(true)
    setLogoutError('')
    try {
      await api('/access/logout', { method: 'POST' })
      setSession(undefined)
      navigate('/entrar', { replace: true })
    } catch (error) {
      setLogoutError(errorMessage(error))
    } finally {
      setLoggingOut(false)
    }
  }

  if (location.pathname === '/entrar') {
    return <SignIn onSignIn={signIn} expired={expired} />
  }

  if (location.pathname !== '/taller' && location.pathname !== '/recepcion' && !orderId) {
    return <Navigate to="/taller" replace />
  }

  if (!session) {
    return <Navigate to="/entrar" replace state={{ returnTo: location.pathname + location.search }} />
  }

  const role = session.account.role === 'Administrator' ? 'Administrador' : 'Estándar'

  return (
    <>
      <a className="skip-link" href="#main">Ir al contenido</a>
      <header className="app-header">
        <div className="app-header-inner">
          <Link className="brand" to="/taller" aria-label="TallerOS, mesa de trabajo"><Brand /></Link>
          <nav className="app-nav" aria-label="Navegación principal">
            <Link to="/taller" aria-label="Mesa de trabajo" aria-current={location.pathname === '/recepcion' ? undefined : 'page'}><ClipboardList size={19} aria-hidden /> <span>Mesa de trabajo</span></Link>
            <Link to="/recepcion" aria-label="Recepción" aria-current={location.pathname === '/recepcion' ? 'page' : undefined}><CarFront size={19} aria-hidden /> <span>Recepción</span></Link>
          </nav>
          <div className="account">
            <div className="account-name"><strong>{session.account.name}</strong><span>{role}</span></div>
            <button className="icon-button sign-out" type="button" onClick={signOut} disabled={loggingOut} aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut size={19} aria-hidden />
            </button>
          </div>
        </div>
      </header>
      {logoutError && <p className="notice notice-error logout-notice" role="alert">{logoutError}</p>}
      {location.pathname === '/recepcion' ? <Reception api={api} /> : <Workbench api={api} account={session.account} orderId={orderId} />}
    </>
  )
}

function Brand() {
  return <><span className="brand-mark"><Wrench size={20} strokeWidth={2.3} aria-hidden /></span><span>Taller<span className="brand-suffix">OS</span></span></>
}

function SignIn({ onSignIn, expired }: { onSignIn: (email: string, password: string) => Promise<void>; expired: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await onSignIn(String(data.get('email')), String(data.get('password')))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="sign-in">
      <div className="sign-in-layout">
        <section className="sign-in-sidebar">
          <div className="brand"><Brand /></div>
          <div className="sign-in-sidecopy">
            <ClipboardList size={42} strokeWidth={1.4} aria-hidden />
            <h2>Mesa de trabajo</h2>
            <p>Consulta el estado de los vehículos y sigue el trabajo de cada orden.</p>
          </div>
        </section>
        <section className="sign-in-content" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title">Inicia sesión</h1>
          <p>Usa tu cuenta de TallerOS para entrar al taller.</p>
          {expired && <Feedback>Tu sesión terminó. Inicia sesión para continuar.</Feedback>}
          {error && <Feedback error>{error}</Feedback>}
          <form className="form-stack" onSubmit={submit} aria-busy={busy}>
            <label className="field-label">Correo electrónico
              <input type="email" name="email" autoComplete="username" required />
            </label>
            <label className="field-label">Contraseña
              <input type={visible ? 'text' : 'password'} name="password" autoComplete="current-password" required />
            </label>
            <label className="checkbox-field"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} /> Mostrar contraseña</label>
            <button className="button primary" type="submit" disabled={busy}>{busy ? 'Entrando…' : 'Entrar al taller'} <ArrowRight size={18} aria-hidden /></button>
          </form>
        </section>
      </div>
    </main>
  )
}

function Feedback({ children, error }: { children: ReactNode; error?: boolean }) {
  return <p className={`notice ${error ? 'notice-error' : ''}`} role={error ? 'alert' : 'status'}><CircleAlert size={18} aria-hidden />{children}</p>
}
