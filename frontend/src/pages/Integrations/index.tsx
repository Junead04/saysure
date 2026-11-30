import { useState, useEffect } from 'react'
import TopBar from '../../components/TopBar'
import { integrationsApi } from '../../api/integrations'
import { formatDate } from '../../lib/utils'
import { useAuthStore } from '../../stores/authStore'
import { Check, Globe, Unplug, RefreshCw, Plus, Trash2, AlertCircle, X } from 'lucide-react'

export default function IntegrationsPage() {
  const tz = useAuthStore((s) => s.tenant?.timezone) || 'America/New_York'
  const [credentials, setCredentials] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [instanceUrl, setInstanceUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [authMethod, setAuthMethod] = useState<'api_key' | 'basic_auth'>('api_key')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, any>>({})

  const fetchCredentials = async () => {
    try {
      const data = await integrationsApi.getSnowList()
      setCredentials(data)
    } catch {
      setCredentials([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCredentials() }, [])

  const handleConnect = async () => {
    if (!instanceUrl.trim()) {
      setError('Instance URL is required')
      return
    }

    if (authMethod === 'api_key' && !apiKey.trim()) {
      setError('API key is required')
      return
    }

    if (authMethod === 'basic_auth' && (!username.trim() || !password.trim())) {
      setError('Username and password are required')
      return
    }

    setConnecting(true)
    setError('')
    try {
      const url = instanceUrl.startsWith('http') ? instanceUrl.trim() : `https://${instanceUrl.trim()}`
      const payload: Record<string, string> = {
        name: name.trim() || 'Default',
        instance_url: url,
      }

      if (authMethod === 'api_key') {
        payload.api_key = apiKey.trim()
      } else {
        payload.username = username.trim()
        payload.password = password.trim()
      }

      await integrationsApi.connectSnow(payload)
      setShowForm(false)
      setName(''); setInstanceUrl(''); setApiKey(''); setUsername(''); setPassword('')
      await fetchCredentials()
    } catch (err: any) {
      setError(err?.detail || 'Failed to connect')
    } finally {
      setConnecting(false)
    }
  }

  const handleTest = async (id: string) => {
    setTestingId(id)
    try {
      const result = await integrationsApi.testSnow(id)
      setTestResults((prev) => ({ ...prev, [id]: result }))
    } catch (err: any) {
      setTestResults((prev) => ({ ...prev, [id]: { success: false, message: err?.detail || 'Test failed' } }))
    } finally {
      setTestingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to disconnect this ServiceNow instance?')) return
    try {
      await integrationsApi.disconnectSnow(id)
      await fetchCredentials()
    } catch (err) {
      console.error('Failed to disconnect:', err)
    }
  }

  if (loading) {
    return (<div><TopBar title="Integrations" /><div style={{ padding: 32, textAlign: 'center', color: 'var(--color-text-muted)' }}>Loading...</div></div>)
  }

  return (
    <div>
      <TopBar title="Integrations" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>ServiceNow Integrations</h3>
            <p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Connect ServiceNow instances and assign them to agents for ticket management</p>
          </div>
          <button className="btn-primary" onClick={() => setShowForm(!showForm)}><Plus size={16} /> Add Connection</button>
        </div>

        {showForm && (
          <div className="glass-card animate-fade-in" style={{ padding: 24, marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <h4 style={{ fontSize: 16, fontWeight: 600 }}>New ServiceNow Connection</h4>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => { setShowForm(false); setError('') }}><X size={18} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Connection Name</label>
                <input className="input-field" placeholder="e.g. Production, Dev" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Instance URL</label>
                <input className="input-field" placeholder="https://yourcompany.service-now.com" value={instanceUrl} onChange={(e) => setInstanceUrl(e.target.value)} />
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 8, color: 'var(--color-text-secondary)' }}>Authentication Method</label>
              <div style={{ display: 'flex', gap: 12 }}>
                <button
                  type="button"
                  className={authMethod === 'api_key' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, fontSize: 13 }}
                  onClick={() => setAuthMethod('api_key')}
                >
                  API Key
                </button>
                <button
                  type="button"
                  className={authMethod === 'basic_auth' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1, fontSize: 13 }}
                  onClick={() => setAuthMethod('basic_auth')}
                >
                  Username & Password
                </button>
              </div>
            </div>
            {authMethod === 'api_key' ? (
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>API Key</label>
                <input className="input-field" type="password" placeholder="Enter your ServiceNow API key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Username</label>
                  <input className="input-field" type="text" placeholder="ServiceNow username" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Password</label>
                  <input className="input-field" type="password" placeholder="ServiceNow password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              </>
            )}
            {error && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 14, color: 'var(--color-danger)' }}><AlertCircle size={16} /> {error}</div>}
            <button className="btn-primary" onClick={handleConnect} disabled={connecting}><Unplug size={16} /> {connecting ? 'Connecting...' : 'Connect'}</button>
          </div>
        )}

        {credentials.length === 0 ? (
          <div className="glass-card" style={{ padding: 60, textAlign: 'center' }}>
            <Globe size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
            <h4 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No ServiceNow connections</h4>
            <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginBottom: 20 }}>Add a ServiceNow connection to enable AI-powered ticket management</p>
            <button className="btn-primary" onClick={() => setShowForm(true)}><Plus size={16} /> Add Connection</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {credentials.map((cred) => (
              <div key={cred.id} className="glass-card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-success-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Check size={22} color="var(--color-success)" />
                    </div>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>{cred.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{cred.instance_url}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-secondary" style={{ fontSize: 13, padding: '6px 14px' }} onClick={() => handleTest(cred.id)} disabled={testingId === cred.id}>
                      <RefreshCw size={14} /> {testingId === cred.id ? 'Testing...' : 'Test'}
                    </button>
                    <button className="btn-ghost" style={{ padding: 6, color: 'var(--color-danger)' }} onClick={() => handleDelete(cred.id)}><Trash2 size={14} /></button>
                  </div>
                </div>
                {testResults[cred.id] && (
                  <div style={{ padding: 10, marginBottom: 12, borderRadius: 'var(--radius-md)', background: testResults[cred.id].success ? 'var(--color-success-light)' : 'var(--color-danger-light)', color: testResults[cred.id].success ? 'var(--color-success)' : 'var(--color-danger)', fontSize: 13, fontWeight: 500 }}>
                    {testResults[cred.id].message}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 24, fontSize: 13, color: 'var(--color-text-muted)' }}>
                  <span>ID: <code style={{ fontSize: 12 }}>{cred.id}</code></span>
                  <span>Connected: {formatDate(cred.created_at, tz)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {credentials.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 24 }}>
            {[
              { title: 'Create Incidents', desc: 'AI can create new tickets on behalf of callers' },
              { title: 'Query Tickets', desc: 'AI can look up ticket status for callers' },
              { title: 'Update Tickets', desc: 'AI can add notes and update ticket status' },
            ].map((cap) => (
              <div key={cap.title} className="glass-card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 24, height: 24, borderRadius: 6, background: 'var(--color-success-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Check size={14} color="var(--color-success)" />
                  </div>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{cap.title}</span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{cap.desc}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
