import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { apiRequest, isRecord } from '../lib/api-client'
import { formatRupiah } from '../lib/formatters'
import {
  archiveProduct,
  createProduct,
  listProducts,
  updateProduct,
} from '../services/products'
import type {
  Product,
  ProductInput,
  ProductListResponse,
  ProductUpdate,
  StockStatus,
} from '../types/product'

type ProductDraft = {
  sku: string
  name: string
  category: string
  cost_price: string
  selling_price: string
  stock_qty: string
  min_stock: string
}

const emptyDraft: ProductDraft = {
  sku: '',
  name: '',
  category: '',
  cost_price: '0',
  selling_price: '0',
  stock_qty: '0',
  min_stock: '0',
}

function stockStatus(product: Product) {
  if (product.stock_qty === 0) {
    return { text: 'Stok habis', className: 'status-danger', icon: 'error' }
  }
  if (product.stock_qty <= product.min_stock) {
    return { text: 'Stok rendah', className: 'status-warning', icon: 'warning' }
  }
  return { text: 'Aman', className: 'status-success', icon: 'check_circle' }
}

function numberField(value: string) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

export default function ProductsPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState<StockStatus>('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [data, setData] = useState<ProductListResponse>({
    products: [],
    categories: [],
    page: 1,
    page_size: 20,
    total: 0,
  })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [canManage, setCanManage] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft)

  useEffect(() => {
    const controller = new AbortController()

    void Promise.all([
      listProducts({
        q: query.trim(),
        category,
        stock_status: status,
        page,
        page_size: 20,
      }, controller.signal),
      apiRequest('/api/v1/auth/me', { signal: controller.signal }),
    ])
      .then(([products, currentUser]) => {
        if (
          !isRecord(currentUser) ||
          !isRecord(currentUser.user) ||
          (currentUser.user.role !== 'owner' && currentUser.user.role !== 'staff')
        ) {
          throw new Error('Data sesi pengguna tidak valid.')
        }
        setData(products)
        setError('')
        setCanManage(currentUser.user.role === 'owner')
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setCanManage(false)
          setError(loadError instanceof Error ? loadError.message : 'Gagal memuat produk.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [category, page, query, reloadKey, status])

  function startCreate() {
    setEditingProduct(null)
    setDraft(emptyDraft)
    setNotice('')
    setError('')
    setShowForm(true)
  }

  function startEdit(product: Product) {
    setEditingProduct(product)
    setDraft({
      sku: product.sku,
      name: product.name,
      category: product.category,
      cost_price: String(product.cost_price),
      selling_price: String(product.selling_price),
      stock_qty: String(product.stock_qty),
      min_stock: String(product.min_stock),
    })
    setNotice('')
    setError('')
    setShowForm(true)
  }

  function closeForm() {
    setShowForm(false)
    setEditingProduct(null)
    setDraft(emptyDraft)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')

    const costPrice = numberField(draft.cost_price)
    const sellingPrice = numberField(draft.selling_price)
    const minStock = numberField(draft.min_stock)
    const stockQty = numberField(draft.stock_qty)
    if (
      costPrice === null ||
      sellingPrice === null ||
      minStock === null ||
      (!editingProduct && stockQty === null)
    ) {
      setError('Harga dan jumlah stok harus berupa bilangan bulat nonnegatif.')
      return
    }

    setIsSaving(true)
    try {
      if (editingProduct) {
        const changes: ProductUpdate = {
          sku: draft.sku,
          name: draft.name,
          category: draft.category,
          cost_price: costPrice,
          selling_price: sellingPrice,
          min_stock: minStock,
        }
        await updateProduct(editingProduct.id, changes)
        setNotice(`Produk ${draft.name.trim()} berhasil diperbarui.`)
      } else {
        const product: ProductInput = {
          sku: draft.sku,
          name: draft.name,
          category: draft.category,
          cost_price: costPrice,
          selling_price: sellingPrice,
          stock_qty: stockQty ?? 0,
          min_stock: minStock,
        }
        await createProduct(product)
        setNotice(`Produk ${draft.name.trim()} berhasil ditambahkan.`)
      }
      closeForm()
      setIsLoading(true)
      setPage(1)
      setReloadKey((current) => current + 1)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Gagal menyimpan produk.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleArchive(product: Product) {
    if (!window.confirm(`Arsipkan produk "${product.name}"?`)) return

    setError('')
    setNotice('')
    try {
      await archiveProduct(product.id)
      setNotice(`Produk ${product.name} berhasil diarsipkan.`)
      setIsLoading(true)
      setPage(1)
      setReloadKey((current) => current + 1)
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : 'Gagal mengarsipkan produk.')
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.page_size))

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">KATALOG TOKO</p>
          <h1>Produk</h1>
          <p className="page-description">
            Kelola SKU, kategori, harga, stok awal, dan batas stok minimum.
          </p>
        </div>
        {canManage && (
          <button className="button button-primary" type="button" onClick={startCreate}>
            <span className="material-symbols-outlined">add</span>
            Tambah produk
          </button>
        )}
      </div>

      {error && (
        <div className="inline-notice product-feedback" role="alert">
          <span>{error}</span>
          <button
            className="button button-outline"
            type="button"
            onClick={() => {
              setIsLoading(true)
              setReloadKey((current) => current + 1)
            }}
          >
            Coba lagi
          </button>
        </div>
      )}
      {notice && <p className="inline-notice" role="status">{notice}</p>}

      {showForm && (
        <section className="panel product-editor">
          <div className="panel-heading">
            <div>
              <h2>{editingProduct ? 'Edit produk' : 'Tambah produk'}</h2>
              <p>
                {editingProduct
                  ? 'Perubahan stok dilakukan melalui fitur inventaris.'
                  : 'Jika stok awal diisi, sistem mencatat pergerakan pembukaan stok.'}
              </p>
            </div>
          </div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>SKU</span>
              <input
                value={draft.sku}
                onChange={(event) => setDraft({ ...draft, sku: event.target.value })}
                maxLength={100}
                required
              />
            </label>
            <label className="field">
              <span>Nama produk</span>
              <input
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                maxLength={200}
                required
              />
            </label>
            <label className="field">
              <span>Kategori</span>
              <input
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                maxLength={100}
                required
              />
            </label>
            <label className="field">
              <span>Harga modal (Rp)</span>
              <input
                type="number"
                min={0}
                max={Number.MAX_SAFE_INTEGER}
                step={1}
                value={draft.cost_price}
                onChange={(event) => setDraft({ ...draft, cost_price: event.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Harga jual (Rp)</span>
              <input
                type="number"
                min={0}
                max={Number.MAX_SAFE_INTEGER}
                step={1}
                value={draft.selling_price}
                onChange={(event) => setDraft({ ...draft, selling_price: event.target.value })}
                required
              />
            </label>
            {!editingProduct && (
              <label className="field">
                <span>Stok awal</span>
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  step={1}
                  value={draft.stock_qty}
                  onChange={(event) => setDraft({ ...draft, stock_qty: event.target.value })}
                  required
                />
              </label>
            )}
            <label className="field">
              <span>Batas stok minimum</span>
              <input
                type="number"
                min={0}
                max={2147483647}
                step={1}
                value={draft.min_stock}
                onChange={(event) => setDraft({ ...draft, min_stock: event.target.value })}
                required
              />
            </label>
            <div className="product-form-actions">
              <button className="button button-outline" type="button" onClick={closeForm}>
                Batal
              </button>
              <button className="button button-primary" type="submit" disabled={isSaving}>
                {isSaving ? 'Menyimpan...' : editingProduct ? 'Simpan perubahan' : 'Simpan produk'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel data-panel">
        <div className="filter-toolbar">
          <label className="search-field">
            <span className="material-symbols-outlined">search</span>
            <input
              value={query}
              onChange={(event) => {
                setIsLoading(true)
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="Cari SKU, nama, atau kategori..."
              aria-label="Cari produk"
            />
            {query && (
              <button
                className="clear-search"
                type="button"
                onClick={() => {
                  setIsLoading(true)
                  setQuery('')
                  setPage(1)
                }}
                aria-label="Hapus pencarian"
              >
                ×
              </button>
            )}
          </label>
          <label className="select-control">
            <span className="material-symbols-outlined">category</span>
            <select
              value={category}
              onChange={(event) => {
                setIsLoading(true)
                setCategory(event.target.value)
                setPage(1)
              }}
              aria-label="Filter kategori"
            >
              <option value="">Semua kategori</option>
              {data.categories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <span className="material-symbols-outlined">expand_more</span>
          </label>
          <label className="select-control">
            <span className="material-symbols-outlined">filter_list</span>
            <select
              value={status}
              onChange={(event) => {
                const nextStatus = event.target.value
                if (
                  nextStatus === '' ||
                  nextStatus === 'out_of_stock' ||
                  nextStatus === 'low_stock' ||
                  nextStatus === 'healthy'
                ) {
                  setIsLoading(true)
                  setStatus(nextStatus)
                }
                setPage(1)
              }}
              aria-label="Filter status stok"
            >
              <option value="">Semua status</option>
              <option value="low_stock">Stok rendah</option>
              <option value="out_of_stock">Stok habis</option>
              <option value="healthy">Aman</option>
            </select>
            <span className="material-symbols-outlined">expand_more</span>
          </label>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Produk &amp; Kategori</th>
                <th className="align-right">Harga Modal</th>
                <th className="align-right">Harga Jual</th>
                <th>Stok / Min</th>
                <th>Status</th>
                {canManage && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={canManage ? 7 : 6}>Memuat produk...</td></tr>
              ) : data.products.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6}>
                    {data.total === 0 && !query && !category && !status
                      ? 'Belum ada produk di toko ini.'
                      : 'Produk tidak ditemukan untuk pencarian atau filter ini.'}
                  </td>
                </tr>
              ) : data.products.map((item) => {
                const stock = stockStatus(item)
                return (
                  <tr key={item.id}>
                    <td className="mono-text">{item.sku}</td>
                    <td>
                      <strong className="table-primary">{item.name}</strong>
                      <small className="table-secondary">{item.category}</small>
                    </td>
                    <td className="align-right money-cell">{formatRupiah(item.cost_price)}</td>
                    <td className="align-right money-cell">{formatRupiah(item.selling_price)}</td>
                    <td className="stock-cell">
                      <strong>{item.stock_qty}</strong><span> / {item.min_stock}</span>
                    </td>
                    <td>
                      <span className={`status-pill ${stock.className}`}>
                        <span className="material-symbols-outlined">{stock.icon}</span>
                        {stock.text}
                      </span>
                    </td>
                    {canManage && (
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-button row-action"
                            type="button"
                            aria-label={`Edit ${item.name}`}
                            onClick={() => startEdit(item)}
                          >
                            <span className="material-symbols-outlined">edit</span>
                          </button>
                          <button
                            className="icon-button row-action danger-action"
                            type="button"
                            aria-label={`Arsipkan ${item.name}`}
                            onClick={() => void handleArchive(item)}
                          >
                            <span className="material-symbols-outlined">archive</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <footer className="table-footer">
          <span>
            Menampilkan {data.products.length === 0 ? 0 : (page - 1) * data.page_size + 1}
            –{Math.min(page * data.page_size, data.total)} dari {data.total} produk
          </span>
          <div className="pagination">
            <button type="button" disabled={page <= 1 || isLoading} onClick={() => { setIsLoading(true); setPage((current) => current - 1) }}>
              Sebelumnya
            </button>
            <span className="page-number active-page">{page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages || isLoading} onClick={() => { setIsLoading(true); setPage((current) => current + 1) }}>
              Berikutnya <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </footer>
      </section>
    </>
  )
}
