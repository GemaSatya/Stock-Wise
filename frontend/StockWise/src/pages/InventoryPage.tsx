import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, apiRequest, isRecord } from '../lib/api-client'
import { listProducts } from '../services/products'
import { adjustStock, listMovements } from '../services/inventory'
import type { MovementFilters, MovementType, StockMovement } from '../services/inventory'
import type { Product } from '../types/product'

const pageSize = 20

const movementLabels: Record<MovementType, { label: string; icon: string; tone: string }> = {
  opening: { label: 'Stok awal', icon: 'inventory_2', tone: 'movement-in' },
  purchase: { label: 'Barang masuk', icon: 'add_box', tone: 'movement-in' },
  sale: { label: 'Penjualan', icon: 'shopping_bag', tone: 'movement-sale' },
  adjustment: { label: 'Penyesuaian', icon: 'tune', tone: 'movement-adjust' },
  sale_cancel: { label: 'Batal jual', icon: 'undo', tone: 'movement-return' },
}

const emptyFilters: MovementFilters = {
  product_id: '',
  movement_type: '',
  from: '',
  to: '',
  page: 1,
  page_size: pageSize,
}

function formatMovementDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function getErrorMessage(error: unknown) {
  return error instanceof ApiError || error instanceof Error
    ? error.message
    : 'Terjadi kesalahan. Silakan coba lagi.'
}

export default function InventoryPage() {
  const [role, setRole] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [total, setTotal] = useState(0)
  const [filters, setFilters] = useState<MovementFilters>(emptyFilters)
  const [filterDraft, setFilterDraft] = useState(emptyFilters)
  const [productId, setProductId] = useState('')
  const [quantityChange, setQuantityChange] = useState('')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [movementError, setMovementError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([
      apiRequest('/api/v1/auth/me', { signal: controller.signal }),
      listProducts({ q: '', category: '', stock_status: '', page: 1, page_size: 100 }, controller.signal),
    ])
      .then(([session, productResult]) => {
        if (!isRecord(session) || !isRecord(session.user) || typeof session.user.role !== 'string') {
          throw new Error('Data sesi pengguna tidak valid.')
        }
        setRole(session.user.role)
        setProducts(productResult.products)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setProductsLoading(false)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void listMovements(filters, controller.signal)
      .then((result) => {
        setMovements(result.movements)
        setTotal(result.total)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setMovementError(getErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [filters, refreshKey])

  async function handleAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(quantityChange)
    if (!productId || !Number.isSafeInteger(amount) || amount === 0 || !reason.trim()) {
      setError('Pilih produk, masukkan perubahan jumlah bilangan bulat yang bukan nol, dan isi alasan.')
      return
    }

    setSaving(true)
    setError('')
    setNotice('')
    try {
      await adjustStock({
        product_id: productId,
        quantity_change: amount,
        reason: reason.trim(),
      })
      const selectedProduct = products.find((product) => product.id === productId)
      setNotice(`Penyesuaian stok${selectedProduct ? ` untuk ${selectedProduct.name}` : ''} berhasil disimpan.`)
      setProductId('')
      setQuantityChange('')
      setReason('')
      setLoading(true)
      setRefreshKey((current) => current + 1)
      const result = await listProducts(
        { q: '', category: '', stock_status: '', page: 1, page_size: 100 },
      )
      setProducts(result.products)
    } catch (saveError: unknown) {
      setError(getErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setMovementError('')
    setFilters({ ...filterDraft, page: 1, page_size: pageSize })
  }

  const firstItem = total === 0 ? 0 : (filters.page - 1) * pageSize + 1
  const lastItem = Math.min(filters.page * pageSize, total)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PERSEDIAAN TOKO</p>
          <h1>Inventaris &amp; Pergerakan Stok</h1>
          <p className="page-description">
            Audit seluruh barang masuk, keluar dari penjualan, pembatalan, dan penyesuaian stok.
          </p>
        </div>
      </div>

      {error && <p className="inline-notice" role="alert">{error}</p>}
      {notice && <p className="inline-notice" role="status">{notice}</p>}

      {role === 'owner' && (
        <section className="panel adjustment-panel">
          <div className="panel-heading">
            <div className="panel-title-icon">
              <span className="material-symbols-outlined">tune</span>
              <div>
                <h2>Catat penyesuaian stok</h2>
                <p>Khusus Owner. Wajib mengisi alasan perubahan dan stok akhir tidak boleh negatif.</p>
              </div>
            </div>
            <span className="owner-tag">
              <span className="material-symbols-outlined">admin_panel_settings</span>
              Khusus Owner
            </span>
          </div>
          <form className="adjustment-form" onSubmit={(event) => void handleAdjustment(event)}>
            <label className="field">
              <span>Produk</span>
              <select
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                required
                disabled={productsLoading || saving}
              >
                <option value="" disabled>{productsLoading ? 'Memuat produk...' : 'Pilih produk'}</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} · {product.sku} · stok {product.stock_qty}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Perubahan jumlah (+/-)</span>
              <input
                type="number"
                step="1"
                placeholder="Contoh: 20 atau -2"
                value={quantityChange}
                onChange={(event) => setQuantityChange(event.target.value)}
                required
                disabled={saving}
              />
            </label>
            <label className="field reason-field">
              <span>Alasan penyesuaian (wajib)</span>
              <input
                maxLength={255}
                placeholder="Restok supplier / selisih opname"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
                disabled={saving}
              />
            </label>
            <button className="button button-primary" type="submit" disabled={saving || productsLoading}>
              <span className="material-symbols-outlined">save</span>
              {saving ? 'Menyimpan...' : 'Simpan penyesuaian'}
            </button>
          </form>
        </section>
      )}

      <section className="panel data-panel movement-panel">
        <div className="panel-heading">
          <div>
            <h2>Riwayat pergerakan stok</h2>
            <p>Setiap perubahan stok tercatat untuk kebutuhan audit.</p>
          </div>
        </div>
        <form className="filter-toolbar movement-filters" onSubmit={applyFilters}>
          <label className="field compact-field">
            <span>Dari tanggal</span>
            <input
              type="date"
              value={filterDraft.from}
              onChange={(event) => setFilterDraft({ ...filterDraft, from: event.target.value })}
            />
          </label>
          <label className="field compact-field">
            <span>Sampai tanggal</span>
            <input
              type="date"
              value={filterDraft.to}
              onChange={(event) => setFilterDraft({ ...filterDraft, to: event.target.value })}
            />
          </label>
          <label className="field compact-field">
            <span>Produk</span>
            <select
              value={filterDraft.product_id}
              onChange={(event) => setFilterDraft({ ...filterDraft, product_id: event.target.value })}
            >
              <option value="">Semua produk</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>
              ))}
            </select>
          </label>
          <label className="field compact-field">
            <span>Tipe pergerakan</span>
            <select
              value={filterDraft.movement_type}
              onChange={(event) => setFilterDraft({ ...filterDraft, movement_type: event.target.value })}
            >
              <option value="">Semua tipe</option>
              {Object.entries(movementLabels).map(([type, value]) => (
                <option key={type} value={type}>{value.label}</option>
              ))}
            </select>
          </label>
          <button className="button button-muted" type="submit">
            <span className="material-symbols-outlined">filter_alt</span>
            Terapkan
          </button>
        </form>
        {movementError && <p className="inline-notice" role="alert">{movementError}</p>}
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>Waktu</th><th>Produk</th><th>Tipe</th><th>Perubahan</th><th>Alasan / Referensi</th><th>Pelaku</th></tr>
            </thead>
            <tbody>
              {!loading && movements.map((movement) => {
                const display = movementLabels[movement.movement_type]
                const change = movement.quantity_change > 0
                  ? `+${movement.quantity_change}`
                  : String(movement.quantity_change)
                return (
                  <tr key={movement.id}>
                    <td>{formatMovementDate(movement.created_at)}</td>
                    <td><strong className="table-primary">{movement.product_name}</strong><br />{movement.sku}</td>
                    <td>
                      <span className={`movement-type ${display.tone}`}>
                        <span className="material-symbols-outlined">{display.icon}</span>
                        {display.label}
                      </span>
                    </td>
                    <td className={`movement-change ${movement.quantity_change > 0 ? 'positive-change' : 'negative-change'}`}>
                      {change}
                    </td>
                    <td>{movement.reason || movement.reference_id || '—'}</td>
                    <td>{movement.actor_name}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {loading && <div className="empty-state" role="status">Memuat riwayat pergerakan stok...</div>}
          {!loading && !movementError && movements.length === 0 && (
            <div className="empty-state">
              <span className="material-symbols-outlined">inventory_2</span>
              <strong>Belum ada pergerakan stok</strong>
              <span>Perubahan stok akan muncul di sini setelah dicatat.</span>
            </div>
          )}
        </div>
        <footer className="table-footer">
          <span>Menampilkan {firstItem}–{lastItem} dari {total} pergerakan</span>
          <div className="pagination">
            <button
              type="button"
              disabled={filters.page <= 1 || loading}
              onClick={() => {
                setLoading(true)
                setFilters({ ...filters, page: filters.page - 1 })
              }}
            >
              Sebelumnya
            </button>
            <span className="page-number active-page">{filters.page} / {pageCount}</span>
            <button
              type="button"
              disabled={filters.page >= pageCount || loading}
              onClick={() => {
                setLoading(true)
                setFilters({ ...filters, page: filters.page + 1 })
              }}
            >
              Berikutnya
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </footer>
      </section>
    </>
  )
}
