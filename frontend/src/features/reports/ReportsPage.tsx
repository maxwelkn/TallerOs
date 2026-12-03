import { useEffect, useState, type FormEvent } from 'react'
import { ClipboardCheck, Clock3, Search } from 'lucide-react'
import { errorMessage, type Account, type Api } from '../../shared/api'
import { vehicleTypes } from '../workshop/workshop'

type PermissionTotal = { month: string; status: string; count: number }
type DeliveryTotal = { vehicleType: keyof typeof vehicleTypes; count: number; averageHours: number }

const labels: Record<string, string> = { Pending: 'Pendiente', Approved: 'Aprobada', Rejected: 'Rechazada', Applied: 'Aplicada' }
const number = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 })
const month = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function initialRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  now.setUTCDate(now.getUTCDate() - 29)
  return { from: now.toISOString().slice(0, 10), to }
}

export function ReportsPage({ api, account }: { api: Api; account: Account }) {
  const [range, setRange] = useState(initialRange)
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
    const fields = new FormData(event.currentTarget)
    const from = String(fields.get('from'))
    const to = String(fields.get('to'))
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
        <div><h1>Reportes</h1><p>{account.role === 'Administrator' ? 'Resultados de todo el taller.' : 'Resultados de tus solicitudes y de las órdenes que recibiste.'}</p></div>
      </header>
      <section className="management-card audit-filters">
        <h2 className="management-title"><Search size={21} aria-hidden /> Período de consulta</h2>
        <p>El servidor incluye ambos días del rango en UTC.</p>
        <form className="report-range" onSubmit={apply}>
          <label className="field-label">Desde<input type="date" name="from" required defaultValue={range.from} /></label>
          <label className="field-label">Hasta<input type="date" name="to" required defaultValue={range.to} /></label>
          <button className="button primary" type="submit">Consultar reportes</button>
        </form>
        {rangeError && <p className="notice notice-error" role="alert">{rangeError}</p>}
      </section>
      <div className="management-grid report-grid">
        <section className="management-card">
          <h2 className="management-title"><ClipboardCheck size={23} aria-hidden /> Solicitudes de acceso</h2>
          {permissionError && <p className="notice notice-error" role="alert">{permissionError}</p>}
          {!permissionError && !permissionRows && <p role="status">Consultando solicitudes…</p>}
          {permissionRows?.length === 0 && <p>No hay solicitudes en este período.</p>}
          {!!permissionRows?.length && <table className="report-table">
            <thead><tr><th scope="col">Mes</th><th scope="col">Estado</th><th scope="col">Total</th></tr></thead>
            <tbody>{permissionRows.map((row) => <tr key={row.month + ':' + row.status}><td>{month.format(new Date(row.month + '-01T00:00:00Z'))}</td><td>{labels[row.status] ?? row.status}</td><td>{number.format(row.count)}</td></tr>)}</tbody>
          </table>}
        </section>
        <section className="management-card">
          <h2 className="management-title"><Clock3 size={23} aria-hidden /> Tiempos de entrega</h2>
          {deliveryError && <p className="notice notice-error" role="alert">{deliveryError}</p>}
          {!deliveryError && !deliveryRows && <p role="status">Consultando entregas…</p>}
          {deliveryRows?.length === 0 && <p>No hay entregas en este período.</p>}
          {!!deliveryRows?.length && <table className="report-table">
            <thead><tr><th scope="col">Vehículo</th><th scope="col">Entregas</th><th scope="col">Promedio (h)</th></tr></thead>
            <tbody>{deliveryRows.map((row) => <tr key={row.vehicleType}><td>{vehicleTypes[row.vehicleType] ?? row.vehicleType}</td><td>{number.format(row.count)}</td><td>{number.format(row.averageHours)}</td></tr>)}</tbody>
          </table>}
        </section>
      </div>
    </main>
  )
}
