import { useEffect, useState, type FormEvent } from 'react'
import { History, Search } from 'lucide-react'
import { AdminLayout } from '../administration/Administration'
import { errorMessage, type Account, type Api } from '../../shared/api'

type AuditEntry = {
  id: string
  actorId: string
  action: string
  entity: string
  entityId: string
  occurredUtc: string
  before: string
  after: string
  resetOrigin: string | null
}

type AuditState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; entries: AuditEntry[] }

const entities: Record<string, string> = { PermissionRequest: 'Solicitud de acceso', Document: 'Documento', UserAccount: 'Cuenta de usuario' }
const actions: Record<string, string> = {
  PermissionApproved: 'Solicitud aprobada',
  PermissionRejected: 'Solicitud rechazada',
  DocumentUploaded: 'Documento subido',
  DocumentDeleted: 'Documento eliminado',
  RoleChanged: 'Rol actualizado',
  UserDisabled: 'Cuenta deshabilitada',
  UserEnabled: 'Cuenta habilitada',
  PasswordResetCompleted: 'Contraseña restablecida',
  PasswordResetForced: 'Restablecimiento forzado',
}
const origins: Record<string, string> = { SelfService: 'Por el usuario', Administrator: 'Por un administrador', LegacyUnknown: 'Origen anterior sin registrar' }
const values: Record<string, string> = {
  Pending: 'Pendiente', Applied: 'Aplicada', Rejected: 'Rechazada', Absent: 'Sin registrar', Available: 'Disponible',
  Deleted: 'Eliminado', Standard: 'Estándar', Administrator: 'Administrador', Enabled: 'Habilitada', Disabled: 'Deshabilitada',
  PreviousCredential: 'Credencial anterior', NewCredential: 'Credencial nueva', RecoveryRequired: 'Requiere recuperación',
}
const utcDate = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' })

export function AuditPage({ api }: { api: Api }) {
  const [state, setState] = useState<AuditState>({ kind: 'loading' })
  const [accounts, setAccounts] = useState<Account[]>([])
  const [directoryError, setDirectoryError] = useState(false)
  const [filters, setFilters] = useState('')
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api<Account[]>('/admin/users', { signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted) {
        setAccounts(response)
        setDirectoryError(false)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setDirectoryError(true)
    })
    return () => controller.abort()
  }, [api, version])

  useEffect(() => {
    const controller = new AbortController()
    api<AuditEntry[]>('/admin/audit' + (filters ? '?' + filters : ''), { signal: controller.signal }).then((entries) => {
      if (!controller.signal.aborted) setState({ kind: 'ready', entries })
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setState({ kind: 'error', message: errorMessage(failure) })
    })
    return () => controller.abort()
  }, [api, filters, version])

  function refresh() {
    setState({ kind: 'loading' })
    setVersion((value) => value + 1)
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const from = String(fields.get('from') ?? '')
    const to = String(fields.get('to') ?? '')
    if (from && to && from > to) {
      setError('La fecha inicial debe ser anterior a la final o igual a ella.')
      return
    }
    const search = new URLSearchParams()
    fields.forEach((raw, key) => {
      const value = String(raw).trim()
      if (value) search.set(key, value)
    })
    setError('')
    setFilters(search.toString())
    refresh()
  }

  const names = new Map(accounts.map((account) => [account.id, account.name]))

  return (
    <AdminLayout title="Auditoría" description="Consulta los cambios registrados en documentos, permisos y cuentas." section="audit" loading={state.kind === 'loading'} onRefresh={refresh}>
      <section className="management-card audit-filters" aria-labelledby="audit-filters-title">
        <h2 id="audit-filters-title" className="management-title"><Search size={21} aria-hidden /> Filtros del historial</h2>
        <p>Las fechas se filtran por días UTC, incluidos ambos extremos.</p>
        <form className="audit-form" onSubmit={apply}>
          <label className="field-label">Usuario
            {directoryError ? <input name="actorId" placeholder="Identificador del usuario" /> : (
              <select name="actorId">
                <option value="">Todos los usuarios</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.email}</option>)}
              </select>
            )}
          </label>
          <label className="field-label">Entidad
            <select name="entity">
              <option value="">Todas las entidades</option>
              {Object.entries(entities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="field-label">Desde<input name="from" type="date" /></label>
          <label className="field-label">Hasta<input name="to" type="date" /></label>
          {error && <p className="notice notice-error audit-form-message" role="alert">{error}</p>}
          <div className="action-row audit-form-message">
            <button type="submit" className="button primary">Aplicar filtros</button>
            <button type="reset" className="button ghost" onClick={() => { setFilters(''); setError(''); refresh() }}>Limpiar filtros</button>
          </div>
        </form>
      </section>
      <section className="management-card audit-results" aria-labelledby="audit-results-title">
        <h2 id="audit-results-title" className="management-title"><History size={22} aria-hidden /> Eventos del historial</h2>
        {state.kind === 'loading' && <p role="status">Cargando historial…</p>}
        {state.kind === 'error' && <p className="notice notice-error" role="alert">{state.message}</p>}
        {state.kind === 'ready' && (
          <>
            <p role="status">{state.entries.length === 1 ? '1 evento' : `${state.entries.length} eventos`}</p>
            {state.entries.length ? (
              <ul className="management-list audit-events">
                {state.entries.map((entry) => <li key={entry.id}>
                  <details>
                    <summary>
                      <span><strong>{actions[entry.action] ?? entry.action}</strong><span>{entities[entry.entity] ?? entry.entity} · {names.get(entry.actorId) ?? entry.actorId}</span></span>
                      <time dateTime={entry.occurredUtc}>{utcDate.format(new Date(entry.occurredUtc))} UTC</time>
                    </summary>
                    <dl className="audit-details">
                      <div><dt>Valor anterior</dt><dd>{values[entry.before] ?? entry.before}</dd></div>
                      <div><dt>Valor nuevo</dt><dd>{values[entry.after] ?? entry.after}</dd></div>
                      {entry.resetOrigin && <div><dt>Origen del restablecimiento</dt><dd>{origins[entry.resetOrigin] ?? entry.resetOrigin}</dd></div>}
                      <div><dt>Identificador de la entidad</dt><dd>{entry.entityId}</dd></div>
                      <div><dt>Identificador del usuario</dt><dd>{entry.actorId}</dd></div>
                      <div><dt>Identificador del evento</dt><dd>{entry.id}</dd></div>
                    </dl>
                  </details>
                </li>)}
              </ul>
            ) : <p>{filters ? 'No hay eventos que coincidan con los filtros.' : 'Todavía no se han registrado cambios en el historial.'}</p>}
          </>
        )}
      </section>
    </AdminLayout>
  )
}
