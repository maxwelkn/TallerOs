import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, CarFront, Check, ClipboardList, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { ApiError, errorMessage, type Api } from '../../shared/api'
import { Plate } from './OrderPanel'
import { normalizeSearch, shortOrderId, vehicleTypes, type Order } from './workshop'
import './reception.css'

type Customer = { id: string; name: string; phone: string }
type Vehicle = { id: string; customerId: string; licensePlate: string; description: string }
type Mode = 'order' | 'vehicle' | 'customer'
const newEntry = 'new'
const receptionSteps: Record<Mode, { title: string; hint: string }> = {
  order: { title: 'Recibir vehículo', hint: 'Selecciona el vehículo y describe qué necesita revisar el taller.' },
  vehicle: { title: 'Registrar vehículo', hint: 'Asigna un cliente y guarda la placa y la descripción del vehículo.' },
  customer: { title: 'Registrar cliente', hint: 'Guarda el nombre y el teléfono para asociar al cliente con su vehículo.' },
}

export function Reception({ api }: { api: Api }) {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [mode, setMode] = useState<Mode>('order')
  const [vehicleId, setVehicleId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [search, setSearch] = useState('')
  const [reason, setReason] = useState('')
  const [order, setOrder] = useState<Order>()
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [orderUncertain, setOrderUncertain] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      api<Customer[]>('/workshop/customers', { signal: controller.signal }),
      api<Vehicle[]>('/workshop/vehicles', { signal: controller.signal }),
    ]).then(([knownCustomers, knownVehicles]) => {
      if (controller.signal.aborted) return
      setCustomers(knownCustomers)
      setVehicles(knownVehicles)
      setLoadError('')
      setReady(true)
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setLoadError(errorMessage(failure))
    })
    return () => controller.abort()
  }, [api, attempt])

  function go(next: Mode) {
    setError('')
    setMode(next)
  }

  function startNew() {
    setOrder(undefined)
    setVehicleId('')
    setReason('')
    setSearch('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (mode === 'order' && orderUncertain)) return
    const fields = new FormData(event.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    setBusy(true)
    setError('')
    try {
      if (mode === 'customer') {
        const customer = await api<Customer>('/workshop/customers', {
          method: 'POST', body: { name: value('name'), phone: value('phone') },
        })
        setCustomers((current) => [...current, customer])
        setCustomerId(customer.id)
        go('vehicle')
      } else if (mode === 'vehicle') {
        const vehicle = await api<Vehicle>('/workshop/vehicles', { method: 'POST', body: {
          customerId, licensePlate: value('licensePlate'), description: value('description'), type: value('type'),
        } })
        setVehicles((current) => [...current, vehicle])
        setVehicleId(vehicle.id)
        setSearch('')
        go('order')
      } else {
        const received = await api<Order>('/workshop/orders', { method: 'POST', body: { vehicleId, reason: reason.trim() } })
        setOrder(received)
      }
    } catch (failure) {
      const uncertain = !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 409
      if (uncertain && mode === 'order') {
        setOrderUncertain(true)
        setError('No pudimos confirmar la recepción. Consulta la mesa de trabajo o verifica con un administrador antes de registrar otra orden.')
      } else if (uncertain) {
        setError('No pudimos confirmar el guardado. Revisa el listado antes de volver a crear el registro.')
        setAttempt((current) => current + 1)
        setMode(mode === 'vehicle' ? 'order' : 'vehicle')
      } else setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const vehicle = vehicles.find((item) => item.id === vehicleId)
  const owner = customers.find((customer) => customer.id === vehicle?.customerId)
  const selectedCustomer = mode === 'vehicle' ? customers.find((customer) => customer.id === customerId) : owner
  const step = receptionSteps[mode]
  const options = vehicles.filter((item) => {
    const customer = customers.find((person) => person.id === item.customerId)
    return item.id === vehicleId || normalizeSearch(`${item.licensePlate} ${item.description} ${customer?.name ?? ''}`).includes(normalizeSearch(search))
  })

  return (
    <main id="main" tabIndex={-1} className="workspace">
      <div className="workspace-heading">
        <div><h1>Recepción</h1><p>Abre una orden de reparación con el vehículo, su cliente y el motivo de la visita.</p></div>
        <Link className="button ghost" to="/taller"><ArrowLeft size={17} aria-hidden /> Mesa</Link>
      </div>
      <div className="reception-workspace">
        <section className="reception-card">
          {order ? (
            <div className="reception-success">
              <span className="empty-icon"><Check size={23} aria-hidden /></span>
              <div><h2>Vehículo recibido</h2><p className="muted">La orden {shortOrderId(order.id)} ya está en la Mesa de trabajo.</p></div>
              <div className="action-row"><Link className="button primary" to={`/ordenes/${order.id}`}>Consultar orden</Link><button className="button ghost" type="button" onClick={startNew}>Recibir otro vehículo</button></div>
            </div>
          ) : (
            <>
              <div className="reception-card-heading">
                <span className="empty-icon">{mode === 'order' ? <ClipboardList size={22} aria-hidden /> : mode === 'vehicle' ? <CarFront size={22} aria-hidden /> : <UserRound size={22} aria-hidden />}</span>
                <div><h2>{step.title}</h2><p>{step.hint}</p></div>
              </div>
              {loadError && <p className="notice notice-error" role="alert">{loadError}</p>}
              {loadError && <button className="button ghost" type="button" onClick={() => { setLoadError(''); setAttempt((value) => value + 1) }}>Reintentar carga</button>}
              {!ready && !loadError && <p role="status">Cargando vehículos y clientes…</p>}
              {error && <p className="notice notice-error" role="alert">{error}</p>}
              {ready && (
                <form key={mode} className="form-stack" onSubmit={submit} aria-busy={busy}>
                  {mode === 'order' && (
                    <>
                      <label className="field-label">Buscar vehículo
                        <input type="search" value={search} placeholder="Placa, descripción o cliente" onChange={(event) => setSearch(event.target.value)} disabled={busy} />
                      </label>
                      <label className="field-label">Vehículo
                        <select value={vehicleId} onChange={(event) => {
                          if (event.target.value === newEntry) go('vehicle')
                          else setVehicleId(event.target.value)
                        }} required disabled={busy}>
                          <option value="">Seleccionar vehículo</option>
                          {options.map((item) => <option key={item.id} value={item.id}>{item.licensePlate} · {item.description} · {customers.find((person) => person.id === item.customerId)?.name}</option>)}
                          <option value={newEntry}>Registrar un vehículo nuevo</option>
                        </select>
                      </label>
                      <label className="field-label">Motivo de recepción
                        <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Ruido al frenar desde ayer" rows={4} required disabled={busy} />
                      </label>
                    </>
                  )}
                  {mode === 'vehicle' && (
                    <>
                      <label className="field-label">Cliente
                        <select value={customerId} onChange={(event) => {
                          if (event.target.value === newEntry) go('customer')
                          else setCustomerId(event.target.value)
                        }} required disabled={busy}>
                          <option value="">Seleccionar cliente</option>
                          {customers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.phone}</option>)}
                          <option value={newEntry}>Registrar un cliente nuevo</option>
                        </select>
                      </label>
                      <label className="field-label">Placa<input name="licensePlate" required disabled={busy} /></label>
                      <label className="field-label">Descripción del vehículo<input name="description" placeholder="Ej. Hyundai Tucson gris" required disabled={busy} /></label>
                      <label className="field-label">Tipo de vehículo
                        <select name="type" disabled={busy}>{Object.entries(vehicleTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
                      </label>
                    </>
                  )}
                  {mode === 'customer' && (
                    <>
                      <label className="field-label">Nombre del cliente<input name="name" autoComplete="name" placeholder="Ej. Ana Pérez" required disabled={busy} /></label>
                      <label className="field-label">Teléfono<input name="phone" type="tel" autoComplete="tel" required disabled={busy} /></label>
                    </>
                  )}
                  <div className="action-row">
                    <button type="submit" className="button primary" disabled={busy || (mode === 'order' && orderUncertain)}>{busy ? 'Guardando…' : mode === 'order' ? 'Confirmar recepción' : mode === 'vehicle' ? 'Guardar vehículo' : 'Guardar cliente'}</button>
                    {mode !== 'order' && <button className="button ghost" type="button" disabled={busy} onClick={() => go(mode === 'vehicle' ? 'order' : 'vehicle')}>Volver</button>}
                  </div>
                </form>
              )}
            </>
          )}
        </section>
        <aside className="reception-summary" aria-labelledby="reception-summary-title">
          <h2 id="reception-summary-title">{order ? 'Datos de la orden' : 'Datos de recepción'}</h2>
          {mode === 'order' && vehicle ? (
            <div className="reception-summary-vehicle">
              <Plate value={vehicle.licensePlate} />
              <strong>{vehicle.description}</strong>
              {owner && <span><UserRound size={16} aria-hidden />{owner.name}</span>}
            </div>
          ) : selectedCustomer ? (
            <p className="reception-summary-owner"><UserRound size={18} aria-hidden />{selectedCustomer.name}</p>
          ) : (
            <p>Una vez seleccionado, aquí verás el vehículo y su cliente antes de confirmar la recepción.</p>
          )}
          {order && <p className="reception-summary-reason"><strong>Motivo de recepción</strong>{reason}</p>}
        </aside>
      </div>
    </main>
  )
}
