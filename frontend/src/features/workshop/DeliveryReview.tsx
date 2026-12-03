import { useEffect, useRef, useState } from 'react'
import { CloudRain } from 'lucide-react'
import { errorMessage, type Api } from '../../shared/api'

type Review = { location: string; observedUtc: string; precipitationMm: number; recommendation: string }
const dateFormat = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })
const millimeters = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 })

export function DeliveryReview({ id, api }: { id: string; api: Api }) {
  const [review, setReview] = useState<Review>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const current = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => { current.current?.abort() }, [])

  async function check() {
    if (loading) return
    const controller = new AbortController()
    current.current = controller
    setLoading(true)
    setError('')
    setReview(undefined)
    try {
      const result = await api<Review>(`/workshop/orders/${encodeURIComponent(id)}/delivery-review`, { signal: controller.signal })
      if (!controller.signal.aborted) setReview(result)
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <section className="detail-section">
      <h3 className="management-title"><CloudRain size={19} aria-hidden /> Clima para la entrega</h3>
      {error && <p className="notice" role="status">{error} Puedes continuar trabajando con la orden.</p>}
      {review && <div className="notice notice-success" role="status">
        <div>
          <strong>{review.location}</strong>
          <p>Precipitación observada: {millimeters.format(review.precipitationMm)} mm</p>
          <p><time dateTime={review.observedUtc}>{dateFormat.format(new Date(review.observedUtc))}</time></p>
          <p>{review.recommendation}</p>
        </div>
      </div>}
      <button type="button" className="button ghost weather-action" disabled={loading} onClick={check}>{loading ? 'Consultando…' : 'Consultar clima'}</button>
    </section>
  )
}
