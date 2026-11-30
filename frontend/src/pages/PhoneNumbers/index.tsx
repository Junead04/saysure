import { useState, useEffect, useCallback } from 'react'
import TopBar from '../../components/TopBar'
import { phoneNumbersApi } from '../../api/phoneNumbers'
import { agentsApi } from '../../api/agents'
import { formatDateShort } from '../../lib/utils'
import { useAuthStore } from '../../stores/authStore'
import {
  Search,
  Phone,
  ShoppingCart,
  ToggleLeft,
  ToggleRight,
  Trash2,
  MapPin,
  Plus,
} from 'lucide-react'

export default function PhoneNumbersPage() {
  const tz = useAuthStore((s) => s.tenant?.timezone) || 'America/New_York'
  const [showSearch, setShowSearch] = useState(false)
  const [phoneNumbers, setPhoneNumbers] = useState<any[]>([])
  const [availableNumbers, setAvailableNumbers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [numberType, setNumberType] = useState('Landline')
  const [region, setRegion] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [agents, setAgents] = useState<any[]>([])

  const fetchNumbers = useCallback(async () => {
    try {
      const data = await phoneNumbersApi.getPhoneNumbers()
      setPhoneNumbers(data)
    } catch (err) {
      console.error('Failed to fetch phone numbers:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchAgents = useCallback(async () => {
    try {
      const data = await agentsApi.getAgents()
      setAgents(data)
    } catch (err) {
      console.error('Failed to fetch agents:', err)
    }
  }, [])

  useEffect(() => {
    fetchNumbers()
    fetchAgents()
  }, [fetchNumbers, fetchAgents])

  const handleAssignAgent = async (number: string, agentId: string) => {
    setActionLoading(number)
    try {
      if (agentId) {
        await phoneNumbersApi.assignAgent(number, { agent_id: agentId })
      }
      await fetchNumbers()
    } catch (err) {
      console.error('Failed to assign agent:', err)
    } finally {
      setActionLoading(null)
    }
  }

  const handleSearch = async () => {
    setSearching(true)
    try {
      const params: Record<string, string> = { number_type: numberType }
      if (region.trim()) params.region = region.trim()
      const data = await phoneNumbersApi.searchAvailable(params)
      setAvailableNumbers(data)
    } catch (err) {
      console.error('Failed to search numbers:', err)
    } finally {
      setSearching(false)
    }
  }

  const handleBuy = async (num: any) => {
    setActionLoading(num.phone_number)
    try {
      await phoneNumbersApi.purchaseNumber({
        phone_number: num.phone_number,
        upfront_cost: num.upfront_cost ?? null,
        monthly_cost: num.monthly_cost ?? null,
      })
      await fetchNumbers()
      setAvailableNumbers((prev) => prev.filter((n: any) => n.phone_number !== num.phone_number))
    } catch (err) {
      console.error('Failed to purchase number:', err)
    } finally {
      setActionLoading(null)
    }
  }

  const handleToggle = async (number: string) => {
    setActionLoading(number)
    try {
      await phoneNumbersApi.toggleNumber(number)
      await fetchNumbers()
    } catch (err) {
      console.error('Failed to toggle number:', err)
    } finally {
      setActionLoading(null)
    }
  }

  const handleDelete = async (number: string) => {
    setActionLoading(number)
    try {
      await phoneNumbersApi.deleteNumber(number)
      await fetchNumbers()
    } catch (err) {
      console.error('Failed to delete number:', err)
    } finally {
      setActionLoading(null)
    }
  }

  return (
    <div>
      <TopBar title="Phone Numbers" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>Manage Your Numbers</h3>
            <p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Purchase phone numbers and assign them to your voice AI agents</p>
          </div>
          <button className="btn-primary" onClick={() => setShowSearch(!showSearch)}><Plus size={16} /> Buy New Number</button>
        </div>

        {showSearch && (
          <div className="glass-card animate-fade-in" style={{ padding: 24, marginBottom: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
              <button className="btn-ghost" style={{ fontSize: 13 }} onClick={() => { setShowSearch(false); setAvailableNumbers([]) }}>
                ← Back to My Numbers
              </button>
              <h4 style={{ fontSize: 16, fontWeight: 600 }}>Search Available Numbers</h4>
            </div>
            <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Number Type</label>
                <select className="input-field" style={{ cursor: 'pointer' }} value={numberType} onChange={(e) => setNumberType(e.target.value)}>
                  <option value="Landline">Landline</option>
                  <option value="Mobile">Mobile</option>
                  <option value="TollFree">TollFree</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Region (optional)</label>
                <input className="input-field" type="text" placeholder="e.g. Mumbai" value={region} onChange={(e) => setRegion(e.target.value)} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button className="btn-primary" onClick={handleSearch} disabled={searching}>
                  <Search size={16} /> {searching ? 'Searching...' : 'Search Indian Numbers'}
                </button>
              </div>
            </div>
            {searching ? (
              <p style={{ textAlign: 'center', color: 'var(--color-text-secondary)', padding: 20 }}>Searching available numbers...</p>
            ) : availableNumbers.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                {availableNumbers.map((num: any) => (
                  <div key={num.phone_number} style={{ padding: 16, background: 'var(--color-bg-input)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 600, fontFamily: 'monospace', marginBottom: 4 }}>{num.phone_number}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-text-secondary)' }}><MapPin size={12} /> {num.region || 'Unknown'}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      {num.upfront_credits != null && <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 2 }}>{num.upfront_credits} credits upfront</div>}
                      {num.monthly_credits != null && <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-accent)', marginBottom: 6 }}>{num.monthly_credits} credits/mo</div>}
                      <button className="btn-primary" style={{ padding: '6px 16px', fontSize: 13 }} onClick={() => handleBuy(num)} disabled={actionLoading === num.phone_number}>
                        <ShoppingCart size={14} /> {actionLoading === num.phone_number ? 'Buying...' : 'Buy'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 20, fontSize: 14 }}>Click "Search" to find available numbers</p>
            )}
          </div>
        )}

        <div className="glass-card" style={{ padding: 24 }}>
          <h4 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>My Numbers</h4>
          {loading ? (
            <p style={{ textAlign: 'center', color: 'var(--color-text-secondary)', padding: 32 }}>Loading phone numbers...</p>
          ) : phoneNumbers.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32, fontSize: 14 }}>No phone numbers yet</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Number', 'Status', 'Assigned Agent', 'Purchased', 'Actions'].map((h) => (
                    <th key={h} style={{ textAlign: 'left', padding: '12px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {phoneNumbers.map((num: any) => (
                  <tr key={num.number} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Phone size={16} color="var(--color-accent)" />
                        </div>
                        <span style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: 14 }}>{num.number}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }} onClick={() => handleToggle(num.number)}>
                        {num.is_active ? <ToggleRight size={22} color="var(--color-success)" /> : <ToggleLeft size={22} color="var(--color-text-muted)" />}
                        <span className={`badge ${num.is_active ? 'badge-success' : 'badge-neutral'}`}>{num.is_active ? 'active' : 'inactive'}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 12px' }}>
                      <select className="input-field" style={{ padding: '6px 10px', fontSize: 13, cursor: 'pointer', minWidth: 150 }} value={num.agent_id || ''} onChange={(e) => handleAssignAgent(num.number, e.target.value)} disabled={actionLoading === num.number}>
                        <option value="">Unassigned</option>
                        {agents.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: '14px 12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{formatDateShort(num.created_at, tz)}</td>
                    <td style={{ padding: '14px 12px' }}>
                      <button className="btn-ghost" style={{ color: 'var(--color-danger)', padding: '6px 10px' }} onClick={() => handleDelete(num.number)} disabled={actionLoading === num.number}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
