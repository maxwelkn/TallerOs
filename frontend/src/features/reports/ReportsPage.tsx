import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, ClipboardCheck, Clock3, Search } from 'lucide-react'
import { errorMessage, type Account, type Api } from '../../shared/api'
import { vehicleTypes } from '../workshop/workshop'
import './reports.css'

type PermissionTotal = { month: string; status: string; count: number }
type DeliveryTotal = { vehicleType: keyof typeof vehicleTypes; count: number; averageHours: number }

const labels: Record<string, string> = { Pending: 'Pendiente', Approved: 'Aprobada', Rejected: 'Rechazada', Applied: 'Aplicada' }
const number = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 })
const month = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const periodDate = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeZone: 'UTC' })

function recentRange(days = 30) {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  now.setUTCDate(now.getUTCDate() - (days - 1))
  return { from: now.toISOString().slice(0, 10), to }
}

export function ReportsPage({ api, account }: { api: Api; account: Account }) {
  const [range, setRange] = useState(() => recentRange())
  const [draft, setDraft] = useState(range)
  const [permissionRows, setPermissionRows] = useState<PermissionTotal[]>()
  const [deliveryRows, setDeliveryRows] = useState<DeliveryTotal[]>()
  const [permissionError, setPermissionError] = useState('')
  const [deliveryError, setDeliveryError] = useState('')
  const [rangeError, setRangeError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const query = '?' + new URLSearchParams(range)
    api<PermissionTotal[]>('/reports/permission-requests' + query, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setPermissionRows(result) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setPermissionError(errorMessage(failure)) })
    api<DeliveryTotal[]>('/reports/workshop-delivery-times' + query, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setDeliveryRows(result) })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setDeliveryError(errorMessage(failure)) })
    return () => controller.abort()
  }, [api, range])

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    runReport(draft)
  }

  function runReport({ from, to }: typeof range) {
    if (from > to) {
      setRangeError('La fecha inicial debe ser anterior a la final o igual a ella.')
      return
    }
    setRangeError('')
    setPermissionRows(undefined)
    setDeliveryRows(undefined)
    setPermissionError('')
    setDeliveryError('')
    setRange({ from, to })
  }

  return (
    <main id="main" tabIndex={-1} className="workspace">
      <header className="workspace-heading">
        <div><h1>Reportes</h1><p>{account.role === 'Administrator' ? 'Revisa las solicitudes de acceso y el tiempo de entrega de todo el taller.' : 'Revisa tus solicitudes de acceso y los tiempos de entrega de las órdenes que recibiste.'}</p></div>
      </header>
      <section className="report-controls" aria-labelledby="report-period">
        <div className="report-period-heading">
          <h2 id="report-period" className="management-title"><CalendarDays size={21} aria-hidden /> Período de consulta</h2>
          <p>Incluye ambos días del rango (UTC).</p>
        </div>
        <form className="report-range" onSubmit={apply}>
          <label className="field-label">Desde<input type="date" name="from" required value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} /></label>
          <label className="field-label">Hasta<input type="date" name="to" required value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} /></label>
          <button className="button primary" type="submit"><Search size={17} aria-hidden /> Consultar reportes</button>
        </form>
        <div className="report-shortcuts" aria-label="Períodos rápidos">
          {[7, 30, 90].map((days) => {
            const next = recentRange(days)
            return <button className="button ghost" key={days} type="button" aria-pressed={next.from === range.from && next.to === range.to} onClick={() => {
              setDraft(next)
              runReport(next)
            }}>Últimos {days} días</button>
          })}
        </div>
        {rangeError && <p className="notice notice-error" role="alert">{rangeError}</p>}
      </section>
      <p className="report-applied" role="status">Mostrando del {periodDate.format(new Date(range.from))} al {periodDate.format(new Date(range.to))}</p>
      <div className="management-grid report-grid">
        <section className="management-card report-result" aria-labelledby="report-permissions">
          <header className="report-result-heading">
            <h2 id="report-permissions" className="management-title"><ClipboardCheck size={23} aria-hidden /> Solicitudes de acceso</h2>
            <p>Solicitudes agrupadas por mes y estado.</p>
          </header>
          {permissionError && <p className="notice notice-error" role="alert">{permissionError}</p>}
          {!permissionError && !permissionRows && <p role="status">Consultando solicitudes…</p>}
          {permissionRows?.length === 0 && <p className="report-empty">No hay solicitudes en este período.</p>}
          {!!permissionRows?.length && <table className="report-table">
            <thead><tr><th scope="col">Mes</th><th scope="col">Estado</th><th scope="col">Total</th></tr></thead>
            <tbody>{permissionRows.map((row) => <tr key={row.month + ':' + row.status}><td>{month.format(new Date(row.month + '-01T00:00:00Z'))}</td><td>{labels[row.status] ?? row.status}</td><td>{number.format(row.count)}</td></tr>)}</tbody>
          </table>}
        </section>
        <section className="management-card report-result" aria-labelledby="report-deliveries">
          <header className="report-result-heading">
            <h2 id="report-deliveries" className="management-title"><Clock3 size={23} aria-hidden /> Tiempos de entrega</h2>
            <p>Tiempo promedio entre recepción y entrega, por tipo de vehículo.</p>
          </header>
          {deliveryError && <p className="notice notice-error" role="alert">{deliveryError}</p>}
          {!deliveryError && !deliveryRows && <p role="status">Consultando entregas…</p>}
          {deliveryRows?.length === 0 && <p className="report-empty">No hay entregas en este período.</p>}
          {!!deliveryRows?.length && <table className="report-table">
            <thead><tr><th scope="col">Vehículo</th><th scope="col">Entregas</th><th scope="col">Promedio (h)</th></tr></thead>
            <tbody>{deliveryRows.map((row) => <tr key={row.vehicleType}><td>{vehicleTypes[row.vehicleType] ?? row.vehicleType}</td><td>{number.format(row.count)}</td><td>{number.format(row.averageHours)}</td></tr>)}</tbody>
          </table>}
        </section>
      </div>
    </main>
  )
}
