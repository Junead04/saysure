import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Phone,
  Link2,
  Bot,
  FileText,
  CreditCard,
  Settings,
  Headphones,
  ChevronLeft,
  ChevronRight,
  Zap,
  LogOut,
  Sun,
  Moon,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useUiStore } from '../../stores/uiStore'
import { useAuthStore } from '../../stores/authStore'
import { creditsApi } from '../../api/credits'
import VoxletLogo from '../VoxletLogo'

interface NavItem {
  path: string
  label: string
  icon: LucideIcon
}

const baseNavItems: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/phone-numbers', label: 'Phone Numbers', icon: Phone },
  { path: '/integrations', label: 'Integrations', icon: Link2 },
  { path: '/agents', label: 'Agents', icon: Bot },
  { path: '/transcripts', label: 'Transcripts', icon: FileText },
  { path: '/billing', label: 'Billing & Credits', icon: CreditCard },
  { path: '/settings', label: 'Settings', icon: Settings },
]

const adminNavItem: NavItem = { path: '/admin', label: 'Admin', icon: ShieldCheck }

export default function Sidebar() {
  const { sidebarCollapsed: collapsed, toggleSidebar, theme, toggleTheme } = useUiStore()
  const { tenant, logout } = useAuthStore()
  const [credits, setCredits] = useState<number | null>(null)
  const location = useLocation()

  useEffect(() => {
    creditsApi.getCreditBalance()
      .then((data) => setCredits(parseFloat(data.balance)))
      .catch(() => { })
  }, [])

  return (
    <aside
      style={{
        width: collapsed ? 72 : 210,
        minHeight: '100vh',
        background: 'var(--color-bg-sidebar)',
        borderRight: '1px solid var(--color-border)',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.3s ease',
        position: 'fixed',
        top: 0,
        left: 0,
        zIndex: 50,
        overflow: 'visible',
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: collapsed ? '0' : '0 20px',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: 64,
          gap: 10,
          overflow: 'hidden',
        }}
      >
        <VoxletLogo size={collapsed ? 30 : 28} withWordmark={!collapsed} />
      </div>

      {/* Navigation */}
      <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2, overflow: 'hidden' }}>
        {[...baseNavItems, ...(tenant?.is_admin ? [adminNavItem] : [])].map((item) => {
          const isActive = item.path === '/admin'
            ? location.pathname.startsWith('/admin')
            : location.pathname === item.path
          return (
            <NavLink
              key={item.path}
              to={item.path}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: collapsed ? '12px 16px' : '10px 16px',
                borderRadius: 'var(--radius-md)',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: isActive ? 600 : 400,
                color: isActive ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                background: isActive ? 'var(--color-accent-light)' : 'transparent',
                transition: 'all 0.2s ease',
                position: 'relative',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--color-bg-card-hover)'
              }}
              onMouseLeave={(e) => {
                if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent'
              }}
            >
              {isActive && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '20%',
                    bottom: '20%',
                    width: 3,
                    borderRadius: '0 3px 3px 0',
                    background: 'var(--color-accent)',
                  }}
                />
              )}
              <item.icon size={20} style={{ flexShrink: 0, color: isActive ? 'var(--color-accent)' : undefined }} />
              {!collapsed && item.label}
            </NavLink>
          )
        })}
      </nav>

      {/* Credit indicator — compact */}
      {!collapsed && (
        <div
          style={{
            margin: '0 12px 8px',
            padding: '10px 12px',
            background: 'var(--color-bg-card-hover)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={12} color="var(--color-accent)" />
              <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Credits</span>
            </div>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{credits !== null ? credits.toFixed(2) : '...'}</span>
          </div>
          <div style={{ height: 3, background: 'var(--color-border)', borderRadius: 3, overflow: 'hidden' }}>
            <div
              style={{
                width: credits !== null ? `${Math.min((credits / 100) * 100, 100)}%` : '0%',
                height: '100%',
                background: credits !== null && credits < 10 ? 'var(--color-danger)' : 'var(--color-accent)',
                borderRadius: 3,
              }}
            />
          </div>
        </div>
      )}

      {/* User Profile */}
      <div
        style={{
          margin: '0 12px 12px',
          padding: collapsed ? '10px 8px' : '12px 14px',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            background: 'var(--color-accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--color-text-btn-primary)',
            flexShrink: 0,
          }}
        >
          {tenant?.name
            ? tenant.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
            : 'U'}
        </div>
        {!collapsed && (
          <>
            <div style={{ overflow: 'hidden', minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {tenant?.name || 'User'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Workspace Admin
              </div>
            </div>
            <button
              onClick={() => logout()}
              title="Sign Out"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--color-text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '6px',
                borderRadius: 'var(--radius-sm)',
                flexShrink: 0
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--color-danger)'
                e.currentTarget.style.background = 'var(--color-danger-light)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--color-text-muted)'
                e.currentTarget.style.background = 'transparent'
              }}
            >
              <LogOut size={16} />
            </button>
          </>
        )}
      </div>

      {/* Theme Toggle */}
      {/* <button
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        style={{
          margin: '0 12px 8px',
          padding: collapsed ? '8px' : '8px 14px',
          background: 'var(--color-bg-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--color-accent)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: 10,
          transition: 'all 0.2s ease',
          fontSize: 13,
          fontWeight: 500,
          fontFamily: 'var(--font-sans)',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-card-hover)' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--color-bg-card)' }}
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        {!collapsed && (theme === 'dark' ? 'Light Mode' : 'Dark Mode')}
      </button> */}

      {/* Floating Collapse Toggle — on sidebar edge */}
      <button
        onClick={toggleSidebar}
        style={{
          position: 'absolute',
          top: '50%',
          right: -14,
          transform: 'translateY(-50%)',
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: 'var(--color-bg-secondary)',
          border: '1px solid var(--color-border)',
          color: 'var(--color-text-secondary)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.2s ease',
          zIndex: 60,
          boxShadow: 'var(--shadow-md)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--color-accent)'
          e.currentTarget.style.color = 'var(--color-text-btn-primary)'
          e.currentTarget.style.borderColor = 'var(--color-accent)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'var(--color-bg-secondary)'
          e.currentTarget.style.color = 'var(--color-text-secondary)'
          e.currentTarget.style.borderColor = 'var(--color-border)'
        }}
      >
        {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>
    </aside>
  )
}
