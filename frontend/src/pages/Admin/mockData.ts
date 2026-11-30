/* ═══════════════════════════════════════════════ */
/*         SHARED MOCK DATA — ADMIN PAGES         */
/* ═══════════════════════════════════════════════ */

/* ─── Organization ─── */
export interface Organization {
  id: string
  name: string
  logo: string | null
  website: string
  plan: 'free' | 'starter' | 'pro' | 'enterprise'
  usersCount: number
  status: 'active' | 'suspended'
  usagePercent: number
  createdAt: string
  admin: {
    firstName: string
    lastName: string
    email: string
    mobile: string
  }
}

export const INITIAL_ORGS: Organization[] = [
  {
    id: '1', name: 'Acme Corp', logo: null, website: 'https://acme.com', plan: 'enterprise', usersCount: 45, status: 'active', usagePercent: 72, createdAt: '2025-10-15',
    admin: { firstName: 'John', lastName: 'Smith', email: 'john@acme.com', mobile: '+1 555-0101' },
  },
  {
    id: '2', name: 'TechNova Solutions', logo: null, website: 'https://technova.io', plan: 'pro', usersCount: 18, status: 'active', usagePercent: 45, createdAt: '2025-11-20',
    admin: { firstName: 'Sarah', lastName: 'Lee', email: 'sarah@technova.io', mobile: '+1 555-0102' },
  },
  {
    id: '3', name: 'GreenField Industries', logo: null, website: 'https://greenfield.in', plan: 'starter', usersCount: 5, status: 'active', usagePercent: 20, createdAt: '2026-01-08',
    admin: { firstName: 'Raj', lastName: 'Patel', email: 'raj@greenfield.in', mobile: '+91 98765 43210' },
  },
  {
    id: '4', name: 'CloudPeak Systems', logo: null, website: 'https://cloudpeak.dev', plan: 'pro', usersCount: 12, status: 'suspended', usagePercent: 88, createdAt: '2026-02-14',
    admin: { firstName: 'Emily', lastName: 'Chen', email: 'emily@cloudpeak.dev', mobile: '+1 555-0104' },
  },
  {
    id: '5', name: 'Apex Digital', logo: null, website: 'https://apex.digital', plan: 'enterprise', usersCount: 67, status: 'active', usagePercent: 55, createdAt: '2026-03-01',
    admin: { firstName: 'Michael', lastName: 'Brown', email: 'michael@apex.digital', mobile: '+1 555-0105' },
  },
]

/* ─── User ─── */
export interface User {
  id: string
  name: string
  email: string
  role: 'admin' | 'member' | 'viewer'
  organizationId: string
  status: 'active' | 'inactive'
  createdAt: string
}

export const INITIAL_USERS: User[] = [
  { id: '1', name: 'Nishanth HS', email: 'nishanth@voxlet.ai', role: 'admin', organizationId: '1', status: 'active', createdAt: '2025-12-01' },
  { id: '2', name: 'Rahul Sharma', email: 'rahul@voxlet.ai', role: 'member', organizationId: '2', status: 'active', createdAt: '2026-01-15' },
  { id: '3', name: 'Priya Patel', email: 'priya@voxlet.ai', role: 'member', organizationId: '1', status: 'active', createdAt: '2026-02-10' },
  { id: '4', name: 'Arjun Kumar', email: 'arjun@voxlet.ai', role: 'viewer', organizationId: '3', status: 'inactive', createdAt: '2026-03-05' },
  { id: '5', name: 'Sneha Reddy', email: 'sneha@voxlet.ai', role: 'member', organizationId: '2', status: 'active', createdAt: '2026-03-20' },
]

/* ─── Badge / Style Helpers ─── */
export const ROLE_BADGE_STYLE: Record<string, { bg: string; color: string }> = {
  admin: { bg: 'var(--color-accent-light)', color: 'var(--color-accent)' },
  member: { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
  viewer: { bg: 'var(--color-bg-input)', color: 'var(--color-text-muted)' },
}

export const PLAN_BADGE_STYLE: Record<string, { bg: string; color: string }> = {
  enterprise: { bg: 'var(--color-accent-light)', color: 'var(--color-accent)' },
  pro: { bg: 'var(--color-info-light)', color: 'var(--color-info)' },
  starter: { bg: 'var(--color-bg-input)', color: 'var(--color-text-muted)' },
  free: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
}

export const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  active: { bg: 'var(--color-success-light)', color: 'var(--color-success)', label: 'Active' },
  suspended: { bg: 'var(--color-danger-light)', color: 'var(--color-danger)', label: 'Suspended' },
  inactive: { bg: 'var(--color-danger-light)', color: 'var(--color-danger)', label: 'Inactive' },
}

/* ─── Plan Info (for selection cards) ─── */
export const PLAN_OPTIONS = [
  { value: 'free' as const, label: 'Free', desc: 'Up to 3 users, limited features', price: 'Free' },
  { value: 'starter' as const, label: 'Starter', desc: 'Up to 10 users, basic features', price: '$49/mo' },
  { value: 'pro' as const, label: 'Pro', desc: 'Up to 50 users, advanced integrations', price: '$149/mo' },
  { value: 'enterprise' as const, label: 'Enterprise', desc: 'Unlimited users, dedicated support', price: 'Custom' },
]

/* ─── Usage Bar Color ─── */
export function getUsageColor(percent: number): string {
  if (percent >= 80) return 'var(--color-danger)'
  if (percent >= 50) return 'var(--color-warning)'
  return 'var(--color-success)'
}
