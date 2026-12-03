import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ClipboardCheck, History, Mail, RefreshCw, Search, ShieldCheck, UsersRound } from 'lucide-react'
import { Link } from 'react-router'
import { ApiError, errorMessage, type Account, type Api } from '../../shared/api'
import { roleLabels } from '../access/AccountPage'
import { permissionLabel, requestDate, type PermissionRequest } from '../permissions/Permissions'

type User = Account & { emailConfirmed: boolean }
type Message = { message: string }

type Query<T> = { data?: T; error?: string; loading: boolean }

function useAdminQuery<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<Query<T>>({ loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ data, loading: false }) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setResult({ error: errorMessage(failure), loading: false }) })
    return () => controller.abort()
  }, [load, version])

  return {
    ...result,
    refresh() {
      setResult({ loading: true })
      setVersion((current) => current + 1)
    },
  }
}

export function AdminLayout({ title, description, section, loading, onRefresh, children }: {
  title: string; description: string; section: 'users' | 'requests' | 'audit' | 'mail'; loading: boolean; onRefresh: () => void; children: ReactNode
}) {
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading">
        <div><h1>{title}</h1><p>{description}</p></div>
        <button type="button" className="button ghost" disabled={loading} onClick={onRefresh}><RefreshCw size={17} aria-hidden /> Actualizar</button>
      </header>
      <nav className="management-nav" aria-label="Administración">
        <Link to="/administracion/usuarios" aria-current={section === 'users' ? 'page' : undefined}><UsersRound size={18} aria-hidden /> Usuarios</Link>
        <Link to="/administracion/solicitudes" aria-current={section === 'requests' ? 'page' : undefined}><ClipboardCheck size={18} aria-hidden /> Solicitudes</Link>
        <Link to="/administracion/auditoria" aria-current={section === 'audit' ? 'page' : undefined}><History size={18} aria-hidden /> Auditoría</Link>
        <Link to="/administracion/correo" aria-current={section === 'mail' ? 'page' : undefined}><Mail size={18} aria-hidden /> Correo</Link>
      </nav>
      {children}
    </main>
  )
}

function AdminQueryState({ loading, error, text }: { loading: boolean; error?: string; text: string }) {
  if (loading) return <div className="empty-panel" role="status">{text}</div>
  if (error) return <div className="empty-panel"><p className="notice notice-error" role="alert">{error}</p></div>
  return null
}

type UserChange =
  | { kind: 'role'; role: User['role'] }
  | { kind: 'enabled'; active: boolean }
  | { kind: 'recovery' }

function changeLabel(change: UserChange) {
  if (change.kind === 'role') return `Cambiar rol a ${roleLabels[change.role]}`
  if (change.kind === 'enabled') return change.active ? 'Habilitar cuenta' : 'Deshabilitar cuenta'
  return 'Forzar restablecimiento'
}

async function saveUserChange(api: Api, user: User, change: UserChange) {
  const path = '/admin/users/' + encodeURIComponent(user.id)
  if (change.kind === 'role') return api<Message>(path + '/role', { method: 'PUT', body: { role: change.role } })
  if (change.kind === 'enabled') return api<Message>(path + '/enabled?enabled=' + change.active, { method: 'PUT' })
  return api<Message>(path + '/force-reset', { method: 'POST' })
}

export function AdminUsers({ api, actor, onRoleChanged, onPasswordReset }: {
  api: Api; actor: Account; onRoleChanged: () => Promise<void>; onPasswordReset: (message: string) => void
}) {
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback((signal: AbortSignal) => api<User[]>('/admin/users', { signal }), [api])
  const query = useAdminQuery(load)
  const selected = query.data?.find((item) => item.id === selectedId)
  const needle = search.trim().toLocaleLowerCase('es-DO')
  const visible = query.data?.filter((item) => [item.name, item.email].some((value) => value.toLocaleLowerCase('es-DO').includes(needle)))

  async function apply(user: User, change: UserChange) {
    const result = await saveUserChange(api, user, change)
    if (user.id === actor.id && change.kind === 'recovery') {
      onPasswordReset(result.message)
      return
    }
    if (user.id === actor.id && change.kind === 'role') await onRoleChanged()
    setSuccess(result.message)
    query.refresh()
  }

  return (
    <AdminLayout title="Usuarios" description="Administra roles, acceso y recuperación de cuentas." section="users" loading={query.loading || busy} onRefresh={query.refresh}>
      {success && <p className="notice notice-success" role="status"><Check size={18} aria-hidden />{success}</p>}
      <AdminQueryState {...query} text="Cargando usuarios…" />
      {query.data && <div className="management-grid directory">
        <section className="management-card" aria-label="Directorio de usuarios">
          <label className="search-field management-search"><Search size={19} aria-hidden /><input type="search" aria-label="Buscar usuario" placeholder="Nombre o correo" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {visible?.length ? <ul className="management-list">
            {visible.map((item) => <li key={item.id}>
              <button type="button" className="management-row" disabled={busy} aria-pressed={item.id === selectedId} onClick={() => { setSuccess(''); setSelectedId(item.id) }}>
                <span><strong>{item.name}{item.id === actor.id ? ' (tú)' : ''}</strong><span>{item.email}</span></span>
                <span className="status-badge">{roleLabels[item.role]}</span>
                <span className="status-badge">{item.active ? 'Habilitada' : 'Deshabilitada'}</span>
              </button>
            </li>)}
          </ul> : <p className="management-empty">No se encontraron usuarios con esa búsqueda.</p>}
        </section>
        {selected ? <UserDetails key={selected.id + ':' + selected.role + ':' + selected.active} user={selected} isSelf={selected.id === actor.id} onSave={(change) => apply(selected, change)} onBusy={setBusy} /> : (
          <section className="management-card"><h2 className="management-title"><ShieldCheck size={23} aria-hidden /> Detalle del usuario</h2><p>Selecciona una cuenta para administrar su acceso.</p></section>
        )}
      </div>}
    </AdminLayout>
  )
}

function UserDetails({ user, isSelf, onSave, onBusy }: { user: User; isSelf: boolean; onSave: (update: UserChange) => Promise<void>; onBusy: (value: boolean) => void }) {
  const [role, setRole] = useState(user.role)
  const [change, setChange] = useState<UserChange>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function prepare(next: UserChange) {
    setError('')
    setChange(next)
  }

  async function submit() {
    if (!change || busy) return
    setError('')
    setBusy(true)
    onBusy(true)
    try {
      await onSave(change)
      setChange(undefined)
    } catch (failure) {
      setError(errorMessage(failure))
      setChange(undefined)
    } finally {
      onBusy(false)
      setBusy(false)
    }
  }

  return (
    <section className="management-card">
      <h2>{user.name}</h2>
      <p>{user.email}</p>
      <p>{user.emailConfirmed ? 'Correo confirmado' : 'Correo pendiente de confirmación'}</p>
      <label className="field-label">Rol
        <select value={role} disabled={busy} onChange={(event) => { setRole(event.target.value as User['role']); setChange(undefined) }}>
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="action-row">
        <button type="button" className="button ghost" disabled={busy || role === user.role} onClick={() => prepare({ kind: 'role', role })}>Guardar rol</button>
        <button type="button" className="button ghost" disabled={busy || (isSelf && user.active)} onClick={() => prepare({ kind: 'enabled', active: !user.active })}>{user.active ? 'Deshabilitar cuenta' : 'Habilitar cuenta'}</button>
        <button type="button" className="button ghost" disabled={busy} onClick={() => prepare({ kind: 'recovery' })}>Forzar restablecimiento</button>
      </div>
      {change && <div className="management-confirm">
        <h3>{changeLabel(change)}</h3>
        <p>{change.kind === 'recovery' ? `Se invalidará la contraseña de ${user.name}, se cerrarán sus sesiones y quedará un código de recuperación en la cola de correo.`
          : change.kind === 'enabled' && !change.active ? `Se cerrarán las sesiones de ${user.name}.` : `El cambio se aplicará a ${user.name}.`}</p>
        <div className="action-row">
          <button type="button" className="button primary" disabled={busy} onClick={submit}>{busy ? 'Guardando…' : 'Confirmar cambio'}</button>
          <button type="button" className="button ghost" disabled={busy} onClick={() => setChange(undefined)}>Cancelar</button>
        </div>
      </div>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </section>
  )
}

export function AdminRequests({ api, actor }: { api: Api; actor: Account }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [requests, users] = await Promise.all([
      api<PermissionRequest[]>('/permissions/requests/pending', { signal }),
      api<User[]>('/admin/users', { signal }),
    ])
    const accounts = new Map(users.map((user) => [user.id, user]))
    return requests.map((request) => ({ request, user: accounts.get(request.requesterId) }))
  }, [api])
  const query = useAdminQuery(load)
  const [selectedId, setSelectedId] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = query.data?.find((item) => item.request.id === selectedId)
  const visible = query.data ?? []

  async function resolve(request: PermissionRequest, approve: boolean, reason: string) {
    try {
      await api<PermissionRequest>(`/permissions/requests/${encodeURIComponent(request.id)}/${approve ? 'approve' : 'reject'}`, {
        method: 'POST', body: approve ? undefined : { reason },
      })
      setSuccess(approve ? 'Solicitud aprobada. El permiso ya está aplicado.' : 'Solicitud rechazada con el motivo indicado.')
      setSelectedId('')
      query.refresh()
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        setSuccess('La solicitud cambió. Se actualizarán las solicitudes pendientes.')
        setSelectedId('')
        query.refresh()
        return
      }
      throw failure
    }
  }

  return (
    <AdminLayout title="Solicitudes de acceso" description="Revisa quién solicita consultar las órdenes del taller." section="requests" loading={query.loading || busy} onRefresh={query.refresh}>
      {success && <p className="notice notice-success" role="status"><Check size={18} aria-hidden />{success}</p>}
      <AdminQueryState {...query} text="Cargando solicitudes pendientes…" />
      {query.data && <div className="management-grid directory">
        <section className="management-card" aria-label="Solicitudes pendientes">
          <h2>Por revisar <span className="status-badge">{visible.length}</span></h2>
          {visible.length ? <ul className="management-list">{visible.map(({ request, user }) => <li key={request.id}>
            <button type="button" className="management-row request-row" disabled={busy} aria-pressed={request.id === selectedId} onClick={() => { setSuccess(''); setSelectedId(request.id) }}>
              <span><strong>{user?.name ?? 'Usuario ' + request.requesterId.slice(0, 8)}</strong><span>{permissionLabel(request.permission)}</span></span>
              <time dateTime={request.createdUtc}>{requestDate(request.createdUtc)}</time>
            </button>
          </li>)}</ul> : <p className="management-empty">No hay solicitudes pendientes.</p>}
        </section>
        {selected && <RequestDetails key={selected.request.id} request={selected.request} user={selected.user} isSelf={selected.request.requesterId === actor.id} onBusy={setBusy} onResolve={(approve, reason) => resolve(selected.request, approve, reason)} />}
      </div>}
    </AdminLayout>
  )
}

function RequestDetails({ request, user, isSelf, onResolve, onBusy }: {
  request: PermissionRequest; user?: User; isSelf: boolean; onResolve: (approve: boolean, reason: string) => Promise<void>; onBusy: (value: boolean) => void
}) {
  const [action, setAction] = useState<'approve' | 'reject'>('approve')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || isSelf) return
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
    setError('')
    if (action === 'reject' && !reason) {
      setError('Indica el motivo del rechazo.')
      return
    }
    setBusy(true)
    onBusy(true)
    try {
      await onResolve(action === 'approve', reason)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      onBusy(false)
      setBusy(false)
    }
  }

  return (
    <section className="management-card">
      <h2>{user?.name ?? 'Solicitud de acceso'}</h2>
      <p>{user?.email ?? request.requesterId}</p>
      <p>{permissionLabel(request.permission)}</p>
      {isSelf ? <p className="notice">Otra persona con rol Administrador debe resolver tu solicitud.</p> : <form className="form-stack" onSubmit={confirm} aria-busy={busy}>
        <label className="field-label">Resolución
          <select value={action} disabled={busy} onChange={(event) => setAction(event.target.value === 'reject' ? 'reject' : 'approve')}>
            <option value="approve">Aprobar y conceder acceso</option>
            <option value="reject">Rechazar con motivo</option>
          </select>
        </label>
        {action === 'reject' && <label className="field-label">Motivo del rechazo<textarea name="reason" rows={3} maxLength={1000} required readOnly={busy} /></label>}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : action === 'approve' ? 'Aprobar solicitud' : 'Rechazar solicitud'}</button>
      </form>}
    </section>
  )
}
