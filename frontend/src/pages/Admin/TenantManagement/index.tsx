import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Search, User as UserIcon, Plus, ShieldCheck } from 'lucide-react'
import TopBar from '../../../components/TopBar'
import { Modal } from '../../../components/ui'
import { adminApi, type TenantAdminData } from '../../../api/admin'

/* ═══════════════════════════════════════════ */
/*          TENANT MANAGEMENT PAGE            */
/* ═══════════════════════════════════════════ */
export default function TenantManagementPage() {
  const navigate = useNavigate()
  const [tenants, setTenants] = useState<TenantAdminData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  /* Add Credits modal state */
  const [creditsTenant, setCreditsTenant] = useState<TenantAdminData | null>(null)
  const [creditsAmount, setCreditsAmount] = useState('')
  const [creditsDescription, setCreditsDescription] = useState('')
  const [creditsLoading, setCreditsLoading] = useState(false)
  const [creditsError, setCreditsError] = useState<string | null>(null)

  const fetchTenants = () => {
    setLoading(true)
    adminApi
      .listTenants()
      .then(setTenants)
      .catch((err) => setError(err?.detail || 'Failed to load tenants'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchTenants()
  }, [])

  const filteredTenants = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const openCreditsModal = (tenant: TenantAdminData) => {
    setCreditsTenant(tenant)
    setCreditsAmount('')
    setCreditsDescription('Admin credit grant')
    setCreditsError(null)
  }

  const closeCreditsModal = () => {
    setCreditsTenant(null)
    setCreditsAmount('')
    setCreditsDescription('')
    setCreditsError(null)
  }

  const handleAddCredits = async () => {
    if (!creditsTenant) return
    const amount = parseFloat(creditsAmount)
    if (isNaN(amount) || amount <= 0) {
      setCreditsError('Enter a valid amount greater than 0')
      return
    }
    setCreditsLoading(true)
    setCreditsError(null)
    try {
      await adminApi.addCredits(creditsTenant.id, amount, creditsDescription || 'Admin credit grant')
      closeCreditsModal()
      fetchTenants()
    } catch (err: unknown) {
      const e = err as { detail?: string }
      setCreditsError(e?.detail || 'Failed to add credits')
    } finally {
      setCreditsLoading(false)
    }
  }

  if (loading) {
    return (
      <div>
        <TopBar title="Tenant Management" />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 300 }}>
          <div
            style={{
              width: 28,
              height: 28,
              border: '3px solid var(--color-border)',
              borderTopColor: 'var(--color-accent)',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <TopBar title="Tenant Management" />
        <div style={{ padding: 32, color: 'var(--color-error)', fontSize: 14 }}>{error}</div>
      </div>
    )
  }

  return (
    <div>
      <TopBar title="Tenant Management" />

      <div style={{ padding: 32 }} className="animate-fade-in">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="btn-ghost" style={{ padding: 8 }} onClick={() => navigate('/admin')}>
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 2 }}>All Tenants</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{tenants.length} registered</p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            background: 'var(--color-bg-input)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            marginBottom: 20,
            maxWidth: 400,
          }}
        >
          <Search size={15} color="var(--color-text-muted)" />
          <input
            className="input-field"
            style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', padding: 0, fontSize: 14 }}
            placeholder="Search by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Table */}
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Tenant', 'Email', 'Total Calls', 'Credits Balance', 'Joined', 'Actions'].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--color-text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      borderBottom: '1px solid var(--color-border)',
                      background: 'var(--color-bg-input)',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No tenants found
                  </td>
                </tr>
              ) : (
                filteredTenants.map((tenant) => (
                  <tr
                    key={tenant.id}
                    onClick={() => navigate(`/admin/tenants/${tenant.id}`)}
                    style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s ease', cursor: 'pointer' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-card-hover)' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                  >
                    {/* Name */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: tenant.is_admin ? 'rgba(var(--color-accent-rgb), 0.15)' : 'var(--color-bg-input)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {tenant.is_admin
                            ? <ShieldCheck size={16} color="var(--color-accent)" />
                            : <UserIcon size={16} color="var(--color-text-muted)" />
                          }
                        </div>
                        <span style={{ fontSize: 14, fontWeight: 500 }}>{tenant.name}</span>
                      </div>
                    </td>

                    {/* Email */}
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                      {tenant.email}
                    </td>

                    {/* Total Calls */}
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: tenant.total_calls > 0 ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
                        }}
                      >
                        {tenant.total_calls.toLocaleString()}
                      </span>
                    </td>

                    {/* Credits */}
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: parseFloat(tenant.credits_balance) > 0 ? 'var(--color-accent)' : 'var(--color-error)',
                        }}
                      >
                        {parseFloat(tenant.credits_balance).toFixed(2)}
                      </span>
                    </td>

                    {/* Joined */}
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                      {new Date(tenant.created_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '14px 16px' }}>
                      <button
                        className="btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', fontSize: 12 }}
                        onClick={(e) => { e.stopPropagation(); openCreditsModal(tenant) }}
                      >
                        <Plus size={13} /> Add Credits
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══ Add Credits Modal ═══ */}
      <Modal
        open={!!creditsTenant}
        onClose={closeCreditsModal}
        title={`Add Credits - ${creditsTenant?.name ?? ''}`}
        width={420}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
              Amount (credits)
            </label>
            <input
              className="input-field"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 100"
              value={creditsAmount}
              onChange={(e) => setCreditsAmount(e.target.value)}
            />
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
              Description
            </label>
            <input
              className="input-field"
              placeholder="Admin credit grant"
              value={creditsDescription}
              onChange={(e) => setCreditsDescription(e.target.value)}
            />
          </div>
          {creditsError && (
            <p style={{ fontSize: 13, color: 'var(--color-error)', margin: 0 }}>{creditsError}</p>
          )}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 4 }}>
            <button className="btn-secondary" onClick={closeCreditsModal} disabled={creditsLoading}>
              Cancel
            </button>
            <button className="btn-primary" onClick={handleAddCredits} disabled={creditsLoading}>
              {creditsLoading ? 'Adding…' : 'Add Credits'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
