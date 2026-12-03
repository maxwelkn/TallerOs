import { useEffect, useState } from 'react'
import { Bell, Check, Mail, RefreshCw } from 'lucide-react'
import { errorMessage, type Api } from '../../shared/api'

type Notification = { id: string; subject: string; message: string; createdUtc: string; readUtc: string | null }
const dateFormat = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })

export function NotificationsPage({ api }: { api: Api }) {
  const [items, setItems] = useState<Notification[]>()
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preferences, setPreferences] = useState<boolean>()
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api<Notification[]>('/notifications', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setItems(result) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [api, version])

  async function mark(item: Notification) {
    if (busy || item.readUtc) return
    setBusy(true)
    setError('')
    try {
      const updated = await api<Notification>('/notifications/' + encodeURIComponent(item.id) + '/read', { method: 'PUT' })
      setItems((current) => current?.map((entry) => entry.id === item.id ? updated : entry))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function setEmail(enabled: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const saved = await api<boolean>('/notifications/preferences/email', { method: 'PUT', body: { enabled } })
      setPreferences(saved)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const unread = items?.filter((item) => !item.readUtc) ?? []
  const visible = unreadOnly ? unread : (items ?? [])

  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading">
        <div><h1>Notificaciones</h1><p>Avisos y decisiones del taller en tu cuenta.</p></div>
        <button className="button ghost" type="button" disabled={loading || busy} onClick={() => { setLoading(true); setError(''); setVersion((current) => current + 1) }}><RefreshCw size={17} aria-hidden /> Actualizar</button>
      </header>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <div className="management-grid directory">
        <section className="management-card">
          <h2 className="management-title"><Bell size={22} aria-hidden /> Bandeja</h2>
          <div className="action-row" aria-label="Filtrar notificaciones">
            <button type="button" className="filter" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>Todas</button>
            <button type="button" className="filter" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Sin leer ({unread.length})</button>
          </div>
          {loading && <p role="status">Cargando notificaciones…</p>}
          {!loading && items && !visible.length && <p>{unreadOnly ? 'No tienes avisos pendientes de leer.' : 'Todavía no tienes notificaciones.'}</p>}
          {visible.length > 0 && <ul className="management-list feature-list">
            {visible.map((item) => <li key={item.id}>
              <div className="feature-entry">
                <div><strong>{item.subject}</strong><p>{item.message}</p><time dateTime={item.createdUtc}>{dateFormat.format(new Date(item.createdUtc))}</time></div>
                {item.readUtc ? <span className="status-badge"><Check size={15} aria-hidden /> Leída</span> : <button className="button ghost" type="button" disabled={busy} onClick={() => mark(item)}>Marcar como leída</button>}
              </div>
            </li>)}
          </ul>}
        </section>
        <section className="management-card">
          <h2 className="management-title"><Mail size={22} aria-hidden /> Avisos por correo</h2>
          <p>Los avisos seguirán apareciendo en la bandeja aunque desactives el correo.</p>
          {preferences !== undefined && <p className="notice notice-success" role="status">{preferences ? 'Avisos por correo activados.' : 'Avisos por correo desactivados.'}</p>}
          <div className="action-row">
            <button type="button" className="button ghost" disabled={busy} onClick={() => setEmail(true)}>Activar correo</button>
            <button type="button" className="button ghost" disabled={busy} onClick={() => setEmail(false)}>Desactivar correo</button>
          </div>
        </section>
      </div>
    </main>
  )
}
