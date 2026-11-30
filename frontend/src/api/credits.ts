import { request } from './client'
import type { CreditBalance, CreditTransaction } from '../types'

export const creditsApi = {
  getCreditBalance: () => request<CreditBalance>('GET', '/api/credits/balance'),
  getCreditTransactions: (limit: number = 50) =>
    request<CreditTransaction[]>('GET', `/api/credits/transactions?limit=${limit}`),
  purchaseCredits: (packageName: string) =>
    request<CreditBalance>('POST', '/api/credits/purchase', { package: packageName }),
}
