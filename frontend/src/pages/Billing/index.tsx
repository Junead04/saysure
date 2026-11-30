import { useState, useEffect } from 'react'
import TopBar from '../../components/TopBar'
import { creditsApi } from '../../api/credits'
import { CREDIT_PACKAGES, PACKAGE_KEYS } from '../../lib/constants'
import { formatDate } from '../../lib/utils'
import { useAuthStore } from '../../stores/authStore'
import { Modal } from '../../components/ui'
import {
  Zap,
  CreditCard,
  Star,
  ShieldCheck,
  Clock,
  Activity,
} from 'lucide-react'

export default function BillingPage() {
  const tz = useAuthStore((s) => s.tenant?.timezone) || 'America/New_York'
  const [showBuyModal, setShowBuyModal] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPkg, setSelectedPkg] = useState(2)
  const [buying, setBuying] = useState(false)
  const [buyError, setBuyError] = useState('')

  const fetchData = () => {
    Promise.all([creditsApi.getCreditBalance(), creditsApi.getCreditTransactions()])
      .then(([bal, txs]) => {
        setBalance(parseFloat(bal.balance))
        setTransactions(txs)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [])

  const handleBuy = async () => {
    setBuying(true)
    setBuyError('')
    try {
      const result = await creditsApi.purchaseCredits(PACKAGE_KEYS[selectedPkg])
      setBalance(parseFloat(result.balance))
      setShowBuyModal(false)
      fetchData()
    } catch (err: any) {
      setBuyError(err?.detail || 'Purchase failed')
    } finally {
      setBuying(false)
    }
  }

  const balanceDisplay = balance !== null ? balance.toFixed(2) : '...'
  const usageTransactions = transactions.filter((t: any) => t.type === 'usage')
  const totalUsed = usageTransactions.reduce((sum: number, t: any) => sum + Math.abs(parseFloat(t.amount)), 0)

  return (
    <div>
      <TopBar title="Billing & Credits" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20, marginBottom: 28 }}>
          <div className="glass-card" style={{ padding: 24, background: 'linear-gradient(135deg, var(--color-accent-light) 0%, var(--color-info-light) 100%)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Zap size={18} color="var(--color-accent)" />
              <span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Available Credits</span>
            </div>
            <div style={{ fontSize: 36, fontWeight: 800, marginBottom: 4, letterSpacing: '-0.02em' }}>{loading ? '...' : balanceDisplay}</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 16 }}>minutes remaining</div>
            <div style={{ height: 6, background: 'var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
              <div style={{ width: balance !== null ? `${Math.min((balance / 100) * 100, 100)}%` : '0%', height: '100%', background: 'var(--color-accent)', borderRadius: 6 }} />
            </div>
          </div>
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}><Activity size={18} color="var(--color-info)" /><span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Total Used</span></div>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 4 }}>{totalUsed.toFixed(2)}</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>credits consumed</div>
          </div>
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}><Clock size={18} color="var(--color-warning)" /><span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Total Calls</span></div>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 4 }}>{usageTransactions.length}</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>billed calls</div>
          </div>
          <div className="glass-card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}><ShieldCheck size={18} color="var(--color-info)" /><span style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Billing</span></div>
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Per-second</div>
            {/* <button className="btn-ghost" style={{ padding: 0, fontSize: 13, color: 'var(--color-accent)' }} onClick={() => setShowBuyModal(true)}>Buy Credits →</button> */}
          </div>
        </div>

        <div className="glass-card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 600 }}>Credit History</h3>
            {/* <button className="btn-primary" onClick={() => setShowBuyModal(true)} style={{ padding: '8px 20px' }}><Zap size={14} /> Buy Credits</button> */}
          </div>
          {loading ? (
            <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>Loading...</p>
          ) : transactions.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 32 }}>No transactions yet</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Date', 'Type', 'Amount', 'Balance After', 'Description'].map((h) => (
                    <th key={h} style={{ textAlign: 'left', padding: '12px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx: any) => (
                  <tr key={tx.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{formatDate(tx.created_at, tz)}</td>
                    <td style={{ padding: '14px 12px' }}><span className={`badge ${tx.type === 'usage' ? 'badge-warning' : tx.type === 'bonus' ? 'badge-success' : 'badge-info'}`}>{tx.type}</span></td>
                    <td style={{ padding: '14px 12px', fontSize: 14, fontWeight: 600, color: parseFloat(tx.amount) < 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>{parseFloat(tx.amount) > 0 ? '+' : ''}{parseFloat(tx.amount).toFixed(4)}</td>
                    <td style={{ padding: '14px 12px', fontSize: 13 }}>{parseFloat(tx.balance_after).toFixed(4)}</td>
                    <td style={{ padding: '14px 12px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{tx.description || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal open={showBuyModal} onClose={() => setShowBuyModal(false)} title="Buy Credits" width={600}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 28 }}>
          {CREDIT_PACKAGES.map((pkg) => (
            <div key={pkg.id} onClick={() => setSelectedPkg(pkg.id)} style={{ padding: 20, borderRadius: 'var(--radius-md)', border: selectedPkg === pkg.id ? '2px solid var(--color-accent)' : '1px solid var(--color-border)', background: selectedPkg === pkg.id ? 'var(--color-accent-light)' : 'var(--color-bg-input)', cursor: 'pointer', position: 'relative', textAlign: 'center', transition: 'all 0.2s ease' }}>
              {pkg.popular && (
                <div style={{ position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)', padding: '2px 12px', background: 'var(--color-accent)', borderRadius: 20, fontSize: 11, fontWeight: 700, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
                  <Star size={10} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 3 }} /> Most Popular
                </div>
              )}
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>{pkg.name}</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 4 }}>{pkg.price}</div>
              <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 4 }}>{pkg.credits.toLocaleString()} credits</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{pkg.minutes} · {pkg.perMinute}/min</div>
            </div>
          ))}
        </div>
        {buyError && <p style={{ color: 'var(--color-danger)', fontSize: 14, marginBottom: 12, textAlign: 'center' }}>{buyError}</p>}
        <button className="btn-primary" style={{ width: '100%', padding: '14px 20px', fontSize: 16 }} onClick={handleBuy} disabled={buying}>
          <Zap size={18} /> {buying ? 'Processing...' : `Add ${CREDIT_PACKAGES.find(p => p.id === selectedPkg)?.credits.toLocaleString()} Credits`}
        </button>
      </Modal>
    </div>
  )
}
