import { Link } from 'react-router-dom'
import { formatRupiah } from '../lib/formatters'

const sales = [
  { invoice: 'INV-20261209-024', time: '09 Des 2026, 14:45', staff: 'Budi Santoso', method: 'QRIS', status: 'Selesai', amount: 185000 },
  { invoice: 'INV-20261209-023', time: '09 Des 2026, 14:12', staff: 'Budi Santoso', method: 'Cash', status: 'Selesai', amount: 320000 },
  { invoice: 'INV-20261209-022', time: '09 Des 2026, 13:38', staff: 'Siti Aminah', method: 'QRIS', status: 'Dibatalkan', amount: 145000 },
  { invoice: 'INV-20261209-021', time: '09 Des 2026, 11:54', staff: 'Rina Kartika', method: 'Cash', status: 'Selesai', amount: 410000 },
]

const stockAlerts = [
  { name: 'Kaos Polos Katun L', sku: 'SKU-KPL-004', count: '4 / 10', percent: 18 },
  { name: 'Kemeja Flanel Kotak M', sku: 'SKU-KFK-012', count: '0 / 8', percent: 5 },
  { name: 'Hijab Voal Polos Navy', sku: 'SKU-HVP-019', count: '6 / 12', percent: 34 },
  { name: 'Tas Selempang Kanvas', sku: 'SKU-TSK-008', count: '3 / 8', percent: 22 },
]

const chartData = [
  { day: 'Rab', value: 42 }, { day: 'Kam', value: 58 }, { day: 'Jum', value: 50 },
  { day: 'Sab', value: 78 }, { day: 'Min', value: 64 }, { day: 'Sen', value: 48 },
  { day: 'Sel', value: 88 },
]

export default function DashboardPage() {
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">RINGKASAN TOKO</p>
          <h1>Dashboard</h1>
          <p className="page-description">
            Ringkasan penjualan, transaksi terbaru, dan produk yang perlu segera diisi ulang.
          </p>
        </div>
        <div className="heading-actions">
          <label className="select-control date-range">
            <span className="material-symbols-outlined">calendar_month</span>
            <select aria-label="Pilih rentang tanggal" defaultValue="7">
              <option value="7">7 hari terakhir</option>
              <option value="30">30 hari terakhir</option>
              <option value="90">90 hari terakhir</option>
            </select>
            <span className="material-symbols-outlined">expand_more</span>
          </label>
          <Link className="button button-primary" to="/sales">
            <span className="material-symbols-outlined">point_of_sale</span>
            Buka kasir
          </Link>
        </div>
      </div>

      <section className="stat-grid" aria-label="Ringkasan penjualan">
        <article className="stat-card">
          <div className="stat-label"><span>Total penjualan</span><i className="stat-icon teal material-symbols-outlined">payments</i></div>
          <strong className="stat-value">{formatRupiah(14850000)}</strong>
          <p className="stat-foot"><span className="trend-up"><span className="material-symbols-outlined">trending_up</span> 12,8%</span> dari minggu lalu</p>
        </article>
        <article className="stat-card">
          <div className="stat-label"><span>Jumlah transaksi</span><i className="stat-icon blue material-symbols-outlined">receipt_long</i></div>
          <strong className="stat-value">142</strong>
          <p className="stat-foot">139 selesai <span className="dot-separator">·</span> 3 dibatalkan</p>
        </article>
        <article className="stat-card">
          <div className="stat-label"><span>Produk stok rendah</span><i className="stat-icon amber material-symbols-outlined">inventory</i></div>
          <strong className="stat-value">5 <small>produk</small></strong>
          <p className="stat-foot">Stok di bawah atau sama dengan batas minimum</p>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div><h2>Grafik penjualan harian</h2><p>Total omzet bersih per hari dalam Rupiah</p></div>
            <button className="icon-button subtle-button" aria-label="Opsi grafik"><span className="material-symbols-outlined">more_horiz</span></button>
          </div>
          <div className="chart-summary"><strong>{formatRupiah(14850000)}</strong><span>03 Des – 09 Des 2026</span></div>
          <div className="chart">
            <div className="chart-axis"><span>Rp 4 jt</span><span>Rp 3 jt</span><span>Rp 2 jt</span><span>Rp 1 jt</span><span>Rp 0</span></div>
            <div className="chart-plot">
              <div className="chart-gridlines"><i /><i /><i /><i /><i /></div>
              <div className="chart-bars">
                {chartData.map((item) => (
                  <div className="chart-column" key={item.day}>
                    <div className="chart-bar" style={{ height: `${item.value}%` }} title={`${item.value}% dari skala`}>
                      <span>{item.day === 'Sel' ? 'Rp 3,2 jt' : ''}</span>
                    </div>
                    <small>{item.day}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>

        <article className="panel stock-panel">
          <div className="panel-heading">
            <div><h2>Stok menipis</h2><p>Produk yang perlu segera diisi ulang</p></div>
            <Link className="text-link" to="/products">Lihat semua</Link>
          </div>
          <div className="stock-list">
            {stockAlerts.map((item) => (
              <div className="stock-alert" key={item.sku}>
                <span className="stock-alert-icon material-symbols-outlined">inventory_2</span>
                <span className="stock-alert-copy"><strong>{item.name}</strong><small>{item.sku}</small></span>
                <span className="stock-count"><strong>{item.count.split(' / ')[0]}</strong><small>min. {item.count.split(' / ')[1]}</small></span>
                <span className="stock-meter"><i style={{ width: `${item.percent}%` }} /></span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="panel table-panel">
        <div className="panel-heading">
          <div><h2>Transaksi terbaru</h2><p>Pantau aktivitas penjualan toko Anda</p></div>
          <Link className="text-link" to="/sales/history">Semua transaksi <span className="material-symbols-outlined">arrow_forward</span></Link>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>No. Invoice</th><th>Waktu</th><th>Staff</th><th>Metode</th><th>Status</th><th className="align-right">Total</th></tr></thead>
            <tbody>{sales.map((sale) => (
              <tr key={sale.invoice}>
                <td><Link className="mono-link" to={`/sales/${sale.invoice}`}>{sale.invoice}</Link></td>
                <td>{sale.time}</td><td>{sale.staff}</td><td>{sale.method}</td>
                <td><span className={`status-pill ${sale.status === 'Selesai' ? 'status-success' : 'status-danger'}`}><span className="material-symbols-outlined">{sale.status === 'Selesai' ? 'check_circle' : 'cancel'}</span>{sale.status}</span></td>
                <td className="align-right money-cell">{formatRupiah(sale.amount)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </>
  )
}
