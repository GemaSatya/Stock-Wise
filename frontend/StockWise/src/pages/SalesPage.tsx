import { useMemo, useState } from 'react'
import { formatRupiah } from '../lib/formatters'

const catalog = [
  { sku: 'SKU-KPL-004', name: 'Kaos Polos Katun L', category: 'Atasan', price: 65000, stock: 4, color: 'product-teal', icon: 'apparel' },
  { sku: 'SKU-HVP-019', name: 'Hijab Voal Polos Navy', category: 'Hijab', price: 45000, stock: 6, color: 'product-blue', icon: 'checkroom' },
  { sku: 'SKU-GMS-002', name: 'Gamis Linen Sage M', category: 'Gamis', price: 185000, stock: 24, color: 'product-sage', icon: 'apparel' },
  { sku: 'SKU-KFK-012', name: 'Kemeja Flanel Kotak M', category: 'Atasan', price: 135000, stock: 0, color: 'product-sand', icon: 'apparel' },
]

export default function SalesPage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Semua kategori')
  const [cart, setCart] = useState<Record<string, number>>({ 'SKU-KPL-004': 2, 'SKU-HVP-019': 1 })
  const [payment, setPayment] = useState('cash')
  const [notice, setNotice] = useState('')

  const visibleProducts = useMemo(() => catalog.filter((product) =>
    `${product.name} ${product.sku}`.toLowerCase().includes(query.toLowerCase())
    && (category === 'Semua kategori' || product.category === category),
  ), [category, query])
  const cartItems = catalog.filter((product) => cart[product.sku])
  const total = cartItems.reduce((sum, product) => sum + product.price * cart[product.sku], 0)

  function changeQuantity(sku: string, amount: number) {
    setCart((current) => {
      const next = (current[sku] ?? 0) + amount
      const updated = { ...current }
      if (next <= 0) delete updated[sku]
      else updated[sku] = next
      return updated
    })
  }

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">TRANSAKSI BARU</p><h1>Kasir / POS</h1><p className="page-description">Pilih produk, atur jumlah, dan konfirmasi pembayaran. Stok dan total dihitung otomatis oleh sistem.</p></div>
        <div className="register-status"><span className="live-dot" />Kasir aktif <span className="register-divider">·</span> 09 Des 2026</div>
      </div>
      <div className="pos-layout">
        <section className="panel catalog-panel">
          <div className="catalog-toolbar">
            <label className="search-field">
              <span className="material-symbols-outlined">search</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama produk atau SKU..." aria-label="Cari nama atau SKU produk" />
            </label>
            <label className="select-control">
              <span className="material-symbols-outlined">category</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter kategori"><option>Semua kategori</option><option>Atasan</option><option>Hijab</option><option>Gamis</option></select>
              <span className="material-symbols-outlined">expand_more</span>
            </label>
          </div>
          <div className="catalog-meta"><strong>Pilih produk</strong><span>{visibleProducts.length} produk tersedia</span></div>
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <article className={`product-card${product.stock === 0 ? ' product-unavailable' : ''}`} key={product.sku}>
                <div className={`product-art ${product.color}`}><span className="material-symbols-outlined">{product.icon}</span><span className="product-category">{product.category}</span></div>
                <div className="product-card-body">
                  <span className="mono-text">{product.sku}</span><h2>{product.name}</h2>
                  <div className="product-card-bottom"><div><strong>{formatRupiah(product.price)}</strong><small>{product.stock > 0 ? `Stok ${product.stock}` : 'Stok habis'}</small></div>
                    <button className="add-product-button" disabled={product.stock === 0} onClick={() => changeQuantity(product.sku, 1)} aria-label={`Tambah ${product.name} ke keranjang`}><span className="material-symbols-outlined">{product.stock === 0 ? 'block' : 'add'}</span></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {visibleProducts.length === 0 && <div className="empty-state"><span className="material-symbols-outlined">search_off</span><strong>Produk tidak ditemukan</strong></div>}
        </section>

        <aside className="panel cart-panel">
          <div className="cart-heading"><div><span className="cart-heading-icon material-symbols-outlined">shopping_basket</span><h2>Keranjang belanja</h2></div><span className="cart-item-count">{cartItems.reduce((sum, item) => sum + cart[item.sku], 0)} item</span></div>
          {cartItems.length ? <div className="cart-items">{cartItems.map((product) => <div className="cart-item" key={product.sku}>
            <span className={`cart-item-thumb ${product.color}`}><span className="material-symbols-outlined">{product.icon}</span></span>
            <div className="cart-item-info"><strong>{product.name}</strong><small>{formatRupiah(product.price)} <span>×</span> {cart[product.sku]}</small><b>{formatRupiah(product.price * cart[product.sku])}</b></div>
            <div className="quantity-control"><button aria-label={`Kurangi ${product.name}`} onClick={() => changeQuantity(product.sku, -1)}><span className="material-symbols-outlined">remove</span></button><span>{cart[product.sku]}</span><button aria-label={`Tambah ${product.name}`} onClick={() => changeQuantity(product.sku, 1)}><span className="material-symbols-outlined">add</span></button></div>
          </div>)}</div> : <div className="cart-empty"><span className="material-symbols-outlined">shopping_cart</span><strong>Keranjang masih kosong</strong><span>Pilih produk untuk memulai transaksi.</span></div>}

          <div className="cart-totals"><div><span>Subtotal</span><strong>{formatRupiah(total)}</strong></div><div><span>Diskon</span><strong>{formatRupiah(0)}</strong></div><div className="total-line"><span>Total pembayaran</span><strong>{formatRupiah(total)}</strong></div></div>
          <fieldset className="payment-options"><legend>Metode pembayaran</legend>
            <label className={payment === 'cash' ? 'payment-option selected' : 'payment-option'}><input type="radio" name="payment_method" value="cash" checked={payment === 'cash'} onChange={() => setPayment('cash')} /><span className="material-symbols-outlined">payments</span><span>Cash</span></label>
            <label className={payment === 'qris' ? 'payment-option selected' : 'payment-option'}><input type="radio" name="payment_method" value="qris" checked={payment === 'qris'} onChange={() => setPayment('qris')} /><span className="material-symbols-outlined">qr_code_2</span><span>QRIS</span></label>
          </fieldset>
          <p className="payment-note"><span className="material-symbols-outlined">info</span>Metode dicatat untuk laporan kasir; pembayaran QRIS diverifikasi manual oleh kasir.</p>
          {notice && <p className="form-message" role="status">{notice}</p>}
          <button className="button button-primary checkout-button" disabled={!cartItems.length} onClick={() => setNotice('Transaksi belum dikirim. Integrasi penjualan belum tersedia.')}>
            <span className="material-symbols-outlined">receipt_long</span>Konfirmasi &amp; simpan penjualan
          </button>
          <p className="checkout-hint"><span className="material-symbols-outlined">lock</span>Pastikan jumlah dan metode pembayaran sudah benar.</p>
        </aside>
      </div>
    </>
  )
}
