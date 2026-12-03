import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Bike, CarFront, Check, CircleAlert, ClipboardPenLine, FileText, Hash, UserRound } from 'lucide-react'
import { useBlocker } from 'react-router'
import { ApiError, errorMessage, type Api } from '../../shared/api'
import { DeliveryReview } from './DeliveryReview'
import { OrderTransition } from './OrderTransition'
import { shortOrderId, stageOrder, stages, type Diagnosis, type OrderDetail, type OrderRow, type Stage } from './workshop'

type DetailState = { kind: 'loading' } | { kind: 'ready'; order: OrderDetail } | { kind: 'error'; message: string }

export function Plate({ value }: { value?: string }) {
  return <span className={`plate ${value ? '' : 'plate-missing'}`}>{value ?? 'Sin placa'}</span>
}

export function StatusBadge({ stage }: { stage: Stage }) {
  const item = stages[stage]
  const Icon = item.icon
  return <span className={`status-badge status-${stage}`}><Icon size={14} aria-hidden />{item.label}</span>
}

export function OrderPanel({ id, row, api, refresh, focusDetail, openAction, onTransition }: { id: string; row?: OrderRow; api: Api; refresh: number; focusDetail: boolean; openAction?: ReactNode; onTransition: (order: OrderDetail) => void }) {
  const [detail, setDetail] = useState<DetailState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [requiresCheck, setRequiresCheck] = useState(false)
  const [success, setSuccess] = useState(false)
  const [transitionStatus, setTransitionStatus] = useState('')
  const [transitionAttempt, setTransitionAttempt] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const dirty = draft.trim().length > 0
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    return (dirty || saving) && (currentLocation.pathname !== nextLocation.pathname ||
      (!focusDetail && currentLocation.search !== nextLocation.search))
  })

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (!saving && window.confirm('Tienes un diagnóstico sin guardar. ¿Quieres descartarlo?')) {
      setDraft('')
      setEditing(false)
      blocker.proceed()
    } else blocker.reset()
  }, [blocker, saving])

  useEffect(() => {
    if (!dirty) return
    function leaving(event: BeforeUnloadEvent) {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [dirty])

  useEffect(() => {
    const controller = new AbortController()
    api<OrderDetail>(`/workshop/orders/${encodeURIComponent(id)}`, { signal: controller.signal }).then((order) => {
      if (!controller.signal.aborted) {
        setDetail({ kind: 'ready', order })
        setRequiresCheck(false)
        setTransitionAttempt((value) => value + 1)
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setDetail({ kind: 'error', message: errorMessage(error) })
    })
    return () => controller.abort()
  }, [api, id, refresh, attempt])

  const ready = detail.kind === 'ready'
  useEffect(() => {
    if (focusDetail && ready) heading.current?.focus({ preventScroll: true })
  }, [focusDetail, ready])

  useEffect(() => {
    if (editing && ready) input.current?.focus()
  }, [editing, ready])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || requiresCheck || detail.kind !== 'ready') return
    const description = draft.trim()
    if (!description) {
      setSaveError('Escribe el diagnóstico antes de guardar.')
      input.current?.focus()
      return
    }
    setSaving(true)
    setSuccess(false)
    setSaveError('')
    try {
      const diagnosis = await api<Diagnosis>(`/workshop/orders/${encodeURIComponent(id)}/diagnoses`, { method: 'POST', body: { description } })
      setDetail((current) => current.kind === 'ready' ? {
        kind: 'ready',
        order: { ...current.order, diagnoses: current.order.diagnoses.some((item) => item.id === diagnosis.id) ? current.order.diagnoses : [...current.order.diagnoses, diagnosis] },
      } : current)
      setDraft('')
      setEditing(false)
      setSuccess(true)
      heading.current?.focus({ preventScroll: true })
    } catch (error) {
      const uncertain = !(error instanceof ApiError) || error.status >= 500 || error.status === 409
      setRequiresCheck(uncertain)
      setSaveError(uncertain ? 'No pudimos confirmar el guardado. Actualiza la orden y revisa los diagnósticos antes de volver a intentar.' : errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  if (detail.kind === 'loading') {
    return <div className="skeleton-detail" role="status"><span className="sr-only">Cargando detalle de la orden</span><div /><div /><div /></div>
  }
  if (detail.kind === 'error') {
    return <div className="blank-list"><CircleAlert size={25} aria-hidden /><h2>No se pudo abrir la orden</h2><p role="alert">{detail.message}</p><button className="button ghost" type="button" onClick={() => setAttempt((value) => value + 1)}>Reintentar</button></div>
  }

  const { order } = detail
  const { vehicle, customer } = row ?? {}
  const VehicleIcon = vehicle?.type === 'Motorcycle' ? Bike : CarFront
  const activeStageIndex = stageOrder.indexOf(order.status)

  return (
    <article className="order-detail">
      <div className="detail-top">
        <div className="detail-reference"><Hash size={14} aria-hidden /> Orden {shortOrderId(order.id)}<StatusBadge stage={order.status} /></div>
        <div className="detail-vehicle">
          <span className="vehicle-symbol"><VehicleIcon size={26} strokeWidth={1.65} aria-hidden /></span>
          <div>
            <h2 tabIndex={-1} ref={heading}><Plate value={vehicle?.licensePlate} /></h2>
            <p>{vehicle?.description ?? 'Vehículo sin datos de consulta'}</p>
          </div>
        </div>
        <div className="detail-owner"><UserRound size={16} aria-hidden />{customer?.name ?? 'Cliente sin datos de consulta'}</div>
      </div>

      <section className="detail-section">
        <h3>Motivo de recepción</h3>
        <p className="reason">{order.reason}</p>
      </section>

      <section className="detail-section">
        <h3>Etapas de reparación</h3>
        <ol className="repair-progress">
          {stageOrder.map((stage, index) => (
            <li key={stage} className={index < activeStageIndex ? 'stage-complete' : index === activeStageIndex ? 'stage-current' : ''} aria-current={index === activeStageIndex ? 'step' : undefined}>
              <span className="stage-dot">{index < activeStageIndex && <Check size={12} aria-hidden />}</span>
              <span>{stages[stage].label}</span>
              {index === activeStageIndex && <span className="current-label">Actual</span>}
            </li>
          ))}
        </ol>
        {transitionStatus && <p className="notice notice-success" role="status">Estado actualizado a {transitionStatus}.</p>}
        {focusDetail && !editing && (
          <OrderTransition
            key={order.status + ':' + transitionAttempt}
            order={order}
            api={api}
            onUpdated={(updated) => {
              setDetail({ kind: 'ready', order: updated })
              setTransitionStatus(stages[updated.status].label.toLocaleLowerCase('es-DO'))
              onTransition(updated)
              heading.current?.focus({ preventScroll: true })
            }}
            onReview={() => {
              setAttempt((value) => value + 1)
            }}
          />
        )}
      </section>

      {focusDetail && order.status === 'InRepair' && <DeliveryReview key={order.id} id={order.id} api={api} />}

      <section className="detail-section diagnoses">
        <div className="section-title"><h3>Diagnósticos</h3><span>{order.diagnoses.length}</span></div>
        {order.diagnoses.length ? (
          <ul className="diagnosis-list">{order.diagnoses.map((diagnosis) => <li key={diagnosis.id}><FileText size={17} aria-hidden /><p>{diagnosis.description}</p></li>)}</ul>
        ) : <p className="muted">Todavía no se ha registrado un diagnóstico.</p>}
        {success && <p className="notice notice-success" role="status"><Check size={18} aria-hidden /> Diagnóstico guardado.</p>}
        {!focusDetail ? openAction : editing ? (
          <form className="form-stack diagnosis-form" onSubmit={save} aria-busy={saving}>
            <label className="field-label">Descripción del diagnóstico
              <textarea ref={input} required rows={4} value={draft} readOnly={saving} onChange={(event) => setDraft(event.target.value)} aria-describedby={saveError ? 'diagnosis-error' : undefined} />
            </label>
            {saveError && <p id="diagnosis-error" className="notice notice-error" role="alert">{saveError}</p>}
            <div className="action-row">
              <button className="button primary" type="submit" disabled={saving || requiresCheck}>{saving ? 'Guardando…' : 'Guardar diagnóstico'}</button>
              {requiresCheck && <button className="button ghost" type="button" onClick={() => setAttempt((value) => value + 1)}>Actualizar orden</button>}
              <button className="button ghost" type="button" disabled={saving} onClick={() => {
                if (dirty && !window.confirm('¿Descartar este diagnóstico?')) return
                setDraft('')
                setSaveError('')
                setRequiresCheck(false)
                setEditing(false)
              }}>Cancelar</button>
            </div>
          </form>
        ) : <button className="button primary" type="button" onClick={() => { setSuccess(false); setEditing(true) }}><ClipboardPenLine size={18} aria-hidden /> Registrar diagnóstico</button>}
      </section>
    </article>
  )
}
