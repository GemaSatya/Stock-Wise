import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { apiRequest } from '../lib/api-client'

const navigation = [
  { to: '/dashboard', icon: 'dashboard', label: 'Dashboard', end: true },
  { to: '/sales', icon: 'point_of_sale', label: 'Kasir / POS', end: true },
  { to: '/products', icon: 'checkroom', label: 'Produk', badge: '5' },
  { to: '/inventory', icon: 'swap_horiz', label: 'Inventaris' },
  { to: '/sales/history', icon: 'receipt_long', label: 'Riwayat Penjualan' },
  { to: '/settings/users', icon: 'group', label: 'Kelola Staff' },
]

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/sales': 'Kasir / POS',
  '/products': 'Produk',
  '/inventory': 'Inventaris',
  '/sales/history': 'Riwayat Penjualan',
  '/settings/users': 'Kelola Staff',
}

export default function DashboardLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const title = pageTitles[location.pathname]
    ?? (location.pathname.startsWith('/sales/') ? 'Detail transaksi' : 'StockWise')

  async function handleLogout() {
    setIsLoggingOut(true)
    setLogoutError('')
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' })
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : 'Gagal keluar dari akun. Silakan coba lagi.',
      )
      setIsLoggingOut(false)
    }
  }

  return (
    <div className="app-shell">
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Tutup menu navigasi"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar${menuOpen ? ' sidebar-open' : ''}`}>
        <NavLink
          to="/dashboard"
          className="brand"
          onClick={() => setMenuOpen(false)}
        >
          <span className="brand-mark material-symbols-outlined">inventory_2</span>
          <span>
            <strong>StockWise</strong>
            <small>Toko Berkah Busana</small>
          </span>
        </NavLink>

        <p className="nav-caption">MENU UTAMA</p>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }: { isActive: boolean }) =>
                `nav-link${isActive ? ' nav-link-active' : ''}`
              }
              onClick={() => setMenuOpen(false)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
              {item.badge && <span className="nav-badge">{item.badge}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="store-card">
            <span className="store-avatar">RB</span>
            <span>
              <strong>Rina Kartika</strong>
              <small>Owner · Toko Berkah</small>
            </span>
            <span className="material-symbols-outlined store-more">more_vert</span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu-button"
              type="button"
              aria-label={menuOpen ? 'Tutup menu' : 'Buka menu navigasi'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="material-symbols-outlined">
                {menuOpen ? 'close' : 'menu'}
              </span>
            </button>
            <div className="breadcrumb">
              <span>StockWise</span>
              <span className="material-symbols-outlined">chevron_right</span>
              <strong>{title}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <button className="icon-button notification-button" aria-label="Notifikasi">
              <span className="material-symbols-outlined">notifications</span>
              <i />
            </button>
            <span className="topbar-divider" />
            <button
              className="profile-button"
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              aria-label="Keluar dari akun"
              title="Keluar dari akun"
            >
              <span className="profile-avatar">RK</span>
              <span className="profile-copy">
                <strong>{isLoggingOut ? 'Sedang keluar...' : 'Rina Kartika'}</strong>
                <small>Owner</small>
              </span>
              <span className="material-symbols-outlined">
                {isLoggingOut ? 'progress_activity' : 'logout'}
              </span>
            </button>
          </div>
        </header>
        <main className="page-content">
          {logoutError && <p className="inline-notice" role="alert">{logoutError}</p>}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
