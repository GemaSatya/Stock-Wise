const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(
    message: string,
    status: number,
    code: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getErrorDetails(value: unknown) {
  if (!isRecord(value) || !isRecord(value.error)) {
    return { code: 'REQUEST_FAILED', message: 'Permintaan gagal.' }
  }
  return {
    code: typeof value.error.code === 'string' ? value.error.code : 'REQUEST_FAILED',
    message: typeof value.error.message === 'string'
      ? value.error.message
      : 'Permintaan gagal.',
  }
}

export async function apiRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(
      'Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.',
      0,
      'NETWORK_ERROR',
    )
  }

  let result: unknown = null
  if (response.status !== 204) {
    try {
      result = await response.json()
    } catch {
      throw new ApiError(
        'Server mengirim respons yang tidak valid. Coba lagi.',
        response.status,
        'INVALID_RESPONSE',
      )
    }
  }

  if (!response.ok) {
    const details = getErrorDetails(result)
    throw new ApiError(details.message, response.status, details.code)
  }
  return result
}
