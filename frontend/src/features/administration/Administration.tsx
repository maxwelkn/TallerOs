import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, RefreshCw, Search, ShieldCheck, UsersRound } from 'lucide-react'
import { Link } from 'react-router'
import { errorMessage, type Account, type Api } from '../../shared/api'
import { roleLabels } from '../access/AccountPage'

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

function AdminLayout({ title, description, section, loading, onRefresh, children }: {
  title: string; description: string; section: 'users' | 'requests'; loading: boolean; onRefresh: () => void; children: ReactNode
}) {
  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading">
        <div><h1>{title}</h1><p>{description}</p></div>
        <button type="button" className="button ghost" disabled={loading} onClick={onRefresh}><RefreshCw size={17} aria-hidden /> Actualizar</button>
      </header>
      <nav className="management-nav" aria-label="Administración">
        <Link to="/administracion/usuarios" aria-current={section === 'users' ? 'page' : undefined}><UsersRound size={18} aria-hidden /> Usuarios</Link>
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
