import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { apiRequest, isRecord } from '../lib/api-client'

type ManagedUser = {
  id: string
  store_id: string
  name: string
  email: string
  role: 'owner' | 'staff'
  is_active: boolean
}

function isManagedUser(value: unknown): value is ManagedUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'store_id' in value &&
    typeof value.store_id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'role' in value &&
    (value.role === 'owner' || value.role === 'staff') &&
    'is_active' in value &&
    typeof value.is_active === 'boolean'
  )
}

export default function UsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState({ name: '', email: '', password: '' })

  useEffect(() => {
    let active = true

    async function loadUsers() {
      try {
        const result = await apiRequest('/api/v1/auth/users')
        if (
          !isRecord(result) ||
          !Array.isArray(result.users) ||
          !result.users.every(isManagedUser)
        ) {
          throw new Error('Server mengirim data pengguna yang tidak valid.')
        }
        if (active) {
          setUsers(result.users)
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Gagal memuat pengguna toko.',
          )
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadUsers()
    return () => {
      active = false
    }
  }, [])

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsCreating(true)

    try {
      const result = await apiRequest('/api/v1/auth/users', {
        method: 'POST',
        body: JSON.stringify(draft),
      })
      if (!isRecord(result) || !('user' in result)) {
        throw new Error('Server mengirim data pengguna yang tidak valid.')
      }
      const createdUser = result.user
      if (!isManagedUser(createdUser)) {
        throw new Error('Server mengirim data pengguna yang tidak valid.')
      }

      setUsers((current) => [...current, createdUser])
      setDraft({ name: '', email: '', password: '' })
      setShowForm(false)
      setNotice(`Akun staff ${createdUser.name} berhasil dibuat.`)
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Gagal membuat akun staff.',
      )
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PENGATURAN TOKO</p>
          <h1>Kelola Staff</h1>
          <p className="page-description">
            Owner dapat membuat akun staff agar mereka bisa masuk ke StockWise.
          </p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={() => setShowForm((current) => !current)}
        >
          <span className="material-symbols-outlined">person_add</span>
          {showForm ? 'Tutup form' : 'Tambah staff'}
        </button>
      </div>
      {error && <p className="inline-notice" role="alert">{error}</p>}
      {notice && <p className="inline-notice" role="status">{notice}</p>}
      <section className="panel data-panel">
        <div className="panel-heading">
          <div>
            <h2>Pengguna toko</h2>
            <p>Daftar akun yang dapat masuk ke toko ini.</p>
          </div>
          <span className="user-count">
            <span className="material-symbols-outlined">group</span>
            {users.length} pengguna
          </span>
        </div>

        {showForm && (
          <form className="staff-create-form" onSubmit={handleCreateStaff}>
            <label className="field">
              <span>Nama staff</span>
              <input
                type="text"
                autoComplete="name"
                maxLength={150}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Email login</span>
              <input
                type="email"
                autoComplete="email"
                maxLength={254}
                value={draft.email}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Kata sandi awal</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                value={draft.password}
                onChange={(event) => setDraft({ ...draft, password: event.target.value })}
                required
              />
            </label>
            <button className="button button-primary" type="submit" disabled={isCreating}>
              {isCreating ? 'Menyimpan...' : 'Buat akun'}
            </button>
          </form>
        )}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={5}>Memuat pengguna...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5}>Belum ada pengguna toko.</td></tr>
              ) : users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="user-cell">
                      <span className="user-initials">
                        {user.name.split(' ').map((part) => part[0]).join('')}
                      </span>
                      <strong className="table-primary">{user.name}</strong>
                    </div>
                  </td>
                  <td>{user.email}</td>
                  <td>
                    <span className={`role-pill ${user.role === 'owner' ? 'owner-role' : ''}`}>
                      {user.role === 'owner' && (
                        <span className="material-symbols-outlined">verified_user</span>
                      )}
                      {user.role === 'owner' ? 'Owner' : 'Staff'}
                    </span>
                  </td>
                  <td>
                    <span className={`status-pill ${user.is_active ? 'status-success' : 'status-neutral'}`}>
                      <span className="material-symbols-outlined">
                        {user.is_active ? 'check_circle' : 'block'}
                      </span>
                      {user.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td>
                    {user.role === 'owner'
                      ? <span className="muted-action">Akun Owner</span>
                      : <span className="muted-action">Akun staff</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="staff-info">
          <span className="material-symbols-outlined">info</span>
          <p>
            Akun Owner awal dibuat satu kali dari halaman login. Selanjutnya, hanya
            Owner yang dapat menambahkan akun staff untuk toko ini.
          </p>
        </div>
      </section>
    </>
  )
}
