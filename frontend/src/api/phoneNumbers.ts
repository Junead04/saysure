import { request } from './client'
import type { PhoneNumber, AvailableNumber } from '../types'

export const phoneNumbersApi = {
  getPhoneNumbers: () => request<PhoneNumber[]>('GET', '/api/phone-numbers'),
  searchAvailable: (params: Record<string, string>) =>
    request<AvailableNumber[]>('GET', `/api/phone-numbers/available?${new URLSearchParams(params)}`),
  purchaseNumber: (data: Record<string, unknown>) => request('POST', '/api/phone-numbers/purchase', data),
  assignAgent: (number: string, data: Record<string, unknown>) =>
    request('PUT', `/api/phone-numbers/${encodeURIComponent(number)}/assign`, data),
  toggleNumber: (number: string) =>
    request('PUT', `/api/phone-numbers/${encodeURIComponent(number)}/toggle`),
  deleteNumber: (number: string) =>
    request('DELETE', `/api/phone-numbers/${encodeURIComponent(number)}`),
}
