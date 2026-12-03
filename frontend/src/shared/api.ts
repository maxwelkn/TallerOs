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
  413: 'El archivo supera el límite de 10 MiB.',
  503: 'El servicio no está disponible en este momento.',
}

type RequestOptions = { body?: object; method?: string; signal?: AbortSignal }

export function createApi(token?: string, onUnauthorized?: () => void) {
  async function send(path: string, options: RequestOptions, accept: string) {
    const headers = new Headers({ Accept: accept })
    if (token) headers.set('Authorization', `Bearer ${token}`)
    const multipart = options.body instanceof FormData
    if (options.body && !multipart) headers.set('Content-Type', 'application/json')

    const response = await fetch(`/api${path}`, {
      method: options.method,
      headers,
      body: options.body instanceof FormData ? options.body : JSON.stringify(options.body),
      signal: options.signal,
    })

    if (!response.ok) {
      if (response.status === 401) onUnauthorized?.()
      const data = await readJson(response).catch(() => undefined)
      const message = typeof data?.message === 'string' ? data.message : statusMessages[response.status]
      throw new ApiError(response.status, message ?? 'TallerOS no pudo completar la operación.')
    }

    return response
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await send(path, options, 'application/json, text/plain')
    return await readJson(response) as T
  }

  async function download(path: string, signal?: AbortSignal) {
    const response = await send(path, { signal }, 'application/octet-stream, application/json')
    return response.blob()
  }

  return Object.assign(request, { download })
}

function readJson(response: Response) {
  if (response.headers.get('content-type')?.includes('json')) return response.json()
  return Promise.resolve(undefined)
}

export type Api = ReturnType<typeof createApi>

export type Account = {
  id: string
  name: string
  email: string
  role: 'Administrator' | 'Standard'
  active: boolean
}
