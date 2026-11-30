import { request } from './client'
import type { ServiceNowCredential, TestResult } from '../types'

export const integrationsApi = {
  getSnowList: () => request<ServiceNowCredential[]>('GET', '/api/integrations/servicenow'),
  connectSnow: (data: Record<string, unknown>) => request('POST', '/api/integrations/servicenow', data),
  testSnow: (id: string) => request<TestResult>('POST', `/api/integrations/servicenow/${id}/test`),
  disconnectSnow: (id: string) => request('DELETE', `/api/integrations/servicenow/${id}`),
}
