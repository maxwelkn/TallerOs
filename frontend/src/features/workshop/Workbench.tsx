import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CircleAlert, ClipboardList, FilterX, PanelRightClose, PanelRightOpen, RefreshCw, Plus, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ApiError, errorMessage, type Account, type Api } from '../../shared/api'
import { PermissionPanel } from '../permissions/Permissions'
import { OrderPanel, Plate, StatusBadge } from './OrderPanel'
import { loadWorkbench, normalizeSearch, shortOrderId, stageOrder, stages, vehicleTypes, type OrderRow } from './workshop'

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
  const [hiddenOrder, setHiddenOrder] = useState<string>()
  const showButton = useRef<HTMLButtonElement>(null)
  const orderVisible = Boolean(orderId && orderId !== hiddenOrder)

  useEffect(() => {
    setHiddenOrder(undefined)
  }, [orderId])

  useEffect(() => {
    if (orderId && orderId === hiddenOrder) showButton.current?.focus()
  }, [orderId, hiddenOrder])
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
  const selected = rows.find((row) => row.id === orderId)

  return (
    <main id="main" tabIndex={-1} className={`workspace ${orderVisible && board.kind === 'ready' ? 'workspace-with-order' : ''}`}>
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
          <div className={orderVisible ? "workbench workbench-expanded" : "workbench"}>
            <section className="order-list" aria-label="Órdenes de reparación">
              <div className="list-tools">
                {orderId && !orderVisible && <button ref={showButton} type="button" className="button ghost show-order" aria-controls="order-pane" aria-expanded={false} onClick={() => setHiddenOrder(undefined)}><PanelRightOpen size={18} aria-hidden /> Mostrar expediente{selected?.vehicle?.licensePlate ? ' de ' + selected.vehicle.licensePlate : ''}</button>}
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
                      <Link to={`/ordenes/${row.id}${queryString}`} className="order-row" aria-current={row.id === orderId ? 'location' : undefined} onClick={(event) => {
                          if (row.id === orderId && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
                            setHiddenOrder(undefined)
                          }
                        }}>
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
            {orderId && (
              <section id="order-pane" className="order-pane" aria-label="Expediente de la orden" hidden={!orderVisible}>
                <div className="order-pane-tools">
                  <button type="button" className="button ghost" aria-controls="order-pane" aria-expanded={orderVisible} onClick={() => setHiddenOrder(orderId)}><PanelRightClose size={17} aria-hidden /> Ocultar expediente</button>
                </div>
                <OrderPanel key={orderId} id={orderId} row={selected} api={api} refresh={refresh} visible={orderVisible} onTransition={(order) => setBoard((current) => current.kind === 'ready' ? { ...current, rows: current.rows.map((row) => row.id === order.id ? { ...row, status: order.status } : row) } : current)} />
              </section>
            )}
          </div>
        </>
      )}
      {board.kind === 'loading' && <div className="skeleton-board" role="status"><span className="sr-only">Cargando órdenes</span><div /><div /><div /></div>}
      {board.kind === 'forbidden' && <PermissionPanel api={api} eligible={account.role === 'Standard'} onCheck={update} />}
      {board.kind === 'error' && <div className="empty-panel"><h2>No se pudieron cargar las órdenes</h2><p role="alert">{board.message}</p><button className="button ghost" type="button" onClick={update}>Reintentar</button></div>}
    </main>
  )
}

function WrenchIcon() {
  return <ArrowDownRight className="repair-mark" size={16} strokeWidth={2.5} aria-hidden />
}
