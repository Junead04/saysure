import { request, uploadFile } from './client'
import type { Agent } from '../types'

export const agentsApi = {
  getAgents: () => request<Agent[]>('GET', '/api/agents'),
  createAgent: (data: Record<string, unknown>) => request<Agent>('POST', '/api/agents', data),
  getAgent: (id: string) => request<Agent>('GET', `/api/agents/${id}`),
  updateAgent: (id: string, data: Record<string, unknown>) => request<Agent>('PUT', `/api/agents/${id}`, data),
  deleteAgent: (id: string) => request('DELETE', `/api/agents/${id}`),

  // Knowledge Base
  getKbDocs: (agentId: string) => request('GET', `/api/agents/${agentId}/kb`),
  uploadKbDoc: (agentId: string, file: File) => uploadFile(`/api/agents/${agentId}/kb`, file),
  deleteKbDoc: (agentId: string, docId: string) => request('DELETE', `/api/agents/${agentId}/kb/${docId}`),
}
