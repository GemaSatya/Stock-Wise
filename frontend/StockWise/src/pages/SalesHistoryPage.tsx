import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatRupiah } from '../lib/formatters'

const transactions = [
  { invoice: 'INV-20261209-024', time: '09 Des 2026, 14:45', staff: 'Budi Santoso', method: 'QRIS', status: 'Selesai', amount: 185000 },
  { invoice: 'INV-20261209-023', time: '09 Des 2026, 14:12', staff: 'Budi Santoso', method: 'Cash', status: 'Selesai', amount: 320000 },
  { invoice: 'INV-20261209-022', time: '09 Des 2026, 13:38', staff: 'Siti Aminah', method: 'QRIS', status: 'Dibatalkan', amount: 145000 },
]

export default function SalesHistoryPage() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Semua status')
  const visible = useMemo(() => transactions.filter((item) =>
    item.invoice.toLowerCase().includes(query.toLowerCase())
    && (status === 'Semua status' || item.status === status),
  ), [query, status])

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">AKTIVITAS TRANSAKSI</p><h1>Riwayat Penjualan</h1><p className="page-description">Telusuri transaksi berdasarkan nomor invoice atau tanggal untuk melihat detail item dan status.</p></div>
        <Link className="button button-primary" to="/sales"><span className="material-symbols-outlined">point_of_sale</span>Buka kasir</Link>
      </div>
      <section className="panel data-panel">
        <div className="history-filters">
          <label className="search-field"><span className="material-symbols-outlined">search</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nomor invoice (contoh: INV-20261209)..." aria-label="Cari nomor invoice" /></label>
          <label className="field compact-field"><span>Tanggal transaksi</span><input type="date" defaultValue="2026-12-09" /></label>
          <label className="select-control"><span className="material-symbols-outlined">filter_list</span><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter status"><option>Semua status</option><option>Selesai</option><option>Dibatalkan</option></select><span className="material-symbols-outlined">expand_more</span></label>
          <button className="button button-muted"><span className="material-symbols-outlined">filter_alt</span>Filter</button>
        </div>
        <div className="history-summary"><span><strong>{visible.length}</strong> transaksi ditemukan</span><span>Periode: 09 Des 2026</span></div>
        <div className="table-scroll">
          <table><thead><tr><th>No. Invoice</th><th>Waktu</th><th>Staff</th><th>Metode</th><th>Status</th><th className="align-right">Total</th><th /></tr></thead>
            <tbody>{visible.map((sale) => <tr key={sale.invoice}>
              <td><Link className="mono-link" to={`/sales/${sale.invoice}`}>{sale.invoice}</Link></td><td>{sale.time}</td><td>{sale.staff}</td><td><span className="payment-method"><span className="material-symbols-outlined">{sale.method === 'QRIS' ? 'qr_code_2' : 'payments'}</span>{sale.method}</span></td>
              <td><span className={`status-pill ${sale.status === 'Selesai' ? 'status-success' : 'status-danger'}`}><span className="material-symbols-outlined">{sale.status === 'Selesai' ? 'check_circle' : 'cancel'}</span>{sale.status}</span></td>
              <td className="align-right money-cell">{formatRupiah(sale.amount)}</td><td><Link className="icon-button row-action" to={`/sales/${sale.invoice}`} aria-label={`Lihat ${sale.invoice}`}><span className="material-symbols-outlined">arrow_forward</span></Link></td>
            </tr>)}</tbody>
          </table>
          {visible.length === 0 && <div className="empty-state"><span className="material-symbols-outlined">receipt_long</span><strong>Transaksi tidak ditemukan</strong><span>Ubah pencarian atau filter status.</span></div>}
        </div>
        <footer className="table-footer"><span>Menampilkan {visible.length} dari 3 transaksi</span><div className="pagination"><button disabled>Sebelumnya</button><button className="page-number active-page">1</button><button>Berikutnya <span className="material-symbols-outlined">chevron_right</span></button></div></footer>
      </section>
    </>
  )
}
