import { useState, useEffect } from 'react'
import TopBar from '../../components/TopBar'
import { agentsApi } from '../../api/agents'
import { integrationsApi } from '../../api/integrations'
import AgentEditor from './AgentEditor'
import {
  Bot,
  Plus,
  Trash2,
  Pencil,
} from 'lucide-react'

export default function AgentsPage() {
  const [agents, setAgents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'list' | 'edit'>('list')
  const [editingAgent, setEditingAgent] = useState<any>(null)
  const [snowCredentials, setSnowCredentials] = useState<any[]>([])

  const fetchAgents = async () => {
    setLoading(true)
    try {
      const data = await agentsApi.getAgents()
      setAgents(data)
    } catch (err) {
      console.error('Failed to fetch agents:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchSnowCredentials = async () => {
    try {
      const data = await integrationsApi.getSnowList()
      setSnowCredentials(data)
    } catch { setSnowCredentials([]) }
  }

  useEffect(() => {
    fetchAgents()
    fetchSnowCredentials()
  }, [])

  const handleNewAgent = () => {
    setEditingAgent(null)
    setView('edit')
  }

  const handleEditAgent = (agent: any) => {
    setEditingAgent(agent)
    setView('edit')
  }

  const handleDelete = async (agentId: string) => {
    if (!confirm('Are you sure you want to delete this agent?')) return
    try {
      await agentsApi.deleteAgent(agentId)
      await fetchAgents()
      if (editingAgent?.id === agentId) {
        setView('list')
      }
    } catch (err) {
      console.error('Failed to delete agent:', err)
    }
  }

  const handleSaved = () => {
    fetchAgents()
  }

  // ─── LIST VIEW ───────────────────────────────────────────
  if (view === 'list') {
    return (
      <div>
        <TopBar title="Agents" />
        <div style={{ padding: 32 }} className="animate-fade-in">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>Voice AI Agents</h3>
              <p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>
                Create and configure AI agents for your phone lines
              </p>
            </div>
            <button className="btn-primary" onClick={handleNewAgent}>
              <Plus size={16} /> Create Agent
            </button>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--color-text-muted)' }}>Loading agents...</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>

              {/* Create Agent Card */}
              <div
                className="glass-card"
                style={{
                  padding: 24, cursor: 'pointer', transition: 'all 0.2s ease',
                  border: '2px dashed var(--color-border)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  minHeight: 140, gap: 12,
                }}
                onClick={handleNewAgent}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--color-accent)'
                  e.currentTarget.style.background = 'var(--color-accent-light)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--color-border)'
                  e.currentTarget.style.background = ''
                }}
              >
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Plus size={22} color="var(--color-accent)" />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Create Agent</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Set up a new voice AI agent</div>
                </div>
              </div>

              {agents.map((agent) => (
                <div
                  key={agent.id}
                  className="glass-card"
                  style={{ padding: 24, cursor: 'pointer', transition: 'all 0.2s ease' }}
                  onClick={() => handleEditAgent(agent)}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--color-accent)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--color-border)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Bot size={22} color="var(--color-accent)" />
                      </div>
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 600 }}>{agent.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          Voice: {agent.voice || 'Default'} · {agent.language || 'en-US'}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn-ghost" style={{ padding: 6 }} onClick={(e) => { e.stopPropagation(); handleEditAgent(agent) }}>
                        <Pencil size={14} />
                      </button>
                      <button className="btn-ghost" style={{ padding: 6, color: 'var(--color-danger)' }} onClick={(e) => { e.stopPropagation(); handleDelete(agent.id) }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {agent.system_prompt && (
                    <p style={{
                      fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.5,
                      overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                    }}>
                      {agent.system_prompt}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ─── EDIT VIEW ───────────────────────────────────────────
  return (
    <AgentEditor
      agent={editingAgent}
      snowCredentials={snowCredentials}
      onBack={() => setView('list')}
      onSaved={handleSaved}
    />
  )
}
