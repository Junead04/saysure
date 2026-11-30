import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, PhoneCall, PhoneIncoming, Clock, SmilePlus,
  Zap, Activity,
} from 'lucide-react'
import TopBar from '../../../components/TopBar'
import { StatCard } from '../../../components/shared/StatCard'
import { adminApi, type TenantDashboardStats } from '../../../api/admin'
import { formatDuration, formatRelativeTime } from '../../../lib/utils'
import {
  Bar, BarChart, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

const SENTIMENT_COLORS: Record<string, string> = {
  positive: 'var(--color-sentiment-positive)',
  neutral: 'var(--color-sentiment-neutral)',
  negative: 'var(--color-sentiment-negative)',
  unclassified: 'var(--color-sentiment-unclassified)',
}

function dayShortLabel(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
}

/* ═════════════════════════════════════════════ */
/*          PER-TENANT DASHBOARD PAGE           */
/* ═════════════════════════════════════════════ */
export default function TenantDashboardPage() {
  const { tenantId } = useParams<{ tenantId: string }>()
  const navigate = useNavigate()
  const [data, setData] = useState<TenantDashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!tenantId) return
    adminApi
      .getTenantDashboard(tenantId)
      .then(setData)
      .catch((err) => setError(err?.detail || 'Failed to load tenant dashboard'))
      .finally(() => setLoading(false))
  }, [tenantId])

  if (loading) {
    return (
      <div>
        <TopBar title="Tenant Dashboard" />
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
        <TopBar title="Tenant Dashboard" />
        <div style={{ padding: 32, color: 'var(--color-error)', fontSize: 14 }}>{error}</div>
      </div>
    )
  }

  const tenant = data?.tenant
  const recentCalls = (data?.recent_calls as any[]) || []
  const volume = data?.call_volume_last_7_days ?? []

  return (
    <div>
      <TopBar title={tenant?.name ?? 'Tenant Dashboard'} />
      <div style={{ padding: 32 }} className="animate-fade-in">

        {/* Back + Tenant Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <button className="btn-ghost" style={{ padding: 8 }} onClick={() => navigate('/admin')}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 2 }}>{tenant?.name}</h3>
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{tenant?.email}</p>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 2 }}>Credits Balance</div>
            <div style={{
              fontSize: 20, fontWeight: 700,
              color: (tenant?.credits_balance ?? 0) > 0 ? 'var(--color-accent)' : 'var(--color-error)',
            }}>
              {(tenant?.credits_balance ?? 0).toFixed(2)}
            </div>
          </div>
        </div>

        {/* Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 28 }}>
          <StatCard
            icon={PhoneCall}
            iconColor="var(--color-stat-calls)"
            iconBg="var(--color-stat-calls-bg)"
            label="Calls Today"
            value={data?.total_calls_today ?? 0}
          />
          <StatCard
            icon={PhoneIncoming}
            iconColor="var(--color-success)"
            iconBg="var(--color-success-light)"
            label="Calls This Week"
            value={data?.total_calls_this_week ?? 0}
          />
          <StatCard
            icon={Clock}
            iconColor="var(--color-warning)"
            iconBg="var(--color-warning-light)"
            label="Avg Duration"
            value={formatDuration(data?.avg_duration_seconds)}
          />
          <StatCard
            icon={SmilePlus}
            iconColor="var(--color-info)"
            iconBg="var(--color-info-light)"
            label="Total Agents"
            value={data?.total_agents ?? 0}
          />
        </div>

        {/* Charts Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: 20, marginBottom: 28 }}>
          {/* Call Volume */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Call Volume</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last 7 days</p>
            </div>
            <div style={{ height: 220 }}>
              {volume.reduce((s, d) => s + (d.count || 0), 0) === 0 ? (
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

          {/* Sentiment */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Sentiment</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last 7 days</p>
            </div>
            <div style={{ height: 220 }}>
              {(() => {
                const sb = (data?.sentiment_breakdown ?? { positive: 0, neutral: 0, negative: 0, unclassified: 0 }) as any
                const slices = [
                  { name: 'Positive', key: 'positive', value: sb.positive },
                  { name: 'Neutral', key: 'neutral', value: sb.neutral },
                  { name: 'Negative', key: 'negative', value: sb.negative },
                  { name: 'Unclassified', key: 'unclassified', value: sb.unclassified },
                ].filter(s => s.value > 0)
                if (slices.length === 0) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                      <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No classified calls yet</p>
                    </div>
                  )
                }
                return (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={slices} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                        {slices.map((s) => <Cell key={s.key} fill={SENTIMENT_COLORS[s.key]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )
              })()}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 8 }}>
              {['positive', 'neutral', 'negative', 'unclassified'].map(k => (
                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--color-text-secondary)' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: SENTIMENT_COLORS[k], display: 'inline-block' }} />
                  <span style={{ textTransform: 'capitalize' }}>{k}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CSAT */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>CSAT Score</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last 7 days</p>
            </div>
            {(() => {
              const csat = data?.csat as { avg_score: number | null; total_rated: number; distribution: Record<string, number> } | undefined
              if (!csat || csat.total_rated === 0) {
                return (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 180 }}>
                    <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No ratings yet</p>
                  </div>
                )
              }
              return (
                <div>
                  <div style={{ textAlign: 'center', marginBottom: 16 }}>
                    <div style={{ fontSize: 40, fontWeight: 700 }}>{csat.avg_score?.toFixed(1) ?? '-'}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>out of 10 · {csat.total_rated} ratings</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(score => {
                      const count = csat.distribution[String(score)] || 0
                      const pct = csat.total_rated > 0 ? (count / csat.total_rated) * 100 : 0
                      return (
                        <div key={score} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                          <span style={{ width: 12, textAlign: 'right', color: 'var(--color-text-muted)', flexShrink: 0 }}>{score}</span>
                          <div style={{ flex: 1, height: 6, background: 'var(--color-border)', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: score >= 8 ? 'var(--color-success)' : score >= 5 ? 'var(--color-warning)' : 'var(--color-danger)', borderRadius: 3 }} />
                          </div>
                          <span style={{ width: 14, textAlign: 'right', color: 'var(--color-text-muted)', flexShrink: 0 }}>{count || ''}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })()}
          </div>
        </div>

        {/* Recent Calls + Credits */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
          <div className="glass-card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>Recent Calls</h3>
            {recentCalls.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
                No calls yet
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Time', 'Caller', 'Agent', 'Duration'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', padding: '10px 12px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recentCalls.map((call: any) => (
                    <tr key={call.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{formatRelativeTime(call.started_at)}</td>
                      <td style={{ padding: '12px', fontSize: 13, fontWeight: 500 }}>{call.caller_name || call.caller_number}</td>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{call.agent_name || '-'}</td>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{formatDuration(call.duration_seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Credits & Numbers */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
              <Zap size={18} color="var(--color-accent)" />
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Account Summary</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                { label: 'Credits Balance', value: `${(tenant?.credits_balance ?? 0).toFixed(2)} min` },
                { label: 'Total Agents', value: data?.total_agents ?? 0 },
                { label: 'Phone Numbers', value: data?.total_numbers ?? 0 },
                { label: 'Calls This Week', value: data?.total_calls_this_week ?? 0 },
              ].map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
                  <span style={{ color: 'var(--color-text-secondary)' }}>{label}</span>
                  <span style={{ fontWeight: 600 }}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
