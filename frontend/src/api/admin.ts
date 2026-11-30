import { request } from './client'
import type { DashboardStats } from '../types'

export interface TenantAdminData {
  id: string
  name: string
  email: string
  credits_balance: string
  is_admin: boolean
  created_at: string
  total_calls: number
}

export interface AdminDashboardStats {
  total_tenants: number
  total_calls_today: number
  total_calls_this_week: number
  total_calls_all_time: number
  total_credits_in_system: number
  call_volume_last_7_days: { date: string; count: number }[]
  top_tenants_by_calls: { id: string; name: string; email: string; credits_balance: number; total_calls: number }[]
}

export interface TenantDashboardStats extends DashboardStats {
  tenant: { id: string; name: string; email: string; credits_balance: number }
}

export interface AddCreditsResponse {
  tenant_id: string
  new_balance: string
}

export const adminApi = {
  getAdminDashboard: () => request<AdminDashboardStats>('GET', '/api/admin/dashboard'),

  getTenantDashboard: (tenantId: string) =>
    request<TenantDashboardStats>('GET', `/api/admin/tenants/${tenantId}/dashboard`),

  listTenants: () => request<TenantAdminData[]>('GET', '/api/admin/tenants'),

  addCredits: (tenantId: string, amount: number, description: string) =>
    request<AddCreditsResponse>('POST', `/api/admin/tenants/${tenantId}/credits`, {
      amount,
      description,
    }),
}
