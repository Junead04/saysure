import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Search, Edit2, Trash2, Building2, Users, Upload, ArrowRight, ArrowLeft as ArrowLeftIcon, Check } from 'lucide-react'
import TopBar from '../../../components/TopBar'
import { Modal } from '../../../components/ui'
import { INITIAL_ORGS, PLAN_BADGE_STYLE, PLAN_OPTIONS, getUsageColor, type Organization } from '../mockData'

/* ═══════════════════════════════════════════════ */
/*         ORGANIZATION MANAGEMENT PAGE           */
/* ═══════════════════════════════════════════════ */
export default function OrganizationManagementPage() {
  const navigate = useNavigate()
  const [orgs, setOrgs] = useState<Organization[]>(INITIAL_ORGS)
  const [searchQuery, setSearchQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [modalStep, setModalStep] = useState<1 | 2>(1)

  /* Form state — Step 1 */
  const [formName, setFormName] = useState('')
  const [formWebsite, setFormWebsite] = useState('')
  const [formPlan, setFormPlan] = useState<Organization['plan']>('free')
  const [formLogoPreview, setFormLogoPreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /* Form state — Step 2 */
  const [formFirstName, setFormFirstName] = useState('')
  const [formLastName, setFormLastName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formMobile, setFormMobile] = useState('')

  /* Filter */
  const filteredOrgs = orgs.filter((o) =>
    o.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    o.website.toLowerCase().includes(searchQuery.toLowerCase())
  )

  /* Reset form */
  const resetForm = () => {
    setFormName(''); setFormWebsite(''); setFormPlan('free')
    setFormLogoPreview(null); setFormFirstName(''); setFormLastName('')
    setFormEmail(''); setFormMobile(''); setModalStep(1)
  }

  const handleAdd = () => { setEditingOrg(null); resetForm(); setModalOpen(true) }

  const handleEdit = (org: Organization) => {
    setEditingOrg(org); setFormName(org.name); setFormWebsite(org.website)
    setFormPlan(org.plan); setFormLogoPreview(null)
    setFormFirstName(org.admin.firstName); setFormLastName(org.admin.lastName)
    setFormEmail(org.admin.email); setFormMobile(org.admin.mobile)
    setModalStep(1); setModalOpen(true)
  }

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (ev) => setFormLogoPreview(ev.target?.result as string)
      reader.readAsDataURL(file)
    }
  }

  const handleSave = () => {
    if (!formName.trim() || !formFirstName.trim() || !formEmail.trim()) return
    if (editingOrg) {
      setOrgs((prev) => prev.map((o) =>
        o.id === editingOrg.id
          ? { ...o, name: formName, website: formWebsite, plan: formPlan, admin: { firstName: formFirstName, lastName: formLastName, email: formEmail, mobile: formMobile } }
          : o
      ))
    } else {
      const newOrg: Organization = {
        id: Date.now().toString(), name: formName, logo: null, website: formWebsite,
        plan: formPlan, usersCount: 1, status: 'active', usagePercent: 0,
        createdAt: new Date().toISOString().split('T')[0],
        admin: { firstName: formFirstName, lastName: formLastName, email: formEmail, mobile: formMobile },
      }
      setOrgs((prev) => [...prev, newOrg])
    }
    setModalOpen(false); resetForm()
  }

  const handleDelete = (id: string) => { setOrgs((prev) => prev.filter((o) => o.id !== id)); setDeleteConfirmId(null) }

  return (
    <div>
      <TopBar title="Organization Management" />
      <div style={{ padding: 32 }} className="animate-fade-in">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="btn-ghost" style={{ padding: 8 }} onClick={() => navigate('/admin')}>
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 2 }}>Organizations</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Manage organizations and enroll administrators</p>
            </div>
          </div>
          <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={handleAdd}>
            <Plus size={16} /> Create Organization
          </button>
        </div>

        {/* Search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--color-bg-input)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', marginBottom: 20, maxWidth: 400 }}>
          <Search size={15} color="var(--color-text-muted)" />
          <input className="input-field" style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', padding: 0, fontSize: 14 }} placeholder="Search by organization name, website..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>

        {/* Table */}
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Sl No.', 'Organization', 'Plan', 'Users', 'Usage', 'Actions'].map((h) => (
                  <th key={h} style={{ textAlign: 'left', padding: '14px 16px', fontSize: 12, fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-input)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredOrgs.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No organizations found</td></tr>
              ) : (
                filteredOrgs.map((org, index) => (
                  <tr key={org.id} style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s ease' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-card-hover)' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                  >
                    {/* Sl No */}
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)', width: 60 }}>{index + 1}.</td>

                    {/* Organization */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', background: 'var(--color-accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-accent)' }}>
                          {org.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>{org.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{org.website}</div>
                        </div>
                      </div>
                    </td>

                    {/* Plan */}
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: 12, fontWeight: 600, textTransform: 'capitalize', background: PLAN_BADGE_STYLE[org.plan].bg, color: PLAN_BADGE_STYLE[org.plan].color }}>
                        {org.plan}
                      </span>
                    </td>

                    {/* Users */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                        <Users size={14} /> {org.usersCount}
                      </div>
                    </td>

                    {/* Usage */}
                    <td style={{ padding: '14px 16px', minWidth: 120 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, height: 6, background: 'var(--color-border)', borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ width: `${org.usagePercent}%`, height: '100%', background: getUsageColor(org.usagePercent), borderRadius: 3, transition: 'width 0.3s ease' }} />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)', minWidth: 32 }}>{org.usagePercent}%</span>
                      </div>
                    </td>

                    {/* Actions — Edit + Delete */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }} onClick={() => handleEdit(org)}>
                          <Edit2 size={12} /> Edit
                        </button>
                        <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, color: 'var(--color-error)', borderColor: 'var(--color-error)' }} onClick={() => setDeleteConfirmId(org.id)}>
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══ Create/Edit — Multi-Step Modal ═══ */}
      <Modal open={modalOpen} onClose={() => { setModalOpen(false); resetForm() }} title={editingOrg ? 'Edit Organization' : 'Create Organization'} width={560}>
        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '2px solid var(--color-border)', marginBottom: 24 }}>
          {[{ step: 1 as const, label: 'Organization Details' }, { step: 2 as const, label: 'Admin Account' }].map((tab) => (
            <button key={tab.step} onClick={() => setModalStep(tab.step)} style={{
              padding: '10px 20px', background: 'transparent', border: 'none',
              borderBottom: modalStep === tab.step ? '2px solid var(--color-accent)' : '2px solid transparent',
              marginBottom: -2, color: modalStep === tab.step ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
              fontWeight: modalStep === tab.step ? 600 : 400, fontSize: 14, cursor: 'pointer', transition: 'all 0.2s ease',
            }}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Step 1 */}
        {modalStep === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
                <span style={{ color: 'var(--color-error)' }}>*</span> Organization Name
              </label>
              <input className="input-field" placeholder="Enter organization name" value={formName} onChange={(e) => setFormName(e.target.value)} />
            </div>

            {/* Logo Upload */}
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Organization Logo</label>
              <div onClick={() => fileInputRef.current?.click()}
                style={{
                  width: 100, height: 100, border: '2px dashed var(--color-border)', borderRadius: 'var(--radius-md)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                  cursor: 'pointer', transition: 'all 0.2s ease',
                  background: formLogoPreview ? `url(${formLogoPreview}) center/cover no-repeat` : 'var(--color-bg-input)',
                  overflow: 'hidden',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--color-accent)' }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--color-border)' }}
              >
                {!formLogoPreview && (<><Upload size={20} color="var(--color-text-muted)" /><span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Upload Logo</span></>)}
              </div>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/svg+xml" style={{ display: 'none' }} onChange={handleLogoSelect} />
              <p style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 6 }}>PNG, JPG or SVG (max. 2MB)</p>
            </div>

            {/* Website */}
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
                <span style={{ color: 'var(--color-error)' }}>*</span> Website
              </label>
              <input className="input-field" placeholder="https://example.com" value={formWebsite} onChange={(e) => setFormWebsite(e.target.value)} />
            </div>

            {/* Plan Selection */}
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 8, display: 'block', color: 'var(--color-text-secondary)' }}>
                Plan <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--color-text-muted)' }}>(Optional)</span>
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {PLAN_OPTIONS.map((plan) => (
                  <div
                    key={plan.value}
                    onClick={() => setFormPlan(plan.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 'var(--radius-sm)',
                      border: formPlan === plan.value ? '2px solid var(--color-accent)' : '1px solid var(--color-border)',
                      background: formPlan === plan.value ? 'var(--color-accent-light)' : 'var(--color-bg-input)',
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{
                      width: 16, height: 16, borderRadius: '50%', flexShrink: 0,
                      border: formPlan === plan.value ? '2px solid var(--color-accent)' : '2px solid var(--color-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {formPlan === plan.value && <Check size={10} color="var(--color-accent)" />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{plan.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{plan.desc}</div>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-accent)', flexShrink: 0 }}>{plan.price}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn-secondary" onClick={() => { setModalOpen(false); resetForm() }}>Cancel</button>
              <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setModalStep(2)} disabled={!formName.trim()}>
                Next <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Step 2 */}
        {modalStep === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
                  <span style={{ color: 'var(--color-error)' }}>*</span> First Name
                </label>
                <input className="input-field" placeholder="Enter first name" value={formFirstName} onChange={(e) => setFormFirstName(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Last Name</label>
                <input className="input-field" placeholder="Enter last name" value={formLastName} onChange={(e) => setFormLastName(e.target.value)} />
              </div>
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
                <span style={{ color: 'var(--color-error)' }}>*</span> Email
              </label>
              <input className="input-field" type="email" placeholder="admin@example.com" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>
                <span style={{ color: 'var(--color-error)' }}>*</span> Mobile
              </label>
              <input className="input-field" type="tel" placeholder="+91 98765 43210" value={formMobile} onChange={(e) => setFormMobile(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setModalStep(1)}>
                <ArrowLeftIcon size={14} /> Previous
              </button>
              <button className="btn-primary" onClick={handleSave} disabled={!formFirstName.trim() || !formEmail.trim()}>
                {editingOrg ? 'Save Changes' : 'Create'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ═══ Delete Confirmation ═══ */}
      <Modal open={!!deleteConfirmId} onClose={() => setDeleteConfirmId(null)} title="Delete Organization" width={400}>
        <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
          Are you sure you want to delete this organization? All associated users and data will be permanently removed.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button className="btn-secondary" onClick={() => setDeleteConfirmId(null)}>Cancel</button>
          <button className="btn-primary" style={{ background: 'var(--color-error)', borderColor: 'var(--color-error)' }} onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}>
            Delete
          </button>
        </div>
      </Modal>
    </div>
  )
}
