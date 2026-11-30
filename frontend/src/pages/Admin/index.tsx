import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, PhoneCall, PhoneIncoming, Zap, Activity, LayoutList } from 'lucide-react'
import TopBar from '../../components/TopBar'
import { StatCard } from '../../components/shared/StatCard'
import { adminApi, type AdminDashboardStats, type TenantAdminData } from '../../api/admin'
import {
  Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

function dayShortLabel(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
}

/* ═════════════════════════════════════════ */
/*           ADMIN DASHBOARD PAGE           */
/* ═════════════════════════════════════════ */
export default function AdminPage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [tenants, setTenants] = useState<TenantAdminData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([adminApi.getAdminDashboard(), adminApi.listTenants()])
      .then(([s, t]) => { setStats(s); setTenants(t) })
      .catch((err) => setError(err?.detail || 'Failed to load admin dashboard'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div>
        <TopBar title="Admin Dashboard" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
          <div style={{ textAlign: 'center' }}>
            <Activity size={32} style={{ opacity: 0.4, marginBottom: 12 }} />
            <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>Loading...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <TopBar title="Admin Dashboard" />
        <div style={{ padding: 32, color: 'var(--color-error)', fontSize: 14 }}>{error}</div>
      </div>
    )
  }

  const volume = stats?.call_volume_last_7_days ?? []

  return (
    <div>
      <TopBar title="Admin Dashboard" />
      <div style={{ padding: 32 }} className="animate-fade-in">

        {/* Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 28 }}>
          <StatCard
            icon={Users}
            iconColor="var(--color-accent)"
            iconBg="var(--color-accent-light)"
            label="Total Tenants"
            value={stats?.total_tenants ?? 0}
          />
          <StatCard
            icon={PhoneCall}
            iconColor="var(--color-stat-calls)"
            iconBg="var(--color-stat-calls-bg)"
            label="Calls Today"
            value={stats?.total_calls_today ?? 0}
          />
          <StatCard
            icon={PhoneIncoming}
            iconColor="var(--color-success)"
            iconBg="var(--color-success-light)"
            label="Calls This Week"
            value={stats?.total_calls_this_week ?? 0}
          />
          <StatCard
            icon={Zap}
            iconColor="var(--color-warning)"
            iconBg="var(--color-warning-light)"
            label="Total Credits (Platform)"
            value={(stats?.total_credits_in_system ?? 0).toFixed(2)}
          />
        </div>

        {/* Charts + Quick Nav */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 28 }}>
          {/* Call Volume Chart */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Platform Call Volume</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>All tenants, last 7 days</p>
            </div>
            <div style={{ height: 220 }}>
              {volume.reduce((s, d) => s + d.count, 0) === 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                  <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No calls in the last 7 days</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volume.map(d => ({ ...d, label: dayShortLabel(d.date) }))}>
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: 'rgba(148,163,184,0.1)' }} contentStyle={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13 }} />
                    <Bar dataKey="count" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Quick Nav */}
          <div className="glass-card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Quick Actions</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', justifyContent: 'flex-start', fontSize: 14 }}
                onClick={() => navigate('/admin/tenants')}
              >
                <LayoutList size={16} color="var(--color-accent)" />
                Manage Tenants
              </button>
            </div>
            <div style={{ marginTop: 24, padding: '16px', background: 'var(--color-bg-input)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>All-Time Calls</div>
              <div style={{ fontSize: 32, fontWeight: 700 }}>{(stats?.total_calls_all_time ?? 0).toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* All Tenants Table */}
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>All Tenants</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 2 }}>Click a tenant to view their dashboard</p>
            </div>
            <button className="btn-ghost" style={{ fontSize: 13 }} onClick={() => navigate('/admin/tenants')}>
              Manage →
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Tenant', 'Email', 'Total Calls', 'Credits', 'Joined'].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: 'left', padding: '12px 16px', fontSize: 11,
                      fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase',
                      letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)',
                      background: 'var(--color-bg-input)',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No tenants yet
                  </td>
                </tr>
              ) : (
                tenants.map((tenant) => (
                  <tr
                    key={tenant.id}
                    onClick={() => navigate(`/admin/tenants/${tenant.id}`)}
                    style={{ borderBottom: '1px solid var(--color-border)', cursor: 'pointer', transition: 'background 0.15s ease' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-card-hover)' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                  >
                    <td style={{ padding: '13px 16px', fontSize: 14, fontWeight: 500 }}>{tenant.name}</td>
                    <td style={{ padding: '13px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{tenant.email}</td>
                    <td style={{ padding: '13px 16px', fontSize: 14, fontWeight: 600 }}>{tenant.total_calls.toLocaleString()}</td>
                    <td style={{ padding: '13px 16px', fontSize: 14, fontWeight: 600, color: parseFloat(tenant.credits_balance) > 0 ? 'var(--color-accent)' : 'var(--color-error)' }}>
                      {parseFloat(tenant.credits_balance).toFixed(2)}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                      {new Date(tenant.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
