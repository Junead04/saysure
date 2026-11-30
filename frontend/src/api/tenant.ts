import { request } from './client'
import type { Tenant } from '../types'

export const tenantApi = {
  getMe: () => request<Tenant>('GET', '/api/tenants/me'),
  updateMe: (data: Record<string, unknown>) => request<Tenant>('PUT', '/api/tenants/me', data),
}
