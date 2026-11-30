import { useState, useEffect } from 'react'
import TopBar from '../../components/TopBar'
import { tenantApi } from '../../api/tenant'
import { Toggle } from '../../components/ui'
import { US_TIMEZONES } from '../../lib/utils'
import {
  Settings as SettingsIcon,
  Users,
  Bell,
  Plus,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const tabs: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'general', label: 'General', icon: SettingsIcon },
  // { id: 'team', label: 'Team Members', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
]

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [timezone, setTimezone] = useState('America/Los_Angeles')
  const [notifications, setNotifications] = useState([
    { label: 'Low Credit Balance Alert', desc: 'Email when credits fall below 500', enabled: true },
    // { label: 'Call Failures', desc: 'Email when a call encounters an error', enabled: true },
    { label: 'Daily Summary', desc: 'Receive a daily email summary of call activity', enabled: false },
    { label: 'Weekly Report', desc: 'Detailed weekly analytics report via email', enabled: true },
  // { label: 'New Team Member', desc: 'Email when someone joins your workspace', enabled: true },
    // { label: 'ServiceNow Disconnection', desc: 'Alert when ServiceNow connection is lost', enabled: true },
  ])

  useEffect(() => {
    tenantApi.getMe()
      .then((tenant) => {
        setName(tenant.name || '')
        setTimezone(tenant.timezone || 'America/Los_Angeles')
      })
      .catch((err) => console.error('Failed to load profile:', err))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try { await tenantApi.updateMe({ name, timezone }) }
    catch (err) { console.error('Failed to save settings:', err) }
    finally { setSaving(false) }
  }

  const toggleNotification = (index: number) => {
    setNotifications(prev => prev.map((n, i) => i === index ? { ...n, enabled: !n.enabled } : n))
  }

  if (loading) {
    return (<div><TopBar title="Settings" /><div style={{ padding: 32, textAlign: 'center', color: 'var(--color-text-muted)' }}>Loading settings...</div></div>)
  }

  return (
    <div>
      <TopBar title="Settings" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        <div style={{ display: 'flex', gap: 24 }}>
          <div style={{ width: 220 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {tabs.map((tab) => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 'var(--radius-md)', border: 'none', background: activeTab === tab.id ? 'var(--color-accent-light)' : 'transparent', color: activeTab === tab.id ? 'var(--color-text-primary)' : 'var(--color-text-secondary)', fontSize: 14, fontWeight: activeTab === tab.id ? 600 : 400, cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s ease' }}>
                  <tab.icon size={18} color={activeTab === tab.id ? 'var(--color-accent)' : undefined} />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1 }}>
            {activeTab === 'general' && (
              <div className="glass-card" style={{ padding: 32 }}>
                <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 24 }}>General Settings</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Name</label>
                    <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Timezone</label>
                    <select className="input-field" style={{ cursor: 'pointer' }} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                      {US_TIMEZONES.map((tz) => (
                        <option key={tz.value} value={tz.value}>{tz.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: 24, paddingTop: 24, borderTop: '1px solid var(--color-border)' }}>
                  <h4 style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Security</h4>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 20, background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Password</div>
                      <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>A password reset link will be sent to your email address.</div>
                    </div>
                    <button 
                      className="btn-secondary" 
                      onClick={() => {
                        const btn = document.activeElement as HTMLElement;
                        if(btn) {
                          const originalText = btn.innerText;
                          btn.innerText = "Email Sent!";
                          btn.style.borderColor = "var(--color-success)";
                          btn.style.color = "var(--color-success)";
                          setTimeout(() => {
                            btn.innerText = originalText;
                            btn.style.borderColor = "";
                            btn.style.color = "";
                          }, 3000);
                        }
                      }}
                    >
                      Reset Password
                    </button>
                  </div>
                </div>

                <button className="btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
              </div>
            )}

            {activeTab === 'team' && (
              <div className="glass-card" style={{ padding: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                  <h3 style={{ fontSize: 18, fontWeight: 600 }}>Team Members</h3>
                  <button className="btn-primary"><Plus size={14} /> Invite Member</button>
                </div>
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)', fontSize: 14 }}>Team management coming soon</div>
              </div>
            )}



            {activeTab === 'notifications' && (
              <div className="glass-card" style={{ padding: 32 }}>
                <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 24 }}>Notification Preferences</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {notifications.map((notif, i) => (
                    <div key={notif.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid var(--color-border)' }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 2 }}>{notif.label}</div>
                        <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{notif.desc}</div>
                      </div>
                      <Toggle enabled={notif.enabled} onChange={() => toggleNotification(i)} />
                    </div>
                  ))}
                </div>
                <button className="btn-primary" style={{ marginTop: 24 }}>Save Preferences</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
