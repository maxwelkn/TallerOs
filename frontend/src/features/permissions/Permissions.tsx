import { useEffect, useState } from 'react'
import { ClipboardList, LockKeyhole } from 'lucide-react'
import { Link } from 'react-router'
import { errorMessage, type Api } from '../../shared/api'

export type PermissionRequest = {
  id: string
  requesterId: string
  permission: string
  status: 'Pending' | 'Approved' | 'Rejected' | 'Applied'
  createdUtc: string
  rejectionReason?: string
}

export const ordersPermission = 'WorkOrders.Read'

const statusLabels = { Pending: 'Pendiente', Approved: 'Aprobada', Rejected: 'Rechazada', Applied: 'Aplicada' }

export function permissionLabel(permission: string) {
  return permission === ordersPermission ? 'Consultar órdenes del taller' : permission
}

export function requestDate(value: string) {
  return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })
    .format(new Date(value))
}

export function MyRequests({ api }: { api: Api }) {
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading"><div><h1>Mis solicitudes</h1><p>Consulta el estado de tus solicitudes de acceso.</p></div><Link className="button ghost" to="/cuenta">Mi cuenta</Link></header>
      <PermissionPanel api={api} eligible />
    </main>
  )
}

export function PermissionPanel({ api, eligible, onCheck }: { api: Api; eligible: boolean; onCheck?: () => void }) {
  const [requests, setRequests] = useState<PermissionRequest[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(eligible)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!eligible) return
    const controller = new AbortController()
    api<PermissionRequest[]>('/permissions/requests/mine', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setRequests(result) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [api, eligible, reload])

  function refresh() {
    if (eligible) setLoading(true)
    setReload((value) => value + 1)
  }

  const own = requests?.filter((item) => item.permission === ordersPermission)
  const pending = own?.some((item) => item.status === 'Pending' || item.status === 'Approved')
  const applied = own?.some((item) => item.status === 'Applied')
  const records = [...(own ?? [])].sort((a, b) => Date.parse(b.createdUtc) - Date.parse(a.createdUtc))

  async function requestPermission() {
    if (busy || loading || pending || applied) return
    setError('')
    setBusy(true)
    try {
      const result = await api<PermissionRequest>('/permissions/requests', { method: 'POST', body: { permission: ordersPermission } })
      setRequests((current) => [result, ...(current ?? [])])
    } catch (failure) {
      setError(errorMessage(failure))
      refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="empty-panel restricted">
      <div className="empty-icon">{onCheck ? <LockKeyhole size={25} aria-hidden /> : <ClipboardList size={24} aria-hidden />}</div>
      <h2>{onCheck ? 'Necesitas acceso para consultar órdenes' : 'Acceso a órdenes'}</h2>
      <p>{eligible ? 'Un administrador del taller debe aprobar el acceso a la mesa de trabajo.' : 'TallerOS no permitió consultar las órdenes con esta cuenta.'}</p>
      {pending && <p className="notice" role="status">Tu solicitud está pendiente de revisión.</p>}
      {applied && <p className="notice" role="status">Ya tienes el permiso para consultar órdenes.</p>}
      {!onCheck && records.length > 0 && <ul className="request-history">
        {records.map((item) => <li key={item.id}>
          <div><strong>{permissionLabel(item.permission)}</strong> <span className="status-badge">{statusLabels[item.status]}</span></div>
          <time dateTime={item.createdUtc}>{requestDate(item.createdUtc)}</time>
          {item.rejectionReason && <p>Motivo: {item.rejectionReason}</p>}
        </li>)}
      </ul>}
      {onCheck && !pending && !applied && records[0]?.status === 'Rejected' && <p className="notice" role="status">Solicitud rechazada. {records[0].rejectionReason}</p>}
      {!onCheck && !loading && requests?.length === 0 && <p>Todavía no has solicitado acceso a órdenes.</p>}
      {loading && <p role="status">Consultando solicitudes…</p>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <div className="action-row">
        {eligible && requests && !pending && !applied && <button className="button primary" type="button" disabled={busy || loading} onClick={requestPermission}>{busy ? 'Enviando…' : 'Solicitar acceso'}</button>}
        <button className="button ghost" type="button" disabled={loading || busy} onClick={() => { setError(''); refresh(); onCheck?.() }}>{onCheck && eligible ? 'Comprobar acceso' : 'Actualizar'}</button>
        {!onCheck && applied && <Link className="button primary" to="/taller">Ir a la mesa de trabajo</Link>}
      </div>
    </section>
  )
}
