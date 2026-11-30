import { create } from 'zustand'
import { authApi } from '../api/auth'
import { tenantApi } from '../api/tenant'
import { setAccessToken } from '../api/client'
import { API_URL } from '../lib/constants'
import type { Tenant } from '../types'

interface AuthState {
  tenant: Tenant | null
  loading: boolean
  login: (email: string, password: string) => Promise<Tenant>
  signup: (name: string, email: string, password: string) => Promise<Tenant>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  loadUser: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  tenant: null,
  loading: true,

  // On app load: silently restore session via refresh token cookie
  loadUser: async () => {
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        set({ tenant: null, loading: false })
        return
      }
      const data = await res.json()
      setAccessToken(data.access_token)
      const me = await tenantApi.getMe()
      set({ tenant: me, loading: false })
    } catch {
      set({ tenant: null, loading: false })
    }
  },

  login: async (email: string, password: string) => {
    const data: any = await authApi.login({ email, password })
    setAccessToken(data.access_token)
    const me = await tenantApi.getMe()
    set({ tenant: me })
    return me
  },

  signup: async (name: string, email: string, password: string) => {
    const data: any = await authApi.signup({ name, email, password })
    setAccessToken(data.access_token)
    const me = await tenantApi.getMe()
    set({ tenant: me })
    return me
  },

  logout: async () => {
    await authApi.logout()
    setAccessToken(null)
    set({ tenant: null })
  },

  logoutAll: async () => {
    await authApi.logoutAll()
    setAccessToken(null)
    set({ tenant: null })
  },
}))
