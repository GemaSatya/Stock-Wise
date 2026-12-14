import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './RequireAuth'
import DashboardLayout from '../layouts/DashboardLayout'
import AuthLayout from '../layouts/AuthLayout'
import DashboardPage from '../pages/DashboardPage'
import InventoryPage from '../pages/InventoryPage'
import LoginPage from '../pages/LoginPage'
import ProductsPage from '../pages/ProductsPage'
import SaleDetailPage from '../pages/SaleDetailPage'
import SalesHistoryPage from '../pages/SalesHistoryPage'
import SalesPage from '../pages/SalesPage'
import UsersPage from '../pages/UsersPage'

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/sales" element={<SalesPage />} />
            <Route path="/sales/history" element={<SalesHistoryPage />} />
            <Route path="/sales/:id" element={<SaleDetailPage />} />
            <Route path="/settings/users" element={<UsersPage />} />
          </Route>
        </Route>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
