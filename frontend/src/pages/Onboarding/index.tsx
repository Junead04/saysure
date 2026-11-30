import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Target, Users, ArrowRight, ArrowLeft, Check } from 'lucide-react'
import VoxletLogo from '../../components/VoxletLogo'
import { tenantApi } from '../../api/tenant'
import { US_TIMEZONES } from '../../lib/utils'

const steps = ['Workspace', 'Use Case', 'Invite Team']

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(0)
  const [workspaceName, setWorkspaceName] = useState('')
  const [timezone, setTimezone] = useState('America/New_York')
  const navigate = useNavigate()

  const handleFinish = async () => {
    try {
      const update: Record<string, string> = { timezone }
      if (workspaceName.trim()) update.name = workspaceName.trim()
      await tenantApi.updateMe(update)
    } catch {
      // non-blocking — user can update from Settings later
    }
    navigate('/dashboard')
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 40, background: 'var(--color-bg-primary)', position: 'relative' }}>
      <div style={{ position: 'absolute', width: 600, height: 600, borderRadius: '50%', background: 'radial-gradient(circle, var(--color-accent-light) 0%, transparent 70%)', top: '20%', left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none' }} />

      <div style={{ marginBottom: 48 }}>
        <VoxletLogo size={36} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 48 }}>
        {steps.map((step, i) => (
          <div key={step} style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: i <= currentStep ? 'var(--color-accent)' : 'var(--color-bg-card)', border: i <= currentStep ? 'none' : '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 600, color: i <= currentStep ? 'var(--color-text-btn-primary)' : 'var(--color-text-muted)', transition: 'all 0.3s ease' }}>
                {i < currentStep ? <Check size={18} /> : i + 1}
              </div>
              <span style={{ fontSize: 12, fontWeight: i === currentStep ? 600 : 400, color: i <= currentStep ? 'var(--color-text-primary)' : 'var(--color-text-muted)' }}>{step}</span>
            </div>
            {i < steps.length - 1 && <div style={{ width: 80, height: 2, background: i < currentStep ? 'var(--color-accent)' : 'var(--color-border)', margin: '0 16px', marginBottom: 24, borderRadius: 2, transition: 'background 0.3s ease' }} />}
          </div>
        ))}
      </div>

      <div className="glass-card animate-fade-in" key={currentStep} style={{ width: '100%', maxWidth: 560, padding: 40 }}>
        {currentStep === 0 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Building2 size={22} color="var(--color-accent)" /></div>
              <div><h3 style={{ fontSize: 20, fontWeight: 600 }}>Name your workspace</h3><p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>This is your organization's home on Saysure</p></div>
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Workspace Name</label>
              <input className="input-field" type="text" placeholder="e.g. Acme Corporation" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>Timezone</label>
              <select className="input-field" value={timezone} onChange={(e) => setTimezone(e.target.value)} style={{ cursor: 'pointer' }}>
                {US_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>{tz.label}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {currentStep === 1 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-info-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Target size={22} color="var(--color-info)" /></div>
              <div><h3 style={{ fontSize: 20, fontWeight: 600 }}>Select your use case</h3><p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>We'll optimize your setup for this workflow</p></div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { title: 'IT Service Desk', desc: 'Automate L1/L2 support tickets via ServiceNow', selected: true },
                { title: 'Customer Service', desc: 'Handle inbound customer inquiries and complaints', selected: false },
                { title: 'Help Desk', desc: 'Internal help desk for employee support', selected: false },
                { title: 'Custom', desc: 'Configure your own voice AI workflow', selected: false },
              ].map((item) => (
                <div key={item.title} style={{ padding: 16, borderRadius: 'var(--radius-md)', border: item.selected ? '2px solid var(--color-accent)' : '1px solid var(--color-border)', background: item.selected ? 'var(--color-accent-light)' : 'var(--color-bg-input)', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>{item.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>{item.desc}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {currentStep === 2 && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--color-success-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Users size={22} color="var(--color-success)" /></div>
              <div><h3 style={{ fontSize: 20, fontWeight: 600 }}>Invite your team</h3><p style={{ fontSize: 14, color: 'var(--color-text-secondary)' }}>Add colleagues who will manage and monitor calls</p></div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
              {['', '', ''].map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 12 }}>
                  <input className="input-field" type="email" placeholder="colleague@company.com" style={{ flex: 1 }} />
                  <select className="input-field" style={{ width: 120, cursor: 'pointer' }}>
                    <option>Admin</option><option>Member</option><option>Viewer</option>
                  </select>
                </div>
              ))}
            </div>
            <button className="btn-ghost" style={{ fontSize: 13 }}>+ Add another</button>
          </>
        )}
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 32, width: '100%', maxWidth: 560, justifyContent: 'space-between' }}>
        <button className="btn-secondary" onClick={() => setCurrentStep(Math.max(0, currentStep - 1))} style={{ visibility: currentStep === 0 ? 'hidden' : 'visible' }}>
          <ArrowLeft size={16} /> Back
        </button>
        {currentStep < steps.length - 1 ? (
          <button className="btn-primary" onClick={() => setCurrentStep(currentStep + 1)}>Next <ArrowRight size={16} /></button>
        ) : (
          <button className="btn-primary" onClick={handleFinish}>Launch Workspace <ArrowRight size={16} /></button>
        )}
      </div>
      <button className="btn-ghost" onClick={handleFinish} style={{ marginTop: 16, fontSize: 13 }}>Skip for now</button>
    </div>
  )
}
