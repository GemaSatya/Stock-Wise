import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ApiError, apiRequest, isRecord } from '../lib/api-client'

type SessionState = 'checking' | 'authenticated' | 'unauthenticated' | 'error'

export default function RequireAuth() {
  const [sessionState, setSessionState] = useState<SessionState>('checking')
  const [errorMessage, setErrorMessage] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const location = useLocation()

  useEffect(() => {
    const controller = new AbortController()
    void apiRequest('/api/v1/auth/me', { signal: controller.signal })
      .then((result) => {
        if (!isRecord(result) || !isRecord(result.user)) {
          throw new Error('Respons sesi pengguna tidak valid.')
        }
        setSessionState('authenticated')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          setSessionState('unauthenticated')
          return
        }
        setErrorMessage(error instanceof Error ? error.message : 'Gagal memeriksa sesi.')
        setSessionState('error')
      })

    return () => controller.abort()
  }, [retryKey])

  if (sessionState === 'checking') {
    return <main className="auth-state" role="status">Memeriksa sesi...</main>
  }
  if (sessionState === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (sessionState === 'error') {
    return (
      <main className="auth-state">
        <p role="alert">{errorMessage}</p>
        <button
          className="button button-primary"
          type="button"
          onClick={() => {
            setErrorMessage('')
            setSessionState('checking')
            setRetryKey((current) => current + 1)
          }}
        >
          Coba lagi
        </button>
      </main>
    )
  }
  return <Outlet />
}
