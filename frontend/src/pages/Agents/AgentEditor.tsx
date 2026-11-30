import { useState, useEffect, useRef } from 'react'
import TopBar from '../../components/TopBar'
import { agentsApi } from '../../api/agents'
import { formatFileSize } from '../../lib/utils'
import {
  Bot,
  Save,
  Play,
  Upload,
  FileText,
  Loader,
  CheckCircle2,
  Volume2,
  AlertTriangle,
  PhoneForwarded,
  MessageSquare,
  BookOpen,
  Globe,
  Trash2,
  ArrowLeft,
  Clock,
} from 'lucide-react'
import { Toggle } from '../../components/ui'

interface AgentEditorProps {
  agent: any
  snowCredentials: any[]
  onBack: () => void
  onSaved: () => void
}

export default function AgentEditor({ agent: editingAgent, snowCredentials, onBack, onSaved }: AgentEditorProps) {
  const [name, setName] = useState('')
  const [language, setLanguage] = useState('en-US')
  const [selectedVoice, setSelectedVoice] = useState('Kore')
  const [accent, setAccent] = useState('')
  const [greeting, setGreeting] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [saving, setSaving] = useState(false)
  const [selectedSnowId, setSelectedSnowId] = useState('')
  const [silenceTimeout, setSilenceTimeout] = useState(60)
  const [checkInInterval, setCheckInInterval] = useState(15)
  const [maxCallDuration, setMaxCallDuration] = useState(300)
  const [kbDocuments, setKbDocuments] = useState<any[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [currentAgent, setCurrentAgent] = useState<any>(editingAgent)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingAgent) {
      setName(editingAgent.name || '')
      setLanguage(editingAgent.language || 'en-US')
      setSelectedVoice(editingAgent.voice || 'Kore')
      setAccent(editingAgent.accent || '')
      setGreeting(editingAgent.greeting || '')
      setSystemPrompt(editingAgent.system_prompt || '')
      setSelectedSnowId(editingAgent.servicenow_credential_id || '')
      setSilenceTimeout(editingAgent.silence_timeout_seconds || 60)
      setCheckInInterval(editingAgent.check_in_interval_seconds || 15)
      setMaxCallDuration(editingAgent.max_call_duration_seconds || 300)
      setCurrentAgent(editingAgent)
      fetchKbDocs(editingAgent.id)
    } else {
      setName('')
      setLanguage('en-US')
      setSelectedVoice('Kore')
      setAccent('')
      setGreeting('')
      setSystemPrompt('')
      setSelectedSnowId('')
      setSilenceTimeout(60)
      setCheckInInterval(15)
      setMaxCallDuration(300)
      setKbDocuments([])
      setCurrentAgent(null)
    }
  }, [editingAgent])

  const fetchKbDocs = async (agentId: string) => {
    setKbLoading(true)
    try {
      const docs = await agentsApi.getKbDocs(agentId) as any[]
      setKbDocuments(docs)
    } catch {
      setKbDocuments([])
    } finally {
      setKbLoading(false)
    }
  }

  const handleSave = async () => {
    setSaveError('')
    setSaveSuccess(false)
    if (!name.trim()) { setSaveError('Agent name is required'); return }

    setSaving(true)
    try {
      const data = {
        name: name.trim(),
        language,
        voice: selectedVoice,
        accent: accent.trim(),
        greeting,
        system_prompt: systemPrompt,
        silence_timeout_seconds: silenceTimeout,
        check_in_interval_seconds: checkInInterval,
        max_call_duration_seconds: maxCallDuration,
        servicenow_credential_id: selectedSnowId || null
      }
      if (currentAgent) {
        const updated = await agentsApi.updateAgent(currentAgent.id, data)
        setCurrentAgent(updated)
      } else {
        const created = await agentsApi.createAgent(data)
        setCurrentAgent(created)
        fetchKbDocs(created.id)
      }
      onSaved()
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err: any) {
      setSaveError(err?.detail || 'Failed to save agent')
    } finally {
      setSaving(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !currentAgent) return
    setUploading(true)
    try {
      await agentsApi.uploadKbDoc(currentAgent.id, file)
      await fetchKbDocs(currentAgent.id)
    } catch (err) {
      console.error('Failed to upload file:', err)
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDeleteDoc = async (docId: string) => {
    if (!currentAgent) return
    try {
      await agentsApi.deleteKbDoc(currentAgent.id, docId)
      await fetchKbDocs(currentAgent.id)
    } catch (err) {
      console.error('Failed to delete document:', err)
    }
  }

  return (
    <div>
      <TopBar title={currentAgent ? `Edit Agent` : 'Create Agent'} />
      <div style={{ padding: 32 }} className="animate-fade-in">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
          <button className="btn-ghost" onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <ArrowLeft size={16} /> Back to Agents
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {saveError && <span style={{ fontSize: 13, color: 'var(--color-danger)' }}>{saveError}</span>}
            {saveSuccess && <span style={{ fontSize: 13, color: 'var(--color-success)' }}>Saved successfully</span>}
            <button className="btn-primary" onClick={handleSave} disabled={saving || !name.trim()}>
              <Save size={16} /> {saving ? 'Saving...' : currentAgent ? 'Save Changes' : 'Create Agent'}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 24 }}>
          {/* Left Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Agent Identity */}
            <div className="glass-card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Bot size={20} color="var(--color-accent)" />
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 600 }}>Agent Identity</h4>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Agent Name</label>
                  <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nova, Atlas" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Language</label>
                  <select className="input-field" style={{ cursor: 'pointer' }} value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="en-US">English (US)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                  </select>
                </div>
              </div>

              {/* Voice Selection */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 10, color: 'var(--color-text-secondary)' }}>Voice</label>
                <div style={{ display: 'flex', gap: 0, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--color-border)', width: 'fit-content' }}>
                  {[
                    { label: 'Male', voice: 'Puck' },
                    { label: 'Female', voice: 'Kore' },
                  ].map(({ label, voice }) => {
                    const active = selectedVoice === voice
                    return (
                      <button
                        key={voice}
                        onClick={() => setSelectedVoice(voice)}
                        style={{
                          padding: '8px 28px',
                          fontSize: 14,
                          fontWeight: 500,
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          background: active ? 'var(--color-accent)' : 'var(--color-bg-input)',
                          color: active ? 'var(--color-text-btn-primary)' : 'var(--color-text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Accent */}
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Accent</label>
                <select
                  className="input-field"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  style={{ cursor: 'pointer' }}
                >
                  <option value="">None (Default)</option>
                  <option value="Southern">Southern</option>
                  <option value="New York">New York</option>
                  <option value="Boston">Boston</option>
                  <option value="Midwestern">Midwestern</option>
                  <option value="Texan">Texan</option>
                  <option value="California">California</option>
                </select>
                <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
                  The agent will be instructed to speak with this accent
                </p>
              </div>
            </div>

            {/* System Prompt */}
            <div className="glass-card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-info-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MessageSquare size={20} color="var(--color-info)" />
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 600 }}>System Prompt</h4>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Greeting Message</label>
                <input className="input-field" value={greeting} onChange={(e) => setGreeting(e.target.value)} placeholder="Hello! How can I help you today?" />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Agent Instructions</label>
                <textarea
                  className="input-field"
                  rows={10}
                  style={{ fontFamily: "'JetBrains Mono', 'Fira Code', monospace", fontSize: 13, lineHeight: 1.7, resize: 'vertical' }}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="You are a helpful AI voice assistant..."
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{systemPrompt.length} / 2000 characters</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* ServiceNow Connection */}
            <div className="glass-card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-success-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Globe size={20} color="var(--color-success)" />
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 600 }}>ServiceNow Connection</h4>
              </div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                Assign a ServiceNow instance to this agent
              </label>
              <select className="input-field" style={{ cursor: 'pointer' }} value={selectedSnowId} onChange={(e) => setSelectedSnowId(e.target.value)}>
                <option value="">None</option>
                {snowCredentials.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.instance_url}</option>
                ))}
              </select>
              {snowCredentials.length === 0 && (
                <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 8 }}>
                  No ServiceNow connections yet. Add one in the Integrations page.
                </p>
              )}
            </div>

            {/* Call Timeout Settings */}
            <div className="glass-card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-warning-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={20} color="var(--color-warning)" />
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 600 }}>Call Timeout Settings</h4>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                    Silence Timeout (seconds)
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    value={silenceTimeout}
                    onChange={(e) => setSilenceTimeout(Math.max(10, Math.min(60, parseInt(e.target.value) || 60)))}
                    min="10"
                    max="60"
                  />
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
                    Disconnect call after this many seconds of user silence (10-60s)
                  </p>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                    Check-in Interval (seconds)
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    value={checkInInterval}
                    onChange={(e) => setCheckInInterval(Math.max(5, Math.min(20, parseInt(e.target.value) || 15)))}
                    min="5"
                    max="20"
                  />
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
                    Send check-in nudge every N seconds during silence (5-20s)
                  </p>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                    Maximum Call Duration (seconds)
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    value={maxCallDuration}
                    onChange={(e) => setMaxCallDuration(Math.max(60, Math.min(600, parseInt(e.target.value) || 300)))}
                    min="60"
                    max="600"
                  />
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4 }}>
                    Disconnect call after this total duration regardless of activity (60-600s / 1-10 min)
                  </p>
                </div>
              </div>
            </div>

            {/* Escalation Rules
            <div className="glass-card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--color-warning-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <AlertTriangle size={20} color="var(--color-warning)" />
                </div>
                <h4 style={{ fontSize: 16, fontWeight: 600 }}>Escalation Rules</h4>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {[
                  { label: 'Auto-escalate after failed attempts', desc: 'Transfer to human after 3 unsuccessful resolutions', enabled: true },
                  { label: 'Escalate on negative sentiment', desc: 'Transfer when caller frustration is detected', enabled: true },
                  { label: 'Escalate on explicit request', desc: 'Transfer when caller asks for a human agent', enabled: true },
                ].map((rule) => (
                  <div key={rule.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', background: 'var(--color-bg-input)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 2 }}>{rule.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{rule.desc}</div>
                    </div>
                    <Toggle enabled={rule.enabled} />
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Escalation Phone Number</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PhoneForwarded size={16} color="var(--color-text-muted)" />
                  <input className="input-field" placeholder="+1 (555) 000-0000" />
                </div>
              </div>
            </div> */}

            {/* Test Agent */}
            <div className="glass-card" style={{ padding: 24, textAlign: 'center' }}>
              <Volume2 size={28} color="var(--color-accent)" style={{ marginBottom: 12 }} />
              <h4 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Test Your Agent</h4>
              <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 16 }}>
                Preview how your agent will sound and respond
              </p>
              <button className="btn-primary" style={{ padding: '12px 32px' }}>
                <Play size={16} /> Start Test Call
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
