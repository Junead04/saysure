import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Search, Edit2, Trash2, ShieldCheck, User as UserIcon, Building2 } from 'lucide-react'
import TopBar from '../../../components/TopBar'
import { Modal, Toggle } from '../../../components/ui'
import { INITIAL_USERS, INITIAL_ORGS, ROLE_BADGE_STYLE, type User } from '../mockData'

/* ═══════════════════════════════════════ */
/*         USER MANAGEMENT PAGE           */
/* ═══════════════════════════════════════ */
export default function UserManagementPage() {
  const navigate = useNavigate()
  const [users, setUsers] = useState<User[]>(INITIAL_USERS)
  const [searchQuery, setSearchQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)

  /* Form state */
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formRole, setFormRole] = useState<User['role']>('member')
  const [formOrgId, setFormOrgId] = useState<string>(INITIAL_ORGS[0]?.id || '')
  const [formStatus, setFormStatus] = useState<User['status']>('active')

  /* Filter users by search */
  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
  )

  /* Get org name by id */
  const getOrgName = (orgId: string) => INITIAL_ORGS.find((o) => o.id === orgId)?.name || '-'

  /* Reset form */
  const resetForm = () => {
    setFormName('')
    setFormEmail('')
    setFormRole('member')
    setFormOrgId(INITIAL_ORGS[0]?.id || '')
    setFormStatus('active')
  }

  /* Open Add modal */
  const handleAdd = () => {
    setEditingUser(null)
    resetForm()
    setModalOpen(true)
  }

  /* Open Edit modal */
  const handleEdit = (user: User) => {
    setEditingUser(user)
    setFormName(user.name)
    setFormEmail(user.email)
    setFormRole(user.role)
    setFormOrgId(user.organizationId)
    setFormStatus(user.status)
    setModalOpen(true)
  }

  /* Save (Add/Edit) */
  const handleSave = () => {
    if (!formName.trim() || !formEmail.trim()) return

    if (editingUser) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, name: formName, email: formEmail, role: formRole, organizationId: formOrgId, status: formStatus }
            : u
        )
      )
    } else {
      const newUser: User = {
        id: Date.now().toString(),
        name: formName,
        email: formEmail,
        role: formRole,
        organizationId: formOrgId,
        status: formStatus,
        createdAt: new Date().toISOString().split('T')[0],
      }
      setUsers((prev) => [...prev, newUser])
    }
    setModalOpen(false)
  }

  /* Delete */
  const handleDelete = (id: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== id))
    setDeleteConfirmId(null)
  }

  /* Toggle status */
  const handleToggleStatus = (id: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'active' ? 'inactive' : 'active' } : u
      )
    )
  }

  return (
    <div>
      <TopBar title="User Management" />

      <div style={{ padding: 32 }} className="animate-fade-in">
        {/* Back + Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="btn-ghost" style={{ padding: 8 }} onClick={() => navigate('/admin')}>
              <ArrowLeft size={18} />
            </button>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 2 }}>Users</h3>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{users.length} total users</p>
            </div>
          </div>
          <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={handleAdd}>
            <Plus size={16} /> Add User
          </button>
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
            placeholder="Search users by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Table */}
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['User', 'Organization', 'Role', 'Status', 'Created', 'Actions'].map((h) => (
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
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No users found
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s ease' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-card-hover)' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                  >
                    {/* User */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div
                          style={{
                            width: 36, height: 36, borderRadius: '50%',
                            background: 'var(--color-accent-light)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                          }}
                        >
                          <UserIcon size={16} color="var(--color-accent)" />
                        </div>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>{user.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{user.email}</div>
                        </div>
                      </div>
                    </td>

                    {/* Organization */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                        <Building2 size={14} color="var(--color-text-muted)" />
                        {getOrgName(user.organizationId)}
                      </div>
                    </td>

                    {/* Role */}
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          padding: '4px 10px', borderRadius: 'var(--radius-full)',
                          fontSize: 12, fontWeight: 600, textTransform: 'capitalize',
                          background: ROLE_BADGE_STYLE[user.role].bg,
                          color: ROLE_BADGE_STYLE[user.role].color,
                        }}
                      >
                        {user.role === 'admin' && <ShieldCheck size={12} />}
                        {user.role}
                      </span>
                    </td>

                    {/* Status */}
                    <td style={{ padding: '14px 16px' }}>
                      <Toggle enabled={user.status === 'active'} onChange={() => handleToggleStatus(user.id)} />
                    </td>

                    {/* Created */}
                    <td style={{ padding: '14px 16px', fontSize: 13, color: 'var(--color-text-secondary)' }}>
                      {new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn-ghost" style={{ padding: 6 }} title="Edit" onClick={() => handleEdit(user)}>
                          <Edit2 size={14} />
                        </button>
                        <button className="btn-ghost" style={{ padding: 6, color: 'var(--color-error)' }} title="Delete" onClick={() => setDeleteConfirmId(user.id)}>
                          <Trash2 size={14} />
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

      {/* ═══ Add/Edit Modal ═══ */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingUser ? 'Edit User' : 'Add User'} width={480}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Full Name</label>
            <input className="input-field" placeholder="John Doe" value={formName} onChange={(e) => setFormName(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Email</label>
            <input className="input-field" type="email" placeholder="john@company.com" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Organization</label>
            <select className="input-field" value={formOrgId} onChange={(e) => setFormOrgId(e.target.value)}>
              {INITIAL_ORGS.map((org) => (
                <option key={org.id} value={org.id}>{org.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, display: 'block', color: 'var(--color-text-secondary)' }}>Role</label>
            <select className="input-field" value={formRole} onChange={(e) => setFormRole(e.target.value as User['role'])}>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-secondary)' }}>Active</label>
            <Toggle enabled={formStatus === 'active'} onChange={() => setFormStatus(formStatus === 'active' ? 'inactive' : 'active')} />
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>{editingUser ? 'Save Changes' : 'Add User'}</button>
          </div>
        </div>
      </Modal>

      {/* ═══ Delete Confirmation ═══ */}
      <Modal open={!!deleteConfirmId} onClose={() => setDeleteConfirmId(null)} title="Delete User" width={400}>
        <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
          Are you sure you want to delete this user? This action cannot be undone.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button className="btn-secondary" onClick={() => setDeleteConfirmId(null)}>Cancel</button>
          <button
            className="btn-primary"
            style={{ background: 'var(--color-error)', borderColor: 'var(--color-error)' }}
            onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  )
}
