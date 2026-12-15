import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, apiRequest, isRecord } from '../lib/api-client'
import { formatRupiah } from '../lib/formatters'
import { cancelSale, getSale } from '../services/sales'
import type { Sale } from '../types/sale'

function formatDateTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Terjadi kesalahan. Silakan coba lagi.'
}

export default function SaleDetailPage() {
  const { id = '' } = useParams()
  const [sale, setSale] = useState<Sale | null>(null)
  const [role, setRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [reason, setReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    void Promise.all([
      getSale(id, controller.signal),
      apiRequest('/api/v1/auth/me', { signal: controller.signal }),
    ])
      .then(([saleResult, session]) => {
        if (
          !isRecord(session) ||
          !isRecord(session.user) ||
          (session.user.role !== 'owner' && session.user.role !== 'staff')
        ) {
          throw new Error('Data sesi pengguna tidak valid.')
        }
        setSale(saleResult)
        setRole(session.user.role)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === 'AbortError') return
        setError(getErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [id, reloadKey])

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sale || cancelling) return
    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setCancelError('Alasan pembatalan wajib diisi.')
      return
    }

    setCancelling(true)
    setCancelError('')
    setNotice('')
    try {
      const updated = await cancelSale(sale.id, trimmedReason)
      setSale(updated)
      setReason('')
      setNotice('Transaksi berhasil dibatalkan dan stok produk telah dikembalikan.')
    } catch (cancelFailure: unknown) {
      setCancelError(getErrorMessage(cancelFailure))
      if (cancelFailure instanceof ApiError && cancelFailure.code === 'SALE_ALREADY_CANCELLED') {
        try {
          setSale(await getSale(sale.id))
        } catch {
          // Keep the original error visible if refreshing the latest status also fails.
        }
      }
    } finally {
      setCancelling(false)
    }
  }

  return (
    <>
      <div className="back-link-row">
        <Link className="back-link" to="/sales/history">
          <span className="material-symbols-outlined">arrow_back</span>
          Kembali ke Riwayat Penjualan
        </Link>
      </div>

      {loading && (
        <section className="panel data-panel">
          <div className="empty-state" role="status">
            <span className="material-symbols-outlined">progress_activity</span>
            <strong>Memuat detail transaksi...</strong>
          </div>
        </section>
      )}

      {!loading && error && !sale && (
        <div className="inline-notice" role="alert">
          {error}{' '}
          {id && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setLoading(true)
                setError('')
                setReloadKey((current) => current + 1)
              }}
            >
              Coba lagi
            </button>
          )}
        </div>
      )}

      {!loading && !error && !sale && (
        <div className="inline-notice" role="alert">
          Transaksi tidak ditemukan.
        </div>
      )}

      {sale && (
        <>
          <div className="page-heading detail-page-heading">
            <div>
              <p className="eyebrow">DETAIL TRANSAKSI</p>
              <h1 className="invoice-title">{sale.invoice_number}</h1>
              <p className="page-description">Ringkasan transaksi dan item yang dibeli dengan snapshot harga historis.</p>
            </div>
            <span className={`status-pill ${sale.status === 'completed' ? 'status-success' : 'status-danger'}`}>
              <span className="material-symbols-outlined">
                {sale.status === 'completed' ? 'check_circle' : 'cancel'}
              </span>
              {sale.status === 'completed' ? 'Selesai' : 'Dibatalkan'}
            </span>
          </div>

          <section className="detail-meta-grid">
            <article className="panel detail-meta-card">
              <span className="material-symbols-outlined">calendar_today</span>
              <div>
                <small>Waktu transaksi</small>
                <strong>{formatDateTime(sale.created_at)}</strong>
              </div>
            </article>
            <article className="panel detail-meta-card">
              <span className="material-symbols-outlined">person</span>
              <div>
                <small>Staff kasir</small>
                <strong>{sale.cashier_name}</strong>
              </div>
            </article>
            <article className="panel detail-meta-card">
              <span className="material-symbols-outlined">
                {sale.payment_method === 'qris' ? 'qr_code_2' : 'payments'}
              </span>
              <div>
                <small>Metode pembayaran</small>
                <strong>{sale.payment_method === 'qris' ? 'QRIS' : 'Cash'}</strong>
              </div>
            </article>
            <article className="panel detail-meta-card">
              <span className="material-symbols-outlined">payments</span>
              <div>
                <small>Total transaksi</small>
                <strong>{formatRupiah(sale.total_amount)}</strong>
              </div>
            </article>
          </section>

          <section className="panel data-panel detail-items-panel">
            <div className="panel-heading">
              <div>
                <h2>Item pembelian (harga historis)</h2>
                <p>Nama, harga, dan kuantitas saat transaksi dibuat tidak berubah meskipun produk diedit.</p>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Nama Produk</th>
                    <th className="align-right">Harga Satuan</th>
                    <th className="align-center">Kuantitas</th>
                    <th className="align-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.items.map((item) => (
                    <tr key={item.id}>
                      <td><strong className="table-primary">{item.product_name}</strong></td>
                      <td className="align-right money-cell">{formatRupiah(item.unit_price)}</td>
                      <td className="align-center">{item.quantity}</td>
                      <td className="align-right money-cell">{formatRupiah(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total transaksi</td>
                    <td className="align-right total-money">{formatRupiah(sale.total_amount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {sale.status === 'cancelled' && (
            <section className="detail-meta-grid">
              <article className="panel detail-meta-card">
                <span className="material-symbols-outlined">event_busy</span>
                <div>
                  <small>Waktu pembatalan</small>
                  <strong>{formatDateTime(sale.cancelled_at)}</strong>
                </div>
              </article>
              <article className="panel detail-meta-card">
                <span className="material-symbols-outlined">admin_panel_settings</span>
                <div>
                  <small>Dibatalkan oleh</small>
                  <strong>{sale.cancelled_by_name ?? '—'}</strong>
                </div>
              </article>
              <article className="panel detail-meta-card">
                <span className="material-symbols-outlined">notes</span>
                <div>
                  <small>Alasan pembatalan</small>
                  <strong>{sale.cancellation_reason ?? '—'}</strong>
                </div>
              </article>
            </section>
          )}

          {role === 'owner' && sale.status === 'completed' && (
            <section className="panel cancel-panel">
              <div className="panel-heading">
                <div className="panel-title-icon cancel-title">
                  <span className="material-symbols-outlined">warning</span>
                  <div>
                    <h2>Batalkan transaksi (Khusus Owner)</h2>
                    <p>
                      Pembatalan mengembalikan stok produk satu kali saja dan riwayat transaksi tetap tersimpan untuk audit.
                    </p>
                  </div>
                </div>
              </div>
              <form className="cancel-form" onSubmit={(event) => void handleCancel(event)}>
                <label className="field reason-field">
                  <span>Alasan pembatalan (wajib)</span>
                  <input
                    placeholder="Contoh: Salah input item oleh kasir"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    required
                    maxLength={255}
                    disabled={cancelling}
                  />
                </label>
                <button className="button button-danger" type="submit" disabled={cancelling}>
                  <span className="material-symbols-outlined">
                    {cancelling ? 'progress_activity' : 'block'}
                  </span>
                  {cancelling ? 'Membatalkan...' : 'Batalkan transaksi'}
                </button>
              </form>
              {cancelError && <p className="inline-notice" role="alert">{cancelError}</p>}
              {notice && <p className="inline-notice" role="status">{notice}</p>}
            </section>
          )}

          {notice && sale.status === 'cancelled' && (
            <p className="inline-notice" role="status">{notice}</p>
          )}
        </>
      )}
    </>
  )
}
