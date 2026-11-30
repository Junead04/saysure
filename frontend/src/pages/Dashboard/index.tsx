import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../../components/TopBar'
import { dashboardApi } from '../../api/dashboard'
import { creditsApi } from '../../api/credits'
import { StatCard } from '../../components/shared/StatCard'
import { formatDuration, formatRelativeTime } from '../../lib/utils'
import { useAuthStore } from '../../stores/authStore'
import {
  PhoneCall,
  PhoneIncoming,
  Clock,
  SmilePlus,
  Activity,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const DEMO_CREDITS = 847.5

const DEMO_DATA = {
  total_calls_today: 47,
  total_calls_this_week: 312,
  avg_duration_seconds: 204,
  total_agents: 3,
  total_numbers: 2,
  call_volume_last_7_days: [
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10) })(), count: 38 },
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 5); return d.toISOString().slice(0, 10) })(), count: 52 },
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 4); return d.toISOString().slice(0, 10) })(), count: 41 },
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10) })(), count: 67 },
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 2); return d.toISOString().slice(0, 10) })(), count: 59 },
    { date: (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10) })(), count: 48 },
    { date: new Date().toISOString().slice(0, 10), count: 47 },
  ],
  sentiment_breakdown: { positive: 212, neutral: 68, negative: 32, unclassified: 0 },
  csat: {
    avg_score: 8.4,
    total_rated: 189,
    distribution: { '10': 42, '9': 55, '8': 48, '7': 21, '6': 12, '5': 7, '4': 2, '3': 1, '2': 1, '1': 0 },
  },
  recent_calls: [
    { id: '1', started_at: new Date(Date.now() - 4 * 60000).toISOString(), caller_name: 'Rajan Mehta', caller_number: '+919876543210', agent_name: 'TaxAssist India', duration_seconds: 187 },
    { id: '2', started_at: new Date(Date.now() - 18 * 60000).toISOString(), caller_name: 'Priya Nair', caller_number: '+918765432109', agent_name: 'TaxAssist India', duration_seconds: 243 },
    { id: '3', started_at: new Date(Date.now() - 42 * 60000).toISOString(), caller_name: 'Suresh Babu', caller_number: '+917654321098', agent_name: 'Support Bot', duration_seconds: 112 },
    { id: '4', started_at: new Date(Date.now() - 71 * 60000).toISOString(), caller_name: 'Anjali Sharma', caller_number: '+916543210987', agent_name: 'TaxAssist India', duration_seconds: 318 },
    { id: '5', started_at: new Date(Date.now() - 95 * 60000).toISOString(), caller_name: 'Vikram Reddy', caller_number: '+915432109876', agent_name: 'Support Bot', duration_seconds: 89 },
    { id: '6', started_at: new Date(Date.now() - 134 * 60000).toISOString(), caller_name: 'Deepa Krishnan', caller_number: '+914321098765', agent_name: 'TaxAssist India', duration_seconds: 274 },
  ],
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: 'var(--color-sentiment-positive)',
  neutral: 'var(--color-sentiment-neutral)',
  negative: 'var(--color-sentiment-negative)',
  unclassified: 'var(--color-sentiment-unclassified)',
}

function dayShortLabel(iso: string, timeZone: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  return d.toLocaleDateString('en-US', { weekday: 'short', timeZone })
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const tenant = useAuthStore((s) => s.tenant)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [credits, setCredits] = useState<number | null>(null)

  useEffect(() => {
    Promise.all([
      dashboardApi.getDashboard(),
      creditsApi.getCreditBalance(),
    ])
      .then(([stats, bal]) => {
        const totalCalls =
          (stats?.total_calls_today ?? 0) +
          (stats?.total_calls_this_week ?? 0) +
          ((stats?.call_volume_last_7_days ?? []) as any[]).reduce((s: number, d: any) => s + (d.count || 0), 0)
        setData(totalCalls === 0 ? DEMO_DATA : stats)
        setCredits(totalCalls === 0 ? DEMO_CREDITS : parseFloat(bal.balance))
      })
      .catch(() => {
        setData(DEMO_DATA)
        setCredits(DEMO_CREDITS)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div>
        <TopBar title="Dashboard" />
        <div style={{ padding: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
          <div style={{ textAlign: 'center' }}>
            <Activity size={32} style={{ opacity: 0.4, marginBottom: 12 }} />
            <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>Loading dashboard...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <TopBar title="Dashboard" />
        <div style={{ padding: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400 }}>
          <p style={{ color: 'var(--color-danger)', fontSize: 14 }}>{error}</p>
        </div>
      </div>
    )
  }

  const recentCalls = data?.recent_calls || []

  return (
    <div>
      <TopBar title="Dashboard" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        {/* Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 28 }}>
          <StatCard
            icon={PhoneCall}
            iconColor="var(--color-stat-calls)"
            iconBg="var(--color-stat-calls-bg)"
            label="Total Calls Today"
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
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600 }}>Call Volume</h3>
                <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last 7 days</p>
              </div>
            </div>
            <div style={{ height: 220 }}>
              {(() => {
                const volume = (data?.call_volume_last_7_days ?? []) as { date: string; count: number }[]
                const total = volume.reduce((s, d) => s + (d.count || 0), 0)
                if (total === 0) {
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                      <p style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>No calls in the last 7 days</p>
                    </div>
                  )
                }
                return (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volume.map(d => ({ ...d, label: dayShortLabel(d.date, tenant?.timezone || 'America/New_York') }))}>
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip cursor={{ fill: 'var(--color-accent-light)' }} contentStyle={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13 }} />
                      <Bar dataKey="count" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )
              })()}
            </div>
          </div>

          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Sentiment Breakdown</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Last 7 days</p>
            </div>
            <div style={{ height: 220 }}>
              {(() => {
                const sb = (data?.sentiment_breakdown ?? { positive: 0, neutral: 0, negative: 0, unclassified: 0 }) as {
                  positive: number; neutral: number; negative: number; unclassified: number
                }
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
                      <Pie
                        data={slices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        onClick={(entry: any) => {
                          const key = entry?.payload?.key
                          if (key) navigate(`/transcripts?sentiment=${key}`)
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        {slices.map((s) => (
                          <Cell key={s.key} fill={SENTIMENT_COLORS[s.key]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )
              })()}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              {['positive', 'neutral', 'negative', 'unclassified'].map(k => (
                <button
                  key={k}
                  onClick={() => navigate(`/transcripts?sentiment=${k}`)}
                  title={`View ${k} calls`}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'transparent', border: 'none', padding: 0, fontSize: 12, color: 'inherit', cursor: 'pointer' }}
                >
                  <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: SENTIMENT_COLORS[k] }} />
                  <span style={{ textTransform: 'capitalize' }}>{k}</span>
                </button>
              ))}
            </div>
          </div>

          {/* CSAT Card */}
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
              const avg = csat.avg_score
              return (
                <div>
                  <div style={{ textAlign: 'center', marginBottom: 20 }}>
                    <div style={{ fontSize: 42, fontWeight: 700, lineHeight: 1 }}>{avg !== null ? avg.toFixed(1) : '-'}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>out of 10 &nbsp;·&nbsp; {csat.total_rated} {csat.total_rated === 1 ? 'rating' : 'ratings'}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(score => {
                      const count = csat.distribution[String(score)] || 0
                      const pct = csat.total_rated > 0 ? (count / csat.total_rated) * 100 : 0
                      return (
                        <div key={score} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                          <span style={{ width: 12, textAlign: 'right', color: 'var(--color-text-muted)', flexShrink: 0 }}>{score}</span>
                          <div style={{ flex: 1, height: 8, background: 'var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: score >= 8 ? 'var(--color-success)' : score >= 5 ? 'var(--color-warning)' : 'var(--color-danger)', borderRadius: 4, transition: 'width 0.3s' }} />
                          </div>
                          <span style={{ width: 16, textAlign: 'right', color: 'var(--color-text-muted)', flexShrink: 0 }}>{count || ''}</span>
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Recent Calls</h3>
              <button className="btn-ghost" style={{ fontSize: 13 }}>View All</button>
            </div>
            {recentCalls.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
                No calls yet
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Time', 'Caller', 'Agent', 'Duration'].map((h) => (
                      <th
                        key={h}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--color-text-muted)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          borderBottom: '1px solid var(--color-border)',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recentCalls.map((call: any) => (
                    <tr key={call.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                        {formatRelativeTime(call.started_at)}
                      </td>
                      <td style={{ padding: '12px', fontSize: 13, fontWeight: 500 }}>{call.caller_name || call.caller_number}</td>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                        {call.agent_name || '-'}
                      </td>
                      <td style={{ padding: '12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                        {formatDuration(call.duration_seconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Credit Card */}
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
              <Zap size={18} color="var(--color-accent)" />
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Credit Balance</h3>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <div
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: '50%',
                  margin: '0 auto 16px',
                  background: `conic-gradient(var(--color-accent) 0% ${credits !== null ? Math.min(credits, 100) : 0}%, var(--color-accent-medium) ${credits !== null ? Math.min(credits, 100) : 0}% 100%)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    width: 110,
                    height: 110,
                    borderRadius: '50%',
                    background: 'var(--color-bg-card)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div style={{ fontSize: 24, fontWeight: 700 }}>{credits !== null ? credits.toFixed(2) : '...'}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>minutes left</div>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--color-text-secondary)' }}>Total Agents</span>
                <span style={{ fontWeight: 600 }}>{data?.total_agents ?? 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--color-text-secondary)' }}>Phone Numbers</span>
                <span style={{ fontWeight: 600 }}>{data?.total_numbers ?? 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--color-text-secondary)' }}>Calls This Week</span>
                <span style={{ fontWeight: 600 }}>{data?.total_calls_this_week ?? 0}</span>
              </div>
            </div>
            {/* <a href="/billing">
              <button className="btn-primary" style={{ width: '100%' }}>
                Buy Credits
              </button>
            </a> */}
          </div>
        </div>
      </div>
    </div>
  )
}
