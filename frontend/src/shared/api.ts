export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'No pudimos conectar con TallerOS. Revisa la conexión.'
}

const statusMessages: Record<number, string> = {
  400: 'Revisa los datos e inténtalo de nuevo.',
  401: 'Tu sesión terminó. Vuelve a iniciar sesión.',
  403: 'Tu cuenta no tiene acceso a esta operación.',
  404: 'No encontramos lo que solicitaste.',
  409: 'La información cambió. Actualiza antes de intentarlo de nuevo.',
  503: 'El servicio no está disponible en este momento.',
}

export function createApi(token?: string, onUnauthorized?: () => void) {
  return async function request<T>(path: string, options: { body?: object; method?: string; signal?: AbortSignal } = {}): Promise<T> {
    const headers = new Headers({ Accept: 'application/json, text/plain' })
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (options.body) headers.set('Content-Type', 'application/json')

    const response = await fetch(`/api${path}`, {
      method: options.method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
    const contentType = response.headers.get('content-type') ?? ''
    const data = contentType.includes('json') ? await response.json() : undefined

    if (!response.ok) {
      if (response.status === 401) onUnauthorized?.()
      const message = typeof data?.message === 'string' ? data.message : statusMessages[response.status]
      throw new ApiError(response.status, message ?? 'TallerOS no pudo completar la operación.')
    }

    return data as T
  }
}

export type Api = ReturnType<typeof createApi>

export type Account = {
  id: string
  name: string
  email: string
  role: 'Administrator' | 'Standard'
  active: boolean
}
