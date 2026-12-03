import { Check, ClipboardPenLine, Clock, FileCheck2, Wrench } from 'lucide-react'
import type { Api } from '../../shared/api'

export const stages = {
  Received: { label: 'Recibida', plural: 'Recibidas', icon: Clock },
  Diagnosed: { label: 'Diagnosticada', plural: 'Diagnosticadas', icon: ClipboardPenLine },
  Authorized: { label: 'Autorizada', plural: 'Autorizadas', icon: FileCheck2 },
  InRepair: { label: 'En reparación', plural: 'En reparación', icon: Wrench },
  Delivered: { label: 'Entregada', plural: 'Entregadas', icon: Check },
}

export const stageOrder = Object.keys(stages) as Stage[]
export type Stage = keyof typeof stages

export type Order = { id: string; vehicleId: string; reason: string; status: Stage }
export type Diagnosis = { id: string; workOrderId: string; description: string }
export type OrderDetail = Order & { diagnoses: Diagnosis[] }
type Vehicle = { id: string; customerId: string; licensePlate: string; description: string; type: 'Automobile' | 'Motorcycle' | 'Unspecified' }
type Customer = { id: string; name: string }
export type OrderRow = Order & { vehicle?: Vehicle; customer?: Customer }

export type PermissionRequest = {
  id: string
  permission: string
  status: 'Pending' | 'Approved' | 'Rejected' | 'Applied'
  createdUtc: string
  rejectionReason?: string
}

export const vehicleTypes = {
  Automobile: 'Automóvil',
  Motorcycle: 'Motocicleta',
  Unspecified: 'Tipo sin especificar',
}



export async function loadWorkbench(api: Api, signal: AbortSignal) {
  const orders = await api<Order[]>('/workshop/orders', { signal })
  const [vehiclesResult, customersResult] = await Promise.allSettled([
    api<Vehicle[]>('/workshop/vehicles', { signal }),
    api<Customer[]>('/workshop/customers', { signal }),
  ])
  const vehicles = new Map(vehiclesResult.status === 'fulfilled' ? vehiclesResult.value.map((vehicle) => [vehicle.id, vehicle]) : [])
  const customers = new Map(customersResult.status === 'fulfilled' ? customersResult.value.map((customer) => [customer.id, customer]) : [])
  const rows = orders.map((order): OrderRow => {
    const vehicle = vehicles.get(order.vehicleId)
    return { ...order, vehicle, customer: vehicle && customers.get(vehicle.customerId) }
  })
  return { rows, incomplete: vehiclesResult.status === 'rejected' || customersResult.status === 'rejected' }
}

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-DO').trim()
}

export function shortOrderId(id: string) {
  return id.slice(0, 8).toUpperCase()
}
