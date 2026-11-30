import { API_URL } from '../lib/constants'
import { request } from './client'

export const authApi = {
  signup: (data: { name: string; email: string; password: string }) =>
    request('POST', '/api/auth/signup', data),

  login: (data: { email: string; password: string }) =>
    request('POST', '/api/auth/login', data),

  logout: () =>
    fetch(`${API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' }),

  logoutAll: () =>
    fetch(`${API_URL}/api/auth/logout-all`, { method: 'POST', credentials: 'include' }),

  resendVerification: (email: string) =>
    request('POST', '/api/auth/resend-verification', { email }),

  verifyOtp: (email: string, otp: string) =>
    request('POST', '/api/auth/verify-otp', { email, otp }),

  resendOtp: (email: string) =>
    request('POST', '/api/auth/resend-otp', { email }),
}
