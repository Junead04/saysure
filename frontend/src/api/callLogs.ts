import { request } from './client'
import type { CallLog, Recording } from '../types'

export const callLogsApi = {
  getCallLogs: (params: Record<string, string> = {}) =>
    request<CallLog[]>('GET', `/api/call-logs?${new URLSearchParams(params)}`),
  getCallLog: (id: string) => request<CallLog>('GET', `/api/call-logs/${id}`),
  getRecording: (id: string) => request<Recording>('GET', `/api/call-logs/${id}/recording`),
  generateSummary: (id: string) => request<{ summary: string }>('POST', `/api/call-logs/${id}/summary`),
}
