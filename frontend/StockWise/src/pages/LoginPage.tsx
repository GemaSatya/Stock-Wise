import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ApiError, apiRequest, isRecord } from '../lib/api-client'

function getRedirectPath(state: unknown) {
  if (!isRecord(state) || !isRecord(state.from)) return '/dashboard'
  const { pathname, search, hash } = state.from
  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname === '/' ||
    pathname === '/login'
  ) {
    return '/dashboard'
  }
  const safeSearch = typeof search === 'string' && search.startsWith('?') ? search : ''
  const safeHash = typeof hash === 'string' && hash.startsWith('#') ? hash : ''
  return `${pathname}${safeSearch}${safeHash}`
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)
  const [setupMode, setSetupMode] = useState(false)
  const [setupStatusMessage, setSetupStatusMessage] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const redirectPath = getRedirectPath(location.state)

  useEffect(() => {
    let active = true

    async function checkSetupStatus() {
      try {
        await apiRequest('/api/v1/auth/me')
        if (active) navigate(redirectPath, { replace: true })
        return
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) {
          if (active) {
            setSetupStatusMessage(
              error instanceof Error ? error.message : 'Gagal memeriksa sesi.',
            )
          }
          return
        }
      }

      try {
        const result = await apiRequest('/api/v1/auth/setup')
        if (!isRecord(result) || typeof result.setup_required !== 'boolean') {
          throw new Error('Server mengirim status setup yang tidak valid.')
        }
        if (active) {
          setSetupRequired(result.setup_required)
        }
      } catch (error) {
        if (active) {
          setSetupStatusMessage(
            error instanceof Error
              ? error.message
              : 'Gagal memeriksa status setup akun.',
          )
        }
      }
    }

    void checkSetupStatus()
    return () => {
      active = false
    }
  }, [navigate, redirectPath])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    try {
      if (setupMode) {
        await apiRequest('/api/v1/auth/setup', {
          method: 'POST',
          body: JSON.stringify({
            store_name: String(formData.get('store_name') ?? ''),
            name: String(formData.get('name') ?? ''),
            email: String(formData.get('email') ?? ''),
            password: String(formData.get('password') ?? ''),
          }),
        })
        setSetupRequired(false)
        setSetupMode(false)
        setMessage('Akun Owner berhasil dibuat. Silakan masuk dengan email dan kata sandi tersebut.')
      } else {
        await apiRequest('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: String(formData.get('email') ?? ''),
            password: String(formData.get('password') ?? ''),
          }),
        })
        navigate(redirectPath, { replace: true })
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Permintaan gagal. Coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card-wrap">
        <header className="login-brand">
          <span className="login-brand-mark material-symbols-outlined">
            inventory_2
          </span>
          <h1>StockWise</h1>
          <p>Masuk untuk mengelola produk, stok, dan kasir toko Anda.</p>
        </header>

        <section className="login-card" aria-label="Formulir masuk">
          <form onSubmit={handleSubmit}>
            {setupMode && (
              <>
                <label className="field">
                  <span>Nama toko</span>
                  <input
                    type="text"
                    name="store_name"
                    autoComplete="organization"
                    placeholder="Nama toko Anda"
                    maxLength={150}
                    required
                  />
                </label>
                <label className="field">
                  <span>Nama Owner</span>
                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    placeholder="Nama lengkap"
                    maxLength={150}
                    required
                  />
                </label>
              </>
            )}
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="nama@tokoberkah.id"
                maxLength={254}
                required
              />
            </label>
            <label className="field">
              <span>Kata sandi</span>
              <span className="password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={setupMode ? 'new-password' : 'current-password'}
                  placeholder={setupMode ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                  minLength={setupMode ? 8 : undefined}
                  maxLength={72}
                  required
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  onClick={() => setShowPassword((show) => !show)}
                >
                  <span className="material-symbols-outlined">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </span>
            </label>
            <button
              className="button button-primary login-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? 'Memproses...'
                : setupMode
                  ? 'Buat akun Owner'
                  : 'Masuk ke toko'}
              {!isSubmitting && (
                <span className="material-symbols-outlined">
                  {setupMode ? 'person_add' : 'arrow_forward'}
                </span>
              )}
            </button>
            {message && <p className="form-message" role="alert">{message}</p>}
          </form>

          {setupStatusMessage && (
            <p className="form-message" role="alert">{setupStatusMessage}</p>
          )}
          {setupRequired && (
            <button
              className="setup-toggle"
              type="button"
              onClick={() => {
                setSetupMode((current) => !current)
                setMessage('')
              }}
            >
              {setupMode ? 'Kembali ke halaman masuk' : 'Belum ada akun? Buat Owner pertama'}
            </button>
          )}

          <div className="login-help">
            <span className="material-symbols-outlined">verified_user</span>
            <p>
              {setupMode
                ? 'Pembuatan akun Owner hanya tersedia sekali, sebelum akun pertama dibuat.'
                : 'Akses Owner dan Staff dikelola oleh pemilik toko. Hubungi pemilik toko jika akun Anda belum aktif atau lupa kata sandi.'}
            </p>
          </div>
        </section>
        <footer className="login-footer">
          StockWise <span>·</span> Sistem Inventaris &amp; Kasir UMKM
        </footer>
      </section>
    </main>
  )
}
