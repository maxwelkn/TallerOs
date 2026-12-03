import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CircleAlert, ClipboardList, Wrench } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { errorMessage, type Api } from '../../shared/api'
import { gmailMode, runtimeLabel } from '../../shared/runtime'

export function Brand() {
  return <><span className="brand-mark"><Wrench size={20} strokeWidth={2.3} aria-hidden /></span><span>Taller<span className="brand-suffix">OS</span></span></>
}

function AccessLayout({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="sign-in">
      <div className="sign-in-layout">
        <section className="sign-in-sidebar">
          <Link to="/entrar" className="brand" aria-label="TallerOS"><Brand /></Link>
          <div className="sign-in-sidecopy">
            <ClipboardList size={42} strokeWidth={1.4} aria-hidden />
            <h2>Mesa de trabajo</h2>
            <p>Consulta el estado de los vehículos y sigue el trabajo de cada orden.</p>
          </div>
        </section>
        <section className="sign-in-content" aria-labelledby="access-title">
          <h1 id="access-title">{title}</h1>
          <p>{description}</p>
          <p className="runtime-notice"><span className="runtime-label">{runtimeLabel}</span>{!gmailMode && 'Las cuentas de este entorno son independientes de Gmail.'}</p>
          {children}
        </section>
      </div>
    </main>
  )
}

export function AccessFeedback({ children, error }: { children: ReactNode; error?: boolean }) {
  return <p className={`notice ${error ? 'notice-error' : ''}`} role={error ? 'alert' : 'status'}><CircleAlert size={18} aria-hidden />{children}</p>
}

export function SignIn({ onSignIn, notice }: { onSignIn: (email: string, password: string) => Promise<void>; notice?: string }) {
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
    <AccessLayout title="Inicia sesión" description="Usa tu cuenta de TallerOS para entrar al taller.">
      {notice && <AccessFeedback>{notice}</AccessFeedback>}
      {error && <AccessFeedback error>{error}</AccessFeedback>}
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
      <nav className="access-links" aria-label="Ayuda para entrar">
        <Link to="/registro">Crear cuenta</Link>
        <Link to="/recuperar">Olvidé mi contraseña</Link>
        <Link to="/activar">Activar cuenta</Link>
      </nav>
    </AccessLayout>
  )
}

const publicForms = {
  '/registro': {
    title: 'Crea tu cuenta', description: 'Recibirás un correo para activar el acceso al taller.',
    action: 'Crear cuenta', endpoint: '/access/register',
  },
  '/activar': {
    title: 'Activa tu cuenta', description: 'Pega el enlace del correo de activación para verificar tu cuenta.',
    action: 'Activar cuenta', endpoint: '/access/activate',
  },
  '/reenviar-activacion': {
    title: 'Solicita otro enlace', description: 'Indica el correo que usaste al registrarte.',
    action: 'Reenviar activación', endpoint: '/access/resend-activation',
  },
  '/recuperar': {
    title: 'Recupera tu acceso', description: 'Si tu cuenta puede recuperarse, recibirás un código por correo.',
    action: 'Solicitar código', endpoint: '/access/forgot-password',
  },
  '/restablecer': {
    title: 'Restablece tu contraseña', description: 'Usa el código de un solo uso que recibiste por correo.',
    action: 'Restablecer contraseña', endpoint: '/access/reset-password',
  },
} as const

type PublicPage = keyof typeof publicForms

export function isPublicPage(path: string): path is PublicPage {
  return Object.hasOwn(publicForms, path)
}

function activationToken(input: string) {
  if (/^[a-f0-9]{64}$/i.test(input)) return input
  try {
    const url = new URL(input)
    const code = url.searchParams.get('token')
    if (['http:', 'https:'].includes(url.protocol) && url.pathname === '/api/access/activate' && code && /^[a-f0-9]{64}$/i.test(code)) return code
  } catch {
    return undefined
  }
  return undefined
}

export const passwordHint = 'Usa al menos 8 caracteres, con letras y números.'

export function PublicAccess({ api, path }: { api: Api; path: PublicPage }) {
  const form = publicForms[path]
  const [query] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const activating = path === '/activar'
  const resetting = path === '/restablecer'
  const registering = path === '/registro'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '')
    setError('')

    const token = activating ? activationToken(value('activation').trim()) : undefined
    if (activating && !token) {
      setError('Revisa el enlace o el código de activación.')
      return
    }

    setBusy(true)
    try {
      if (token) {
        await api(form.endpoint + '?' + new URLSearchParams({ token }))
        setSuccess('Cuenta activada. Ya puedes iniciar sesión.')
      } else {
        const body = registering ? { name: value('name').trim(), email: value('email').trim(), password: value('password') }
          : resetting ? { code: value('code').trim(), newPassword: value('password') } : { email: value('email').trim() }
        const result = await api<{ message: string }>(form.endpoint, { method: 'POST', body })
        setSuccess(result.message)
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccessLayout title={form.title} description={form.description}>
      {success && <AccessFeedback>{success}</AccessFeedback>}
      {error && <AccessFeedback error>{error}</AccessFeedback>}
      {!success && <form className="form-stack" onSubmit={submit} aria-busy={busy}>
        {registering && <label className="field-label">Nombre<input name="name" autoComplete="name" required /></label>}
        {activating ? (
          <label className="field-label">Enlace o código de activación<input name="activation" type="text" autoComplete="off" maxLength={2048} defaultValue={query.get('token') ?? ''} required /></label>
        ) : resetting ? (
          <label className="field-label">Código de recuperación<input name="code" type="text" autoComplete="one-time-code" maxLength={64} required /></label>
        ) : <label className="field-label">Correo electrónico<input name="email" type="email" autoComplete="email" required /></label>}
        {(registering || resetting) && <div className="field-label">
          <label htmlFor="public-password">{resetting ? 'Nueva contraseña' : 'Contraseña'}</label>
          <input id="public-password" name="password" type="password" autoComplete="new-password" minLength={8} aria-describedby="password-hint" required />
          <small id="password-hint">{passwordHint}</small>
        </div>}
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Procesando…' : form.action}</button>
      </form>}
      <nav className="access-links" aria-label="Opciones de acceso">
        {path === '/recuperar' && <Link to="/restablecer">Ya tengo un código</Link>}
        {path === '/restablecer' && <Link to="/recuperar">Solicitar otro código</Link>}
        {path === '/activar' && <Link to="/reenviar-activacion">Reenviar activación</Link>}
        {(path === '/reenviar-activacion' || registering) && <Link to="/activar">Ya tengo el enlace</Link>}
        <Link to="/entrar"><ArrowLeft size={16} aria-hidden /> Iniciar sesión</Link>
      </nav>
    </AccessLayout>
  )
}
