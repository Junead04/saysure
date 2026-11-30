import { Outlet } from 'react-router-dom'
import { useState } from 'react'
import Sidebar from '../components/Sidebar'
import { useUiStore } from '../stores/uiStore'
import { useAuthStore } from '../stores/authStore'
import { authApi } from '../api/auth'
import { MailWarning, X } from 'lucide-react'

export default function MainLayout() {
  const { sidebarCollapsed } = useUiStore()
  const { tenant } = useAuthStore()
  const [dismissed, setDismissed] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMsg, setResendMsg] = useState('')

  const showBanner = !dismissed && tenant && !tenant.email_verified

  const handleResend = async () => {
    if (!tenant?.email) return
    setResendLoading(true)
    setResendMsg('')
    try {
      await authApi.resendVerification(tenant.email)
      setResendMsg('Sent!')
    } catch {
      setResendMsg('Failed')
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
      <main
        style={{
          flex: 1,
          minHeight: '100vh',
          marginLeft: sidebarCollapsed ? 72 : 210,
          transition: 'margin-left 0.3s ease',
        }}
      >
        {showBanner && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 20px',
            background: 'var(--color-warning-light, #fff8e1)',
            borderBottom: '1px solid var(--color-warning, #f59e0b)',
            fontSize: 13,
          }}>
            <MailWarning size={16} color="var(--color-warning, #f59e0b)" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, color: 'var(--color-text-primary)' }}>
              Please verify your email address <strong>{tenant.email}</strong> to unlock all features.
            </span>
            <button
              onClick={handleResend}
              disabled={resendLoading}
              style={{
                background: 'none',
                border: '1px solid var(--color-warning, #f59e0b)',
                borderRadius: 6,
                padding: '3px 10px',
                fontSize: 12,
                cursor: 'pointer',
                color: 'var(--color-text-primary)',
                opacity: resendLoading ? 0.6 : 1,
              }}
            >
              {resendLoading ? 'Sending...' : resendMsg || 'Resend email'}
            </button>
            <button
              onClick={() => setDismissed(true)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', padding: 4 }}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
