import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { formatRupiah } from '../lib/formatters'
import { listSales } from '../services/sales'
import type { SaleFilters, SaleSummary } from '../types/sale'

const pageSize = 20
const emptyFilters: SaleFilters = {
  q: '',
  status: '',
  from: '',
  to: '',
  page: 1,
  page_size: pageSize,
}

function formatDateTime(value: string) {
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

export default function SalesHistoryPage() {
  const [filters, setFilters] = useState<SaleFilters>(emptyFilters)
  const [draft, setDraft] = useState<SaleFilters>(emptyFilters)
  const [sales, setSales] = useState<SaleSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void listSales(filters, controller.signal)
      .then((result) => {
        setSales(result.sales)
        setTotal(result.total)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === 'AbortError') return
        setError(getErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [filters, reloadKey])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.from && draft.to && draft.to < draft.from) {
      setError('Tanggal akhir tidak boleh lebih awal dari tanggal awal.')
      return
    }
    setLoading(true)
    setError('')
    setFilters({
      ...draft,
      q: draft.q.trim(),
      page: 1,
      page_size: pageSize,
    })
  }

  function resetFilters() {
    setLoading(true)
    setError('')
    setDraft(emptyFilters)
    setFilters(emptyFilters)
  }

  function goToPage(page: number) {
    setLoading(true)
    setError('')
    setFilters({ ...filters, page })
  }

  const firstItem = total === 0 ? 0 : (filters.page - 1) * pageSize + 1
  const lastItem = Math.min(filters.page * pageSize, total)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">AKTIVITAS TRANSAKSI</p>
          <h1>Riwayat Penjualan</h1>
          <p className="page-description">
            Telusuri transaksi berdasarkan nomor invoice, status, atau rentang tanggal untuk melihat detail item dan status.
          </p>
        </div>
        <Link className="button button-primary" to="/sales">
          <span className="material-symbols-outlined">point_of_sale</span>
          Buka kasir
        </Link>
      </div>

      <section className="panel data-panel">
        <form className="history-filters" onSubmit={applyFilters}>
          <label className="search-field">
            <span className="material-symbols-outlined">search</span>
            <input
              value={draft.q}
              onChange={(event) => setDraft({ ...draft, q: event.target.value })}
              placeholder="Cari nomor invoice (contoh: INV-20261215)..."
              aria-label="Cari nomor invoice"
              maxLength={100}
            />
          </label>
          <label className="field compact-field">
            <span>Dari tanggal</span>
            <input
              type="date"
              value={draft.from}
              onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            />
          </label>
          <label className="field compact-field">
            <span>Sampai tanggal</span>
            <input
              type="date"
              value={draft.to}
              onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            />
          </label>
          <label className="select-control">
            <span className="material-symbols-outlined">filter_list</span>
            <select
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as SaleFilters['status'] })}
              aria-label="Filter status"
            >
              <option value="">Semua status</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
            <span className="material-symbols-outlined">expand_more</span>
          </label>
          <button className="button button-muted" type="submit" disabled={loading}>
            <span className="material-symbols-outlined">filter_alt</span>
            Filter
          </button>
          <button className="button button-muted" type="button" disabled={loading} onClick={resetFilters}>
            Reset
          </button>
        </form>

        <div className="history-summary">
          <span><strong>{total}</strong> transaksi ditemukan</span>
          <span>Menampilkan {firstItem}–{lastItem} dari {total} transaksi</span>
        </div>

        {error && (
          <div className="inline-notice" role="alert">
            {error}{' '}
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
          </div>
        )}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>No. Invoice</th>
                <th>Waktu</th>
                <th>Staff</th>
                <th>Metode</th>
                <th>Status</th>
                <th className="align-right">Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!loading && sales.map((sale) => {
                const completed = sale.status === 'completed'
                return (
                  <tr key={sale.id}>
                    <td><Link className="mono-link" to={`/sales/${sale.id}`}>{sale.invoice_number}</Link></td>
                    <td>{formatDateTime(sale.created_at)}</td>
                    <td>{sale.cashier_name}</td>
                    <td>
                      <span className="payment-method">
                        <span className="material-symbols-outlined">
                          {sale.payment_method === 'qris' ? 'qr_code_2' : 'payments'}
                        </span>
                        {sale.payment_method === 'qris' ? 'QRIS' : 'Cash'}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill ${completed ? 'status-success' : 'status-danger'}`}>
                        <span className="material-symbols-outlined">
                          {completed ? 'check_circle' : 'cancel'}
                        </span>
                        {completed ? 'Selesai' : 'Dibatalkan'}
                      </span>
                    </td>
                    <td className="align-right money-cell">{formatRupiah(sale.total_amount)}</td>
                    <td>
                      <Link
                        className="icon-button row-action"
                        to={`/sales/${sale.id}`}
                        aria-label={`Lihat ${sale.invoice_number}`}
                      >
                        <span className="material-symbols-outlined">arrow_forward</span>
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {loading && <div className="empty-state" role="status">Memuat riwayat penjualan...</div>}
          {!loading && !error && sales.length === 0 && (
            <div className="empty-state">
              <span className="material-symbols-outlined">receipt_long</span>
              <strong>Transaksi tidak ditemukan</strong>
              <span>Ubah pencarian, rentang tanggal, atau filter status.</span>
            </div>
          )}
        </div>

        <footer className="table-footer">
          <span>Menampilkan {firstItem}–{lastItem} dari {total} transaksi</span>
          <div className="pagination">
            <button type="button" disabled={filters.page <= 1 || loading} onClick={() => goToPage(filters.page - 1)}>
              Sebelumnya
            </button>
            <span className="page-number active-page">{filters.page} / {pageCount}</span>
            <button type="button" disabled={filters.page >= pageCount || loading} onClick={() => goToPage(filters.page + 1)}>
              Berikutnya <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </footer>
      </section>
    </>
  )
}
