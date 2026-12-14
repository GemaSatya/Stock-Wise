import { useState } from 'react'
import type { FormEvent } from 'react'

const movements = [
  { time: '09 Des 2026, 14:45', product: 'Gamis Linen Sage M', type: 'Penjualan', icon: 'shopping_bag', change: '-1', reason: 'INV-20261209-024', staff: 'Budi Santoso', tone: 'movement-sale' },
  { time: '09 Des 2026, 13:50', product: 'Hijab Voal Polos Navy', type: 'Batal jual', icon: 'undo', change: '+2', reason: 'Pembatalan INV-20261209-022', staff: 'Rina Kartika', tone: 'movement-return' },
  { time: '09 Des 2026, 09:15', product: 'Kaos Polos Katun L', type: 'Penyesuaian', icon: 'tune', change: '-2', reason: 'Selisih stok opname pagi', staff: 'Rina Kartika', tone: 'movement-adjust' },
  { time: '08 Des 2026, 16:00', product: 'Gamis Linen Sage M', type: 'Barang masuk', icon: 'add_box', change: '+15', reason: 'Restok dari supplier Tanah Abang', staff: 'Rina Kartika', tone: 'movement-in' },
]

export default function InventoryPage() {
  const [notice, setNotice] = useState('')
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('Penyesuaian belum disimpan karena integrasi backend belum tersedia.')
  }

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">PERSEDIAAN TOKO</p><h1>Inventaris &amp; Pergerakan Stok</h1><p className="page-description">Audit seluruh barang masuk, keluar dari penjualan, pembatalan, dan penyesuaian stok.</p></div>
      </div>
      <section className="panel adjustment-panel">
        <div className="panel-heading">
          <div className="panel-title-icon"><span className="material-symbols-outlined">tune</span><div><h2>Catat penyesuaian stok</h2><p>Khusus Owner. Wajib mengisi alasan perubahan dan stok akhir tidak boleh negatif.</p></div></div>
          <span className="owner-tag"><span className="material-symbols-outlined">admin_panel_settings</span>Khusus Owner</span>
        </div>
        <form className="adjustment-form" onSubmit={handleSubmit}>
          <label className="field"><span>Produk</span><select defaultValue="" required><option value="" disabled>Pilih produk</option><option>Kaos Polos Katun L · SKU-KPL-004</option><option>Gamis Linen Sage M · SKU-GMS-002</option><option>Hijab Voal Polos Navy · SKU-HVP-019</option></select></label>
          <label className="field"><span>Perubahan jumlah (+/-)</span><input type="number" placeholder="Contoh: 20 atau -2" required /></label>
          <label className="field reason-field"><span>Alasan penyesuaian (wajib)</span><input placeholder="Restok supplier / selisih opname" required /></label>
          <button className="button button-primary" type="submit"><span className="material-symbols-outlined">save</span>Simpan penyesuaian</button>
        </form>
        {notice && <p className="inline-notice" role="status">{notice}</p>}
      </section>

      <section className="panel data-panel movement-panel">
        <div className="panel-heading">
          <div><h2>Riwayat pergerakan stok</h2><p>Setiap perubahan stok tercatat untuk kebutuhan audit.</p></div>
          <button className="button button-outline"><span className="material-symbols-outlined">download</span>Ekspor</button>
        </div>
        <div className="filter-toolbar movement-filters">
          <label className="field compact-field"><span>Filter tanggal</span><input type="date" defaultValue="2026-12-09" /></label>
          <label className="field compact-field"><span>Filter produk</span><select defaultValue=""><option value="">Semua produk</option><option>Gamis Linen Sage M</option><option>Kaos Polos Katun L</option></select></label>
          <label className="field compact-field"><span>Filter tipe movement</span><select defaultValue=""><option value="">Semua tipe</option><option>Barang masuk</option><option>Penjualan</option><option>Penyesuaian</option><option>Batal jual</option></select></label>
          <button className="button button-muted"><span className="material-symbols-outlined">filter_alt</span>Terapkan</button>
        </div>
        <div className="table-scroll">
          <table><thead><tr><th>Waktu</th><th>Produk</th><th>Tipe</th><th>Perubahan</th><th>Alasan / Referensi</th><th>Pelaku</th></tr></thead>
            <tbody>{movements.map((item) => <tr key={`${item.time}-${item.type}`}>
              <td>{item.time}</td><td><strong className="table-primary">{item.product}</strong></td>
              <td><span className={`movement-type ${item.tone}`}><span className="material-symbols-outlined">{item.icon}</span>{item.type}</span></td>
              <td className={`movement-change ${item.change.startsWith('+') ? 'positive-change' : 'negative-change'}`}>{item.change}</td>
              <td>{item.reason}</td><td>{item.staff}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <footer className="table-footer"><span>Menampilkan 4 pergerakan terakhir</span><button className="text-link">Lihat riwayat lengkap <span className="material-symbols-outlined">arrow_forward</span></button></footer>
      </section>
    </>
  )
}
