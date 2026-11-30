import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import TopBar from '../../components/TopBar'
import { callLogsApi } from '../../api/callLogs'
import { agentsApi } from '../../api/agents'
import type { Agent } from '../../types'
import { formatDate, formatDuration } from '../../lib/utils'
import { useAuthStore } from '../../stores/authStore'
import {
  Search,
  Filter,
  X,
  Play,
  Pause,
  Download,
  Clock,
  User,
  Bot,
  ChevronRight,
  ChevronDown,
  Calendar,
  SkipBack,
  SkipForward,
} from 'lucide-react'

const DATE_PRESETS: { key: string; label: string; getIso: () => string | null }[] = [
  { key: 'today', label: 'Today', getIso: () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString() } },
  { key: '7d', label: 'Last 7 days', getIso: () => new Date(Date.now() - 7 * 86400_000).toISOString() },
  { key: '30d', label: 'Last 30 days', getIso: () => new Date(Date.now() - 30 * 86400_000).toISOString() },
  { key: 'year', label: 'This year', getIso: () => new Date(new Date().getFullYear(), 0, 1).toISOString() },
  { key: 'all', label: 'All time', getIso: () => null },
]

const SENTIMENT_OPTIONS: { key: string; label: string }[] = [
  { key: '', label: 'Any' },
  { key: 'positive', label: 'Positive' },
  { key: 'neutral', label: 'Neutral' },
  { key: 'negative', label: 'Negative' },
  { key: 'unclassified', label: 'Unclassified' },
]

const SENTIMENT_CHIP_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  positive: { bg: 'var(--color-sentiment-positive-bg)', color: 'var(--color-sentiment-positive)', label: 'Positive' },
  neutral: { bg: 'var(--color-sentiment-neutral-bg)', color: 'var(--color-sentiment-neutral)', label: 'Neutral' },
  negative: { bg: 'var(--color-sentiment-negative-bg)', color: 'var(--color-sentiment-negative)', label: 'Negative' },
  unclassified: { bg: 'var(--color-sentiment-unclassified-bg)', color: 'var(--color-sentiment-unclassified)', label: 'Unclassified' },
}

export default function TranscriptsPage() {
  const tenant = useAuthStore((s) => s.tenant)
  const tz = tenant?.timezone || 'America/New_York'
  const [calls, setCalls] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCall, setSelectedCall] = useState<any>(null)
  const [callDetail, setCallDetail] = useState<any>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'transcript' | 'recording' | 'summary'>('transcript')
  const [recording, setRecording] = useState<any>(null)
  const [recordingLoading, setRecordingLoading] = useState(false)
  const [recordingError, setRecordingError] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [audioDuration, setAudioDuration] = useState(0)

  const [searchParams, setSearchParams] = useSearchParams()
  const sentimentFilter = searchParams.get('sentiment') || ''
  const datePreset = searchParams.get('date') || 'all'
  const agentFilter = searchParams.get('agent_id') || ''

  const [dateOpen, setDateOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [agents, setAgents] = useState<Agent[]>([])
  const dateRef = useRef<HTMLDivElement>(null)
  const filtersRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    agentsApi.getAgents().then(setAgents).catch(() => setAgents([]))
  }, [])

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) setDateOpen(false)
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) setFiltersOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const fetchCalls = useCallback(async (
    search?: string, sentiment?: string, startedAfter?: string | null, agentId?: string,
  ) => {
    setLoading(true)
    try {
      const params: Record<string, string> = { limit: '50', offset: '0' }
      if (search) params.search = search
      if (sentiment) params.sentiment = sentiment
      if (startedAfter) params.started_after = startedAfter
      if (agentId) params.agent_id = agentId
      const data = await callLogsApi.getCallLogs(params)
      setCalls(Array.isArray(data) ? data : [])
    } catch {
      setCalls([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const preset = DATE_PRESETS.find(p => p.key === datePreset) ?? DATE_PRESETS[DATE_PRESETS.length - 1]
    const startedAfter = preset.getIso()
    const timer = setTimeout(() => {
      fetchCalls(searchQuery || undefined, sentimentFilter || undefined, startedAfter, agentFilter || undefined)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchQuery, sentimentFilter, datePreset, agentFilter, fetchCalls])

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value); else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const clearSentimentFilter = () => updateParam('sentiment', null)

  const activeDateLabel = (DATE_PRESETS.find(p => p.key === datePreset) ?? DATE_PRESETS[DATE_PRESETS.length - 1]).label
  const activeAgent = agents.find(a => a.id === agentFilter)
  const activeFilterCount = (sentimentFilter ? 1 : 0) + (agentFilter ? 1 : 0)

  const handleSelectCall = async (call: any) => {
    setSelectedCall(call)
    setActiveTab('transcript')
    setCallDetail(null)
    setRecording(null)
    setRecordingError(false)
    setIsPlaying(false)
    setCurrentTime(0)
    setAudioDuration(0)
    setDetailLoading(true)
    try {
      const detail = await callLogsApi.getCallLog(call.id)
      setCallDetail(detail)
    } catch {
      setCallDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab !== 'recording' || !selectedCall) return
    if (recording || recordingError) return
    setRecordingLoading(true)
    callLogsApi.getRecording(selectedCall.id)
      .then((data) => { setRecording(data); setRecordingError(false) })
      .catch(() => { setRecording(null); setRecordingError(true) })
      .finally(() => setRecordingLoading(false))
  }, [activeTab, selectedCall, recording, recordingError])

  const barConfigs = useMemo(() =>
    Array.from({ length: 22 }, () => ({
      min: Math.random() * 4 + 2,
      max: Math.random() * 26 + 10,
      dur: parseFloat((0.35 + Math.random() * 0.5).toFixed(2)),
      delay: parseFloat((Math.random() * 1.2).toFixed(2)),
    }))
  , [])

  const callStartMs = selectedCall ? new Date(selectedCall.started_at).getTime() : 0

  const turns = callDetail?.transcript?.map((t: any) => {
    const elapsed = t.timestamp && callStartMs
      ? Math.max(0, Math.floor((new Date(t.timestamp).getTime() - callStartMs) / 1000))
      : null
    const time = elapsed !== null
      ? `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`
      : ''
    return { speaker: t.role === 'agent' ? 'AI' : 'Customer', text: t.content, time }
  }) || []

  const duration = selectedCall ? formatDuration(selectedCall.duration_seconds) : '-'

  return (
    <div>
      <TopBar title="Transcripts & Recordings" />
      <div style={{ padding: 32, display: 'flex', gap: 0 }} className="animate-fade-in">
        <div style={{ flex: 1, transition: 'all 0.3s ease' }}>
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>Call History</h3>
            <p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>View recordings, transcripts, and audit trails for all calls</p>
          </div>
          <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: 'var(--color-bg-input)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
              <Search size={14} color="var(--color-text-muted)" />
              <input style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--color-text-primary)', fontSize: 14 }} placeholder="Search by caller name, number, ticket..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </div>
            {sentimentFilter && SENTIMENT_CHIP_STYLE[sentimentFilter] && (
              <button
                onClick={clearSentimentFilter}
                title="Clear sentiment filter"
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '6px 12px', borderRadius: 999,
                  background: SENTIMENT_CHIP_STYLE[sentimentFilter].bg,
                  color: SENTIMENT_CHIP_STYLE[sentimentFilter].color,
                  border: 'none', fontSize: 13, fontWeight: 500, cursor: 'pointer',
                }}
              >
                Sentiment: {SENTIMENT_CHIP_STYLE[sentimentFilter].label}
                <X size={12} />
              </button>
            )}
            <div ref={dateRef} style={{ position: 'relative' }}>
              <button className="btn-secondary" style={{ gap: 6 }} onClick={() => { setDateOpen(o => !o); setFiltersOpen(false) }}>
                <Calendar size={14} /> {activeDateLabel} <ChevronDown size={12} />
              </button>
              {dateOpen && (
                <div style={{ position: 'absolute', right: 0, top: '100%', marginTop: 6, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', padding: 6, minWidth: 180, zIndex: 10 }}>
                  {DATE_PRESETS.map(p => (
                    <button
                      key={p.key}
                      onClick={() => { updateParam('date', p.key === 'all' ? null : p.key); setDateOpen(false) }}
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', background: datePreset === p.key ? 'var(--color-bg-input)' : 'transparent', border: 'none', borderRadius: 6, fontSize: 13, color: 'var(--color-text-primary)', cursor: 'pointer' }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div ref={filtersRef} style={{ position: 'relative' }}>
              <button className="btn-secondary" style={{ gap: 6 }} onClick={() => { setFiltersOpen(o => !o); setDateOpen(false) }}>
                <Filter size={14} /> Filters {activeFilterCount > 0 && <span style={{ marginLeft: 2, background: 'var(--color-accent)', color: 'var(--color-text-btn-primary)', borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 600 }}>{activeFilterCount}</span>}
                <ChevronDown size={12} />
              </button>
              {filtersOpen && (
                <div style={{ position: 'absolute', right: 0, top: '100%', marginTop: 6, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)', padding: 14, minWidth: 240, zIndex: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: 8 }}>Sentiment</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 14 }}>
                    {SENTIMENT_OPTIONS.map(opt => (
                      <label key={opt.key || 'any'} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 4px', cursor: 'pointer', fontSize: 13 }}>
                        <input
                          type="radio"
                          name="sentiment-filter"
                          checked={sentimentFilter === opt.key}
                          onChange={() => updateParam('sentiment', opt.key || null)}
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>

                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-text-muted)', marginBottom: 8 }}>Agent</div>
                  <select
                    value={agentFilter}
                    onChange={(e) => updateParam('agent_id', e.target.value || null)}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--color-bg-input)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--color-text-primary)' }}
                  >
                    <option value="">Any agent</option>
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>

                  {activeFilterCount > 0 && (
                    <button
                      onClick={() => { updateParam('sentiment', null); updateParam('agent_id', null) }}
                      style={{ marginTop: 12, width: '100%', padding: '6px 10px', background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--color-text-secondary)', cursor: 'pointer' }}
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Date / Time', 'Caller', 'Duration', 'Agent', 'Called Number', ''].map((h) => (
                    <th key={h} style={{ textAlign: 'left', padding: '14px 16px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-input)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>Loading calls...</td></tr>
                ) : calls.length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No calls yet</td></tr>
                ) : (
                  calls.map((call) => (
                    <tr key={call.id} onClick={() => handleSelectCall(call)} style={{ borderBottom: '1px solid var(--color-border)', cursor: 'pointer', transition: 'background 0.15s ease', background: selectedCall?.id === call.id ? 'var(--color-accent-light)' : 'transparent' }} onMouseEnter={(e) => { if (selectedCall?.id !== call.id) e.currentTarget.style.background = 'var(--color-bg-card-hover)' }} onMouseLeave={(e) => { if (selectedCall?.id !== call.id) e.currentTarget.style.background = 'transparent' }}>
                      <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>{formatDate(call.started_at, tz)}</td>
                      <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 500 }}>
                        {call.caller_name || call.caller_number || '-'}
                        {call.caller_name && call.caller_number && (
                          <div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 400, marginTop: 2 }}>{call.caller_number}</div>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}><div style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={12} /> {formatDuration(call.duration_seconds)}</div></td>
                      <td style={{ padding: '14px 16px' }}><span className="badge badge-info">{call.agent_name || '-'}</span></td>
                      <td style={{ padding: '14px 16px', fontSize: 13, fontFamily: 'monospace', color: 'var(--color-accent)' }}>{call.called_number || '-'}</td>
                      <td style={{ padding: '14px 16px' }}><ChevronRight size={16} color="var(--color-text-muted)" /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedCall && (
          <div className="animate-slide-in" style={{ width: 460, marginLeft: 20, background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', position: 'sticky', top: 90, maxHeight: 'calc(100vh - 120px)', overflowY: 'auto' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--color-bg-input)' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{selectedCall.caller_number || 'Unknown Caller'}</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{formatDate(selectedCall.started_at, tz)}</div>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => { setSelectedCall(null); setCallDetail(null); setRecording(null); setRecordingError(false) }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)' }}>
              {(['transcript', 'recording', 'summary'] as const).map((tab) => (
                <button key={tab} onClick={() => setActiveTab(tab)} style={{ flex: 1, padding: '12px 8px', background: 'transparent', border: 'none', borderBottom: activeTab === tab ? '2px solid var(--color-accent)' : '2px solid transparent', color: activeTab === tab ? 'var(--color-text-primary)' : 'var(--color-text-muted)', fontSize: 13, fontWeight: activeTab === tab ? 600 : 400, cursor: 'pointer', textTransform: 'capitalize', transition: 'all 0.2s ease' }}>
                  {tab === 'summary' ? 'AI Summary' : tab}
                </button>
              ))}
            </div>

            <div style={{ padding: 20 }}>
              {activeTab === 'transcript' && (
                <div>
                  {detailLoading ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>Loading transcript...</div>
                  ) : turns.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}><p>No transcript available for this call</p></div>
                  ) : (
                    <div style={{ background: 'var(--color-bg-input)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', borderBottom: '1px solid var(--color-border)' }}>
                        <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)' }}>Transcript</span>
                        <span style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{duration}</span>
                      </div>
                      <div style={{ padding: '8px 0' }}>
                        {turns.map((turn: any, i: number) => (
                          <div key={i} style={{ display: 'flex', gap: 14, padding: '9px 16px', borderBottom: i < turns.length - 1 ? '1px solid var(--color-border-light)' : 'none' }}>
                            <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--color-text-muted)', paddingTop: 2, minWidth: 36, flexShrink: 0 }}>{turn.time}</span>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
                                {turn.speaker === 'AI'
                                  ? <Bot size={11} color="var(--color-accent)" />
                                  : <User size={11} color="var(--color-text-secondary)" />}
                                <span style={{ fontSize: 11, fontWeight: 600, color: turn.speaker === 'AI' ? 'var(--color-accent)' : 'var(--color-text-primary)' }}>{turn.speaker}</span>
                              </div>
                              <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>{turn.text}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'recording' && (
                <div>
                  {recordingLoading ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>Loading recording...</div>
                  ) : recordingError || !recording ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}><p>No recording available for this call</p></div>
                  ) : (() => {
                    const audioSrc = recording.wav_url || recording.mp3_url
                    const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
                    const pct = audioDuration ? (currentTime / audioDuration) * 100 : 0
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <audio
                          ref={audioRef}
                          src={audioSrc}
                          onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
                          onLoadedMetadata={() => setAudioDuration(audioRef.current?.duration ?? 0)}
                          onEnded={() => setIsPlaying(false)}
                        />

                        {/* Audio Player Card */}
                        <div style={{ background: 'var(--color-bg-input)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', padding: '18px 20px 16px' }}>
                          {/* Track name + time */}
                          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
                            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)', flex: 1, marginRight: 12 }}>
                              {selectedCall.caller_name || selectedCall.caller_number || 'Recording'}
                              {selectedCall.caller_name && selectedCall.caller_number && (
                                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 400, marginTop: 2 }}>{selectedCall.caller_number}</div>
                              )}
                            </div>
                            <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-text-muted)', flexShrink: 0, paddingTop: 2 }}>
                              {fmt(currentTime)} / {audioDuration ? fmt(audioDuration) : duration}
                            </span>
                          </div>

                          {/* Bar Visualizer */}
                          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 2, height: 40, marginBottom: 14 }}>
                            {barConfigs.map((bar, i) => (
                              <div
                                key={i}
                                style={{
                                  width: 3,
                                  background: 'var(--color-accent)',
                                  borderRadius: '2px 2px 0 0',
                                  height: `${bar.min}px`,
                                  animationName: 'barAnim',
                                  animationDuration: `${bar.dur}s`,
                                  animationTimingFunction: 'ease-in-out',
                                  animationIterationCount: 'infinite',
                                  animationDirection: 'alternate',
                                  animationDelay: `${bar.delay}s`,
                                  animationPlayState: isPlaying ? 'running' : 'paused',
                                  '--min': `${bar.min}px`,
                                  '--max': `${bar.max}px`,
                                } as React.CSSProperties}
                              />
                            ))}
                          </div>

                          {/* Scrub bar */}
                          <div
                            style={{ height: 4, background: 'var(--color-border)', borderRadius: 2, cursor: 'pointer', position: 'relative', marginBottom: 16 }}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect()
                              const ratio = (e.clientX - rect.left) / rect.width
                              if (audioRef.current) { audioRef.current.currentTime = ratio * audioDuration }
                            }}
                          >
                            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--color-accent)', borderRadius: 2, transition: 'width 0.1s linear', position: 'relative' }}>
                              <div style={{ position: 'absolute', right: -5, top: '50%', transform: 'translateY(-50%)', width: 10, height: 10, background: 'var(--color-accent)', borderRadius: '50%', boxShadow: '0 0 0 2px var(--color-bg-primary)' }} />
                            </div>
                          </div>

                          {/* Transport Controls */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                            <button
                              title="Back 15s"
                              onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.max(0, currentTime - 15) }}
                              style={{ background: 'none', border: 'none', color: 'var(--color-text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 6, display: 'flex', alignItems: 'center', transition: 'color 0.15s' }}
                              onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-text-primary)')}
                              onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-secondary)')}
                            >
                              <SkipBack size={16} />
                            </button>
                            <button
                              className="btn-primary"
                              style={{ width: 40, height: 40, borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                              onClick={() => {
                                if (!audioRef.current) return
                                if (isPlaying) { audioRef.current.pause(); setIsPlaying(false) }
                                else { audioRef.current.play(); setIsPlaying(true) }
                              }}
                            >
                              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                            </button>
                            <button
                              title="Forward 15s"
                              onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.min(audioDuration, currentTime + 15) }}
                              style={{ background: 'none', border: 'none', color: 'var(--color-text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 6, display: 'flex', alignItems: 'center', transition: 'color 0.15s' }}
                              onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-text-primary)')}
                              onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-secondary)')}
                            >
                              <SkipForward size={16} />
                            </button>
                          </div>
                        </div>

                        {/* Download buttons */}
                        {(recording.mp3_url || recording.wav_url) && (
                          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            {recording.mp3_url && <a href={recording.mp3_url} download className="btn-secondary" style={{ padding: '6px 12px', fontSize: 13, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}><Download size={13} /> MP3</a>}
                            {recording.wav_url && <a href={recording.wav_url} download className="btn-secondary" style={{ padding: '6px 12px', fontSize: 13, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}><Download size={13} /> WAV</a>}
                          </div>
                        )}
                      </div>
                    )
                  })()}
                </div>
              )}

              {activeTab === 'summary' && (
                <div>
                  {detailLoading ? (
                    <div style={{ textAlign: 'center', padding: 40, color: 'var(--color-text-muted)' }}>Loading...</div>
                  ) : callDetail?.summary ? (
                    <p style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--color-text-primary)', margin: 0 }}>{callDetail.summary}</p>
                  ) : (
                    <div style={{ textAlign: 'center', padding: 40 }}>
                      <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>Summary is generated automatically shortly after the call ends.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
