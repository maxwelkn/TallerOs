import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { ApiError, errorMessage, type Api } from '../../shared/api'
import { stages, type OrderDetail } from './workshop'

const nextAction = {
  Received: { status: 'Diagnosed', label: 'Marcar como diagnosticada', checks: [] },
  Diagnosed: { status: 'Authorized', label: 'Confirmar autorización', checks: [
    ['customerAuthorizationConfirmed', 'El cliente autorizó el trabajo.'],
  ] },
  Authorized: { status: 'InRepair', label: 'Iniciar reparación', checks: [] },
  InRepair: { status: 'Delivered', label: 'Confirmar entrega', checks: [
    ['workCompletionConfirmed', 'El trabajo está completado.'],
    ['deliveryConfirmed', 'El vehículo se entregó al cliente.'],
  ] },
} as const

export function OrderTransition({ order, api, onUpdated, onReview }: {
  order: OrderDetail
  api: Api
  onUpdated: (order: OrderDetail) => void
  onReview: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [needsReview, setNeedsReview] = useState(false)

  if (order.status === 'Delivered') return null

  const action = nextAction[order.status]
  if (order.status === 'Received' && order.diagnoses.length === 0) return null

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || needsReview) return
    const form = new FormData(event.currentTarget)
    const confirmations = Object.fromEntries(action.checks.map(([name]) => [name, form.has(name)]))
    setBusy(true)
    setError('')
    try {
      const updated = await api<OrderDetail>(`/workshop/orders/${encodeURIComponent(order.id)}/transitions`, {
        method: 'POST', body: { status: action.status, ...confirmations },
      })
      onUpdated(updated)
    } catch (failure) {
      const uncertain = !(failure instanceof ApiError) || failure.status === 409 || failure.status >= 500
      setNeedsReview(uncertain)
      setError(uncertain ? 'Revisa el estado actual de la orden antes de repetir la acción.' : errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="transition-form form-stack" onSubmit={advance} aria-busy={busy}>
      {action.checks.length > 0 && <fieldset>
        <legend>Para pasar a {stages[action.status].label.toLocaleLowerCase('es-DO')}</legend>
        {action.checks.map(([name, text]) => <label key={name} className="checkbox-field"><input type="checkbox" name={name} required disabled={busy} /> {text}</label>)}
      </fieldset>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <div className="action-row">
        <button className="button ghost" type="submit" disabled={busy || needsReview}>{busy ? 'Guardando…' : action.label} <ArrowRight size={17} aria-hidden /></button>
        {needsReview && <button type="button" className="button ghost" onClick={onReview}>Actualizar orden</button>}
      </div>
    </form>
  )
}
