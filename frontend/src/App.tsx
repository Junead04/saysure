import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useAuthStore } from './stores/authStore'
import './stores/uiStore'
import MainLayout from './layouts/MainLayout'
import AuthLayout from './layouts/AuthLayout'

// Pages
import LoginPage from './pages/Login'
import LandingPage from './pages/Landing'
import OnboardingPage from './pages/Onboarding'
import DashboardPage from './pages/Dashboard'
import PhoneNumbersPage from './pages/PhoneNumbers'
import IntegrationsPage from './pages/Integrations'
import AgentsPage from './pages/Agents'
import TranscriptsPage from './pages/Transcripts'
import BillingPage from './pages/Billing'
import SettingsPage from './pages/Settings'
import AdminPage from './pages/Admin'
import UserManagementPage from './pages/Admin/UserManagement'
import OrgManagementPage from './pages/Admin/OrganizationManagement'
import TenantManagementPage from './pages/Admin/TenantManagement'
import TenantDashboardPage from './pages/Admin/TenantDashboard'
import VerifyEmailPage from './pages/VerifyEmail'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { tenant, loading } = useAuthStore()

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{
          width: 32, height: 32,
          border: '3px solid var(--color-border)',
          borderTopColor: 'var(--color-accent)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
      </div>
    )
  }

  if (!tenant) {
    window.location.href = '/login'
    return null
  }

  return children
}

export default function App() {
  const loadUser = useAuthStore((s) => s.loadUser)

  useEffect(() => {
    loadUser()
  }, [loadUser])

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>

        {/* Protected Routes (inside MainLayout with Sidebar) */}
        <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/phone-numbers" element={<PhoneNumbersPage />} />
          <Route path="/integrations" element={<IntegrationsPage />} />
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/transcripts" element={<TranscriptsPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/user-management" element={<UserManagementPage />} />
          <Route path="/admin/organization-management" element={<OrgManagementPage />} />
          <Route path="/admin/tenants" element={<TenantManagementPage />} />
          <Route path="/admin/tenants/:tenantId" element={<TenantDashboardPage />} />
        </Route>

        {/* Public Landing */}
        <Route path="/" element={<LandingPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
