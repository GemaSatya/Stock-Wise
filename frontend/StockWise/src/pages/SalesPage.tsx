import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../lib/api-client'
import { formatRupiah } from '../lib/formatters'
import { listProducts } from '../services/products'
import { createSale } from '../services/sales'
import type { Product } from '../types/product'
import type { PaymentMethod, Sale } from '../types/sale'

const productTones = ['product-teal', 'product-blue', 'product-sage', 'product-sand']

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Terjadi kesalahan. Silakan coba lagi.'
}

function formatDateTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function productTone(product: Product) {
  const seed = `${product.id}${product.category}`
  let total = 0
  for (let index = 0; index < seed.length; index += 1) {
    total = (total + seed.charCodeAt(index)) % productTones.length
  }
  return productTones[total]
}

function productIcon(product: Product) {
  const category = product.category.toLowerCase()
  if (category.includes('hijab')) return 'checkroom'
  if (category.includes('atasan')) return 'apparel'
  return 'inventory_2'
}

export default function SalesPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [knownProducts, setKnownProducts] = useState<Record<string, Product>>({})
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [cart, setCart] = useState<Record<string, number>>({})
  const [payment, setPayment] = useState<PaymentMethod>('cash')
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [completedSale, setCompletedSale] = useState<Sale | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    void listProducts(
      {
        q: query.trim(),
        category,
        stock_status: '',
        page: 1,
        page_size: 100,
      },
      controller.signal,
    )
      .then((result) => {
        setProducts(result.products)
        setCategories(result.categories)
        setKnownProducts((current) => {
          const next = { ...current }
          for (const product of result.products) {
            next[product.id] = product
          }
          return next
        })
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === 'AbortError') return
        setProductsError(getErrorMessage(loadError))
      })
      .finally(() => {
        if (!controller.signal.aborted) setProductsLoading(false)
      })

    return () => controller.abort()
  }, [category, query, reloadKey])

  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, quantity]) => ({
          productId,
          quantity,
          product: knownProducts[productId],
        }))
        .filter((item): item is { productId: string; quantity: number; product: Product } =>
          Boolean(item.product) && item.quantity > 0,
        ),
    [cart, knownProducts],
  )

  const totalQuantity = cartItems.reduce((sum, item) => sum + item.quantity, 0)
  const estimatedTotal = cartItems.reduce(
    (sum, item) => sum + item.product.selling_price * item.quantity,
    0,
  )

  function changeQuantity(productId: string, amount: number) {
    if (submitting) return
    setCart((current) => {
      const product = knownProducts[productId]
      const currentQuantity = current[productId] ?? 0
      const nextQuantity = Math.min(
        Math.max(currentQuantity + amount, 0),
        product?.stock_qty ?? 0,
      )
      const updated = { ...current }
      if (nextQuantity <= 0) {
        delete updated[productId]
      } else {
        updated[productId] = nextQuantity
      }
      return updated
    })
    setCompletedSale(null)
    setConfirming(false)
    setSubmitError('')
  }

  function openConfirmation() {
    if (!cartItems.length || submitting) return
    setSubmitError('')
    setConfirming(true)
  }

  async function submitSale() {
    if (submitting || !cartItems.length) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const sale = await createSale({
        payment_method: payment,
        items: Object.entries(cart).map(([product_id, quantity]) => ({
          product_id,
          quantity,
        })),
      })
      setCompletedSale(sale)
      setCart({})
      setConfirming(false)
      setProductsLoading(true)
      setProductsError('')
      setReloadKey((current) => current + 1)
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'NETWORK_ERROR') {
        setSubmitError(
          'Koneksi terputus atau waktu habis. Status transaksi belum pasti; periksa Riwayat Penjualan sebelum mengirim ulang agar tidak terjadi transaksi ganda.',
        )
      } else {
        setSubmitError(getErrorMessage(error))
        if (error instanceof ApiError && (error.code === 'INSUFFICIENT_STOCK' || error.code === 'NOT_FOUND')) {
          setProductsLoading(true)
          setProductsError('')
          setReloadKey((current) => current + 1)
        }
      }
      setConfirming(false)
    } finally {
      setSubmitting(false)
    }
  }

  const today = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date())

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TRANSAKSI BARU</p>
          <h1>Kasir / POS</h1>
          <p className="page-description">
            Pilih produk, atur jumlah, dan konfirmasi pembayaran. Harga dan total final dihitung oleh server dari data produk terbaru.
          </p>
        </div>
        <div className="register-status">
          <span className="live-dot" />
          Kasir aktif <span className="register-divider">·</span> {today}
        </div>
      </div>

      {completedSale && (
        <section className="panel sale-success-panel" role="status">
          <div className="sale-success-heading">
            <div className="panel-title-icon">
              <span className="material-symbols-outlined sale-success-icon">check_circle</span>
              <div>
                <p className="eyebrow">TRANSAKSI BERHASIL</p>
                <h2>Invoice {completedSale.invoice_number}</h2>
                <p>
                  {formatDateTime(completedSale.created_at)} · {completedSale.payment_method === 'qris' ? 'QRIS' : 'Cash'} · Total final dari server <strong>{formatRupiah(completedSale.total_amount)}</strong>
                </p>
              </div>
            </div>
            <button
              className="button button-muted"
              type="button"
              onClick={() => setCompletedSale(null)}
            >
              Tutup struk
            </button>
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
                {completedSale.items.map((item) => (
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
                  <td className="align-right total-money">{formatRupiah(completedSale.total_amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      <div className="pos-layout">
        <section className="panel catalog-panel">
          <div className="catalog-toolbar">
            <label className="search-field">
              <span className="material-symbols-outlined">search</span>
              <input
                value={query}
                onChange={(event) => {
                  setProductsLoading(true)
                  setProductsError('')
                  setQuery(event.target.value)
                }}
                placeholder="Cari nama produk atau SKU..."
                aria-label="Cari nama atau SKU produk"
              />
            </label>
            <label className="select-control">
              <span className="material-symbols-outlined">category</span>
              <select
                value={category}
                onChange={(event) => {
                  setProductsLoading(true)
                  setProductsError('')
                  setCategory(event.target.value)
                }}
                aria-label="Filter kategori"
              >
                <option value="">Semua kategori</option>
                {categories.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
              <span className="material-symbols-outlined">expand_more</span>
            </label>
          </div>
          <div className="catalog-meta">
            <strong>Pilih produk</strong>
            <span>{productsLoading ? 'Memuat produk...' : `${products.length} produk tersedia`}</span>
          </div>
          {productsError && (
            <div className="inline-notice" role="alert">
              {productsError}{' '}
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setProductsLoading(true)
                  setProductsError('')
                  setReloadKey((current) => current + 1)
                }}
              >
                Coba lagi
              </button>
            </div>
          )}
          <div className="product-grid">
            {!productsLoading && products.map((product) => {
              const quantityInCart = cart[product.id] ?? 0
              const unavailable = product.stock_qty === 0 || quantityInCart >= product.stock_qty
              return (
                <article className={`product-card${product.stock_qty === 0 ? ' product-unavailable' : ''}`} key={product.id}>
                  <div className={`product-art ${productTone(product)}`}>
                    <span className="material-symbols-outlined">{productIcon(product)}</span>
                    <span className="product-category">{product.category}</span>
                  </div>
                  <div className="product-card-body">
                    <span className="mono-text">{product.sku}</span>
                    <h2>{product.name}</h2>
                    <div className="product-card-bottom">
                      <div>
                        <strong>{formatRupiah(product.selling_price)}</strong>
                        <small>
                          {product.stock_qty > 0 ? `Stok ${product.stock_qty}` : 'Stok habis'}
                          {quantityInCart > 0 ? ` · ${quantityInCart} di keranjang` : ''}
                        </small>
                      </div>
                      <button
                        className="add-product-button"
                        type="button"
                        disabled={unavailable || submitting}
                        onClick={() => changeQuantity(product.id, 1)}
                        aria-label={`Tambah ${product.name} ke keranjang`}
                      >
                        <span className="material-symbols-outlined">
                          {product.stock_qty === 0 ? 'block' : unavailable ? 'check' : 'add'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
          {productsLoading && (
            <div className="empty-state" role="status">
              <span className="material-symbols-outlined">progress_activity</span>
              <strong>Memuat produk...</strong>
            </div>
          )}
          {!productsLoading && !productsError && products.length === 0 && (
            <div className="empty-state">
              <span className="material-symbols-outlined">search_off</span>
              <strong>Produk tidak ditemukan</strong>
              <span>Ubah pencarian atau filter kategori.</span>
            </div>
          )}
        </section>

        <aside className="panel cart-panel">
          <div className="cart-heading">
            <div>
              <span className="cart-heading-icon material-symbols-outlined">shopping_basket</span>
              <h2>Keranjang belanja</h2>
            </div>
            <span className="cart-item-count">{totalQuantity} item</span>
          </div>

          {cartItems.length ? (
            <div className="cart-items">
              {cartItems.map((item) => (
                <div className="cart-item" key={item.productId}>
                  <span className={`cart-item-thumb ${productTone(item.product)}`}>
                    <span className="material-symbols-outlined">{productIcon(item.product)}</span>
                  </span>
                  <div className="cart-item-info">
                    <strong>{item.product.name}</strong>
                    <small>
                      {formatRupiah(item.product.selling_price)} <span>×</span> {item.quantity}
                    </small>
                    <b>{formatRupiah(item.product.selling_price * item.quantity)}</b>
                  </div>
                  <div className="quantity-control">
                    <button
                      type="button"
                      aria-label={`Kurangi ${item.product.name}`}
                      disabled={submitting}
                      onClick={() => changeQuantity(item.productId, -1)}
                    >
                      <span className="material-symbols-outlined">remove</span>
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Tambah ${item.product.name}`}
                      disabled={submitting || item.quantity >= item.product.stock_qty}
                      onClick={() => changeQuantity(item.productId, 1)}
                    >
                      <span className="material-symbols-outlined">add</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="cart-empty">
              <span className="material-symbols-outlined">shopping_cart</span>
              <strong>Keranjang masih kosong</strong>
              <span>Pilih produk untuk memulai transaksi.</span>
            </div>
          )}

          <div className="cart-totals">
            <div>
              <span>Subtotal estimasi</span>
              <strong>{formatRupiah(estimatedTotal)}</strong>
            </div>
            <div>
              <span>Diskon</span>
              <strong>{formatRupiah(0)}</strong>
            </div>
            <div className="total-line">
              <span>Total (dihitung server)</span>
              <strong>{formatRupiah(estimatedTotal)}</strong>
            </div>
          </div>

          <fieldset className="payment-options">
            <legend>Metode pembayaran</legend>
            <label className={payment === 'cash' ? 'payment-option selected' : 'payment-option'}>
              <input
                type="radio"
                name="payment_method"
                value="cash"
                checked={payment === 'cash'}
                disabled={submitting}
                onChange={() => setPayment('cash')}
              />
              <span className="material-symbols-outlined">payments</span>
              <span>Cash</span>
            </label>
            <label className={payment === 'qris' ? 'payment-option selected' : 'payment-option'}>
              <input
                type="radio"
                name="payment_method"
                value="qris"
                checked={payment === 'qris'}
                disabled={submitting}
                onChange={() => setPayment('qris')}
              />
              <span className="material-symbols-outlined">qr_code_2</span>
              <span>QRIS</span>
            </label>
          </fieldset>
          <p className="payment-note">
            <span className="material-symbols-outlined">info</span>
            Metode dicatat untuk laporan kasir; pembayaran QRIS diverifikasi manual oleh kasir.
          </p>

          {submitError && <p className="inline-notice" role="alert">{submitError}</p>}

          {confirming ? (
            <div className="sale-confirm-box">
              <strong>Konfirmasi transaksi</strong>
              <p>
                {totalQuantity} item dari {cartItems.length} produk dengan metode {payment === 'qris' ? 'QRIS' : 'Cash'}.
                Total akhir akan dihitung ulang oleh server dari harga terbaru.
              </p>
              <div className="sale-confirm-actions">
                <button
                  className="button button-muted"
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirming(false)}
                >
                  Batal
                </button>
                <button
                  className="button button-primary"
                  type="button"
                  disabled={submitting || !cartItems.length}
                  onClick={() => void submitSale()}
                >
                  <span className="material-symbols-outlined">
                    {submitting ? 'progress_activity' : 'check'}
                  </span>
                  {submitting ? 'Menyimpan...' : 'Ya, simpan transaksi'}
                </button>
              </div>
            </div>
          ) : (
            <button
              className="button button-primary checkout-button"
              type="button"
              disabled={!cartItems.length || submitting}
              onClick={openConfirmation}
            >
              <span className="material-symbols-outlined">receipt_long</span>
              Konfirmasi &amp; simpan penjualan
            </button>
          )}
          <p className="checkout-hint">
            <span className="material-symbols-outlined">lock</span>
            Keranjang hanya mengirim ID produk dan jumlah; harga dihitung oleh server.
          </p>
        </aside>
      </div>
    </>
  )
}
