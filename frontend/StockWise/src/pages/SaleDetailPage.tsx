import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatRupiah } from '../lib/formatters'

export default function SaleDetailPage() {
  const { id = 'INV-20261209-024' } = useParams()
  const [notice, setNotice] = useState('')
  const isCancelled = id.endsWith('022')

  function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('Transaksi belum dibatalkan karena integrasi backend belum tersedia.')
  }

  return (
    <>
      <div className="back-link-row"><Link className="back-link" to="/sales/history"><span className="material-symbols-outlined">arrow_back</span>Kembali ke Riwayat Penjualan</Link></div>
      <div className="page-heading detail-page-heading">
        <div><p className="eyebrow">DETAIL TRANSAKSI</p><h1 className="invoice-title">{id}</h1><p className="page-description">Ringkasan transaksi dan item yang dibeli.</p></div>
        <span className={`status-pill ${isCancelled ? 'status-danger' : 'status-success'}`}><span className="material-symbols-outlined">{isCancelled ? 'cancel' : 'check_circle'}</span>{isCancelled ? 'Dibatalkan' : 'Selesai'}</span>
      </div>
      <section className="detail-meta-grid">
        <article className="panel detail-meta-card"><span className="material-symbols-outlined">calendar_today</span><div><small>Waktu transaksi</small><strong>09 Des 2026, 14:45 WIB</strong></div></article>
        <article className="panel detail-meta-card"><span className="material-symbols-outlined">person</span><div><small>Staff kasir</small><strong>Budi Santoso</strong></div></article>
        <article className="panel detail-meta-card"><span className="material-symbols-outlined">qr_code_2</span><div><small>Metode pembayaran</small><strong>QRIS</strong></div></article>
        <article className="panel detail-meta-card"><span className="material-symbols-outlined">store</span><div><small>Toko</small><strong>Toko Berkah Busana</strong></div></article>
      </section>
      <section className="panel data-panel detail-items-panel">
        <div className="panel-heading"><div><h2>Item pembelian (harga historis)</h2><p>Harga dan jumlah saat transaksi dibuat.</p></div><button className="button button-outline"><span className="material-symbols-outlined">print</span>Cetak struk</button></div>
        <div className="table-scroll">
          <table><thead><tr><th>Nama Produk</th><th className="align-right">Harga Satuan</th><th className="align-center">Kuantitas</th><th className="align-right">Subtotal</th></tr></thead>
            <tbody><tr><td><strong className="table-primary">Gamis Linen Sage M</strong><small className="table-secondary mono-text">SKU-GMS-002</small></td><td className="align-right money-cell">{formatRupiah(185000)}</td><td className="align-center">1</td><td className="align-right money-cell">{formatRupiah(185000)}</td></tr></tbody>
            <tfoot><tr><td colSpan={3}>Total transaksi</td><td className="align-right total-money">{formatRupiah(185000)}</td></tr></tfoot>
          </table>
        </div>
      </section>
      <section className="panel cancel-panel">
        <div className="panel-heading"><div className="panel-title-icon cancel-title"><span className="material-symbols-outlined">warning</span><div><h2>Batalkan transaksi (Khusus Owner)</h2><p>Pembatalan mengembalikan stok produk satu kali saja dan riwayat transaksi tetap tersimpan untuk audit.</p></div></div></div>
        <form className="cancel-form" onSubmit={handleCancel}>
          <label className="field reason-field"><span>Alasan pembatalan (wajib)</span><input placeholder="Contoh: Salah input item oleh kasir" required disabled={isCancelled} /></label>
          <button className="button button-danger" type="submit" disabled={isCancelled}><span className="material-symbols-outlined">block</span>{isCancelled ? 'Transaksi dibatalkan' : 'Batalkan transaksi'}</button>
        </form>
        {notice && <p className="inline-notice" role="status">{notice}</p>}
      </section>
    </>
  )
}
