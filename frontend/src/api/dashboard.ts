import { request } from './client'
import type { DashboardStats } from '../types'

export const dashboardApi = {
  getDashboard: () => request<DashboardStats>('GET', '/api/dashboard/stats'),
}
