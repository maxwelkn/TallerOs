import { useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { Link } from 'react-router'
import { errorMessage, type Account, type Api } from '../../shared/api'
import { AccessFeedback, passwordHint } from './AccessPages'

export const roleLabels = { Administrator: 'Administrador', Standard: 'Estándar' }

export function AccountPage({ account, api, onPasswordChanged }: { account: Account; api: Api; onPasswordChanged: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const currentPassword = String(data.get('currentPassword') ?? '')
    const newPassword = String(data.get('newPassword') ?? '')
    setError('')
    if (newPassword !== data.get('repeatPassword')) {
      setError('Las contraseñas nuevas deben coincidir.')
      return
    }
    setBusy(true)
    try {
      const result = await api<{ message: string }>('/access/change-password', {
        method: 'POST', body: { currentPassword, newPassword },
      })
      onPasswordChanged(result.message)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading"><div><h1>Mi cuenta</h1><p>Consulta tus datos y administra tu contraseña.</p></div></header>
      <div className="management-grid">
        <section className="management-card">
          <h2>{account.name}</h2>
          <p>{account.email}</p>
          <span className="status-badge">{roleLabels[account.role]}</span>
          {account.role === 'Standard' && <Link className="button ghost" to="/cuenta/solicitudes">Mis solicitudes</Link>}
        </section>
        <section className="management-card">
          <h2 className="management-title"><KeyRound size={22} aria-hidden /> Cambiar contraseña</h2>
          <p>Al guardar, se cierran las sesiones de esta cuenta.</p>
          {error && <AccessFeedback error>{error}</AccessFeedback>}
          <form className="form-stack" onSubmit={changePassword} aria-busy={busy}>
            <label className="field-label">Contraseña actual<input type="password" name="currentPassword" autoComplete="current-password" required /></label>
            <div className="field-label">
              <label htmlFor="new-password">Nueva contraseña</label>
              <input id="new-password" type="password" name="newPassword" autoComplete="new-password" minLength={8} aria-describedby="change-password-hint" required />
              <small id="change-password-hint">{passwordHint}</small>
            </div>
            <label className="field-label">Repite la nueva contraseña<input type="password" name="repeatPassword" autoComplete="new-password" minLength={8} required /></label>
            <button className="button primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Cambiar contraseña'}</button>
          </form>
        </section>
      </div>
    </main>
  )
}
