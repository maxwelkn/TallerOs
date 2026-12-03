import { useEffect, useState } from 'react'
import { Mail, MailOpen } from 'lucide-react'
import { ApiError, errorMessage, type Api } from '../../shared/api'
import { AdminLayout } from './Administration'

type OutboxEntry = { id: string; recipient: string; subject: string; state: string; attempts: number; createdUtc: string; lastAttemptUtc: string | null; sentUtc: string | null; lastError: string | null }
type MessageSummary = { id: string; subject: string; to: string[] }
type MailboxPage = { total: number; start: number; limit: number; messages: MessageSummary[] }
type Message = MessageSummary & { text: string }
const stateLabels: Record<string, string> = { Pending: 'Pendiente', Sent: 'Enviado', Failed: 'Fallido' }
const date = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })
const gmailMode = import.meta.env.VITE_TALLEROS_GMAIL === 'true'

export function MailPage({ api }: { api: Api }) {
  const [tab, setTab] = useState<'outbox' | 'mailbox'>('outbox')
  const [version, setVersion] = useState(0)
  const [offset, setOffset] = useState(0)
  const [outbox, setOutbox] = useState<OutboxEntry[]>()
  const [page, setPage] = useState<MailboxPage>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState<Message>()
  const [messageError, setMessageError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const query = tab === 'outbox'
      ? api<OutboxEntry[]>('/admin/mail-outbox', { signal: controller.signal }).then((data) => { if (!controller.signal.aborted) setOutbox(data) })
      : api<MailboxPage>('/admin/demo-mail?' + new URLSearchParams({ start: String(offset) }), { signal: controller.signal }).then((data) => { if (!controller.signal.aborted) setPage(data) })
    query.catch((failure: unknown) => {
      if (controller.signal.aborted) return
      setError(tab === 'mailbox' && failure instanceof ApiError && failure.status === 404
        ? 'El buzón está disponible cuando el servidor se ejecuta en modo de demostración.' : errorMessage(failure))
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [api, tab, offset, version])

  useEffect(() => {
    if (tab !== 'mailbox' || !selected) return
    const controller = new AbortController()
    api<Message>('/admin/demo-mail/' + encodeURIComponent(selected), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setMessage(data) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setMessageError(errorMessage(failure)) })
    return () => controller.abort()
  }, [api, selected, tab, version])

  function reset() {
    setLoading(true)
    setError('')
    setMessageError('')
    setOutbox(undefined)
    setPage(undefined)
    setMessage(undefined)
  }

  function open(next: 'outbox' | 'mailbox') {
    if (next === tab) return
    reset()
    setOffset(0)
    setSelected('')
    setTab(next)
  }

  function paginate(start: number) {
    reset()
    setSelected('')
    setOffset(start)
  }

  return (
    <AdminLayout title="Correo" description="Consulta el estado y los intentos de envío de TallerOS." section="mail" loading={loading} onRefresh={() => { reset(); setVersion((current) => current + 1) }}>
      {!gmailMode && <div className="management-nav" aria-label="Vistas de correo">
        <button className="filter" type="button" aria-pressed={tab === 'outbox'} onClick={() => open('outbox')}>Cola de envío</button>
        <button className="filter" type="button" aria-pressed={tab === 'mailbox'} onClick={() => open('mailbox')}>Buzón de demostración</button>
      </div>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {loading && <div className="empty-panel" role="status">Consultando correo…</div>}
      {tab === 'outbox' && outbox && <section className="management-card">
        <h2 className="management-title"><Mail size={22} aria-hidden /> Cola de envío</h2>
        <p>{gmailMode ? 'El procesador revisa la cola cada 20 segundos mientras TallerOS está en ejecución.' : 'El comando operativo send-mail procesa los mensajes encolados.'}</p>
        {outbox.length ? <ul className="management-list feature-list">{outbox.map((item) => <li className="feature-entry" key={item.id}>
          <div><strong>{item.subject}</strong><p>{item.recipient}</p>
            <p>Creado: <time dateTime={item.createdUtc}>{date.format(new Date(item.createdUtc))}</time></p>
            {item.lastAttemptUtc && <p>Último intento: <time dateTime={item.lastAttemptUtc}>{date.format(new Date(item.lastAttemptUtc))}</time></p>}
            {item.sentUtc && <p>Enviado: <time dateTime={item.sentUtc}>{date.format(new Date(item.sentUtc))}</time></p>}
            {item.lastError && <p>{item.lastError}</p>}
          </div>
          <div className="feature-status"><span className="status-badge">{stateLabels[item.state] ?? item.state}</span><span>Intentos: {item.attempts}</span></div>
        </li>)}</ul> : <p>No hay correos registrados en la cola.</p>}
      </section>}
      {tab === 'mailbox' && page && <div className="management-grid directory">
        <section className="management-card">
          <h2 className="management-title"><MailOpen size={22} aria-hidden /> Mensajes capturados</h2>
          <p>Solo para el entorno de demostración.</p>
          {page.messages.length ? <ul className="management-list">{page.messages.map((item) => <li key={item.id}>
            <button className="management-row request-row" type="button" aria-pressed={selected === item.id} onClick={() => {
              if (selected === item.id) return
              setMessage(undefined)
              setMessageError('')
              setSelected(item.id)
            }}><span><strong>{item.subject}</strong><span>{item.to.join(', ')}</span></span></button>
          </li>)}</ul> : <p>No hay mensajes en esta página.</p>}
          <div className="action-row">
            <button className="button ghost" type="button" disabled={page.start === 0} onClick={() => paginate(Math.max(0, page.start - page.limit))}>Anterior</button>
            <button className="button ghost" type="button" disabled={page.start + page.limit >= page.total} onClick={() => paginate(page.start + page.limit)}>Siguiente</button>
          </div>
        </section>
        {selected && <section className="management-card">
          <h2>{message?.subject ?? 'Detalle del mensaje'}</h2>
          {messageError && <p className="notice notice-error" role="alert">{messageError}</p>}
          {!message && !messageError && <p role="status">Cargando mensaje…</p>}
          {message && <><p>{message.to.join(', ')}</p><pre className="mail-text">{message.text}</pre></>}
        </section>}
      </div>}
    </AdminLayout>
  )
}
