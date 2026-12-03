import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowLeft, ArrowUpRight, CarFront, CircleAlert, ClipboardList, FilterX, LockKeyhole, RefreshCw, Plus, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, errorMessage, type Account, type Api } from '../../shared/api'
import { OrderPanel, Plate, StatusBadge } from './OrderPanel'
import { loadWorkbench, normalizeSearch, shortOrderId, stageOrder, stages, vehicleTypes, type OrderRow, type PermissionRequest } from './workshop'

type Board = { kind: 'loading' } | { kind: 'forbidden' } | { kind: 'error'; message: string } |
  { kind: 'ready'; rows: OrderRow[]; incomplete: boolean }

const filters = [
  { key: 'active', label: 'Activas' },
  ...stageOrder.map((key) => ({ key, label: stages[key].plural })),
  { key: 'all', label: 'Todas' },
]

function matchesStage(row: OrderRow, filter: string) {
  return filter === 'all' || (filter === 'active' ? row.status !== 'Delivered' : row.status === filter)
}

export function Workbench({ api, orderId, account }: { api: Api; orderId?: string; account: Account }) {
  const [board, setBoard] = useState<Board>({ kind: 'loading' })
  const [refresh, setRefresh] = useState(0)
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const requestedFilter = params.get('estado')
  const filter = filters.find((item) => item.key === requestedFilter)?.key ?? 'active'
  const update = () => setRefresh((value) => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    loadWorkbench(api, controller.signal).then(({ rows, incomplete }) => {
      if (!controller.signal.aborted) setBoard({ kind: 'ready', rows, incomplete })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setBoard(error instanceof ApiError && error.status === 403 ? { kind: 'forbidden' } : { kind: 'error', message: errorMessage(error) })
    })
    return () => controller.abort()
  }, [api, refresh])

  function updateFilter(key: 'q' | 'estado', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: key === 'q' })
  }

  const queryString = params.size ? `?${params}` : ''
  const rows = board.kind === 'ready' ? board.rows : []
  const activeCount = rows.filter((row) => row.status !== 'Delivered').length
  const inRepairCount = rows.filter((row) => row.status === 'InRepair').length
  const terms = normalizeSearch(search).split(/\s+/).filter(Boolean)
  const visible = rows.filter((row) => {
    const matchable = normalizeSearch(`${row.vehicle?.licensePlate ?? ''} ${row.vehicle?.description ?? ''} ${row.customer?.name ?? ''} ${row.reason} ${shortOrderId(row.id)}`)
    return matchesStage(row, filter) && terms.every((term) => matchable.includes(term))
  })
  const selectedId = orderId ?? visible[0]?.id
  const selected = rows.find((row) => row.id === selectedId)

  return (
    <main id="main" tabIndex={-1} className={`workspace ${orderId && board.kind === 'ready' ? 'workspace-with-order' : ''}`}>
      <div className="workspace-heading">
        <div>
          <h1>Mesa de trabajo</h1>
          <p>Órdenes de reparación del taller</p>
        </div>
        <div className="action-row heading-actions"><button className="button ghost" type="button" onClick={update}><RefreshCw size={17} aria-hidden /> Actualizar</button><Link className="button primary" to="/recepcion"><Plus size={18} aria-hidden /> Recibir vehículo</Link></div>
      </div>

      {board.kind === 'ready' && (
        <>
          <div className="workspace-metrics" aria-label="Resumen de órdenes">
            <span><span className="metric-mark" /><strong>{activeCount}</strong> activas</span>
            <span><WrenchIcon /><strong>{inRepairCount}</strong> en reparación</span>
          </div>
          {board.incomplete && <p className="notice" role="status"><CircleAlert size={18} aria-hidden />Algunos datos de vehículos o clientes no están disponibles. Puedes consultar las órdenes.</p>}
          <div className="workbench">
            <section className="order-list" aria-label="Órdenes de reparación">
              <div className="list-tools">
                <div className="search-field">
                  <Search size={19} aria-hidden />
                  <input aria-label="Buscar órdenes" placeholder="Buscar por placa, cliente o motivo" type="search" value={search} onChange={(event) => updateFilter('q', event.target.value)} />
                  {search && <button type="button" className="icon-button clear-search" onClick={() => updateFilter('q', '')} aria-label="Borrar búsqueda"><X size={16} aria-hidden /></button>}
                </div>
                <div className="filter-bar" aria-label="Filtrar por estado">
                  {filters.map((item) => (
                    <button type="button" className="filter" key={item.key} aria-pressed={item.key === filter} onClick={() => updateFilter('estado', item.key)}>{item.label}</button>
                  ))}
                </div>
              </div>
              <div className="table-head" aria-hidden="true"><span>Placa</span><span>Vehículo y cliente</span><span>Estado</span><span /></div>
              <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? 'orden encontrada' : 'órdenes encontradas'}</p>
              {visible.length ? (
                <ul className="order-rows">
                  {visible.map((row) => (
                    <li key={row.id}>
                      <Link to={`/ordenes/${row.id}${queryString}`} className="order-row" aria-current={row.id === orderId ? 'location' : undefined} data-previewed={row.id === selectedId}>
                        <Plate value={row.vehicle?.licensePlate} />
                        <span className="row-identity"><strong>{row.vehicle?.description ?? `Orden ${shortOrderId(row.id)}`}</strong><span>{row.customer?.name ?? (row.vehicle ? vehicleTypes[row.vehicle.type] : 'Vehículo sin datos de consulta')}</span></span>
                        <StatusBadge stage={row.status} />
                        <ArrowUpRight className="row-arrow" size={17} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="blank-list">
                  {rows.length ? <FilterX size={27} aria-hidden /> : <ClipboardList size={27} aria-hidden />}
                  <h2>{rows.length ? 'No hay coincidencias' : 'Todavía no hay órdenes'}</h2>
                  <p>{rows.length ? 'Prueba otra búsqueda o revisa el filtro de estado.' : 'Recibe un vehículo para crear la primera orden.'}</p>
                  {rows.length > 0 && <button className="button ghost" type="button" onClick={() => setParams({ estado: 'all' })}>Limpiar filtros</button>}
                  {rows.length === 0 && <Link className="button primary" to="/recepcion">Recibir vehículo</Link>}
                </div>
              )}
              <div className="table-foot">{visible.length} de {rows.length} {rows.length === 1 ? 'orden' : 'órdenes'}</div>
            </section>
            <section className="order-pane" aria-label="Detalle de la orden">
              {orderId && <Link className="return-link" to={`/taller${queryString}`}><ArrowLeft size={18} aria-hidden /> Volver a las órdenes</Link>}
              {selectedId ? <OrderPanel key={selectedId} id={selectedId} row={selected} api={api} refresh={refresh} focusDetail={Boolean(orderId)} openAction={<Link className="button primary" to={'/ordenes/' + selectedId + queryString}>Abrir orden <ArrowUpRight size={17} aria-hidden /></Link>} onTransition={(order) => setBoard((current) => current.kind === 'ready' ? { ...current, rows: current.rows.map((row) => row.id === order.id ? { ...row, status: order.status } : row) } : current)} /> : (
                <div className="blank-list detail-placeholder"><CarFront size={27} aria-hidden /><h2>Detalle de la orden</h2><p>Selecciona una orden para consultar el diagnóstico y el estado.</p></div>
              )}
            </section>
          </div>
        </>
      )}
      {board.kind === 'loading' && <div className="skeleton-board" role="status"><span className="sr-only">Cargando órdenes</span><div /><div /><div /></div>}
      {board.kind === 'forbidden' && <PermissionPanel api={api} account={account} onCheck={update} />}
      {board.kind === 'error' && <div className="empty-panel"><h2>No se pudieron cargar las órdenes</h2><p role="alert">{board.message}</p><button className="button ghost" type="button" onClick={update}>Reintentar</button></div>}
    </main>
  )
}

function WrenchIcon() {
  return <ArrowDownRight className="repair-mark" size={16} strokeWidth={2.5} aria-hidden />
}

function PermissionPanel({ api, account, onCheck }: { api: Api; account: Account; onCheck: () => void }) {
  const [requests, setRequests] = useState<PermissionRequest[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const eligible = account.role === 'Standard'

  useEffect(() => {
    if (!eligible) return
    const controller = new AbortController()
    api<PermissionRequest[]>('/permissions/requests/mine', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setRequests(result) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(errorMessage(failure)) })
    return () => controller.abort()
  }, [api, eligible, reload])

  const own = requests?.filter((item) => item.permission === 'WorkOrders.Read')
  const pending = own?.some((item) => item.status === 'Pending' || item.status === 'Approved')
  const applied = own?.some((item) => item.status === 'Applied')
  const rejected = own?.filter((item) => item.status === 'Rejected').sort((a, b) => Date.parse(b.createdUtc) - Date.parse(a.createdUtc))[0]

  async function requestPermission() {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const result = await api<PermissionRequest>('/permissions/requests', { method: 'POST', body: { permission: 'WorkOrders.Read' } })
      setRequests((current) => [result, ...(current ?? [])])
    } catch (failure) {
      setError(errorMessage(failure))
      setReload((value) => value + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="empty-panel restricted">
      <div className="empty-icon"><LockKeyhole size={25} aria-hidden /></div>
      <h2>Necesitas acceso para consultar órdenes</h2>
      <p>{eligible ? 'Un administrador del taller debe aprobar el acceso a la mesa de trabajo.' : 'TallerOS no permitió consultar las órdenes con esta cuenta.'}</p>
      {pending && <p className="notice" role="status">Tu solicitud está pendiente de revisión.</p>}
      {!pending && rejected && <p className="notice" role="status">Solicitud rechazada. {rejected.rejectionReason}</p>}
      {eligible && !requests && !error && <p role="status">Consultando tu solicitud…</p>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <div className="action-row">
        {eligible && requests && !pending && !applied && <button className="button primary" type="button" disabled={busy} onClick={requestPermission}>{busy ? 'Enviando…' : 'Solicitar acceso'}</button>}
        <button className="button ghost" type="button" onClick={() => { setError(''); setReload((value) => value + 1); onCheck() }}>{eligible ? 'Comprobar acceso' : 'Reintentar'}</button>
      </div>
    </section>
  )
}
