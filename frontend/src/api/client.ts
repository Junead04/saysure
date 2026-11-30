import { API_URL } from '../lib/constants'

// Access token lives only in memory — never written to disk
let accessToken: string | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function getAccessToken(): string | null {
  return accessToken
}

// Deduplicate concurrent refresh calls — only one in-flight at a time
let refreshPromise: Promise<string | null> | null = null

async function tryRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise

  refreshPromise = fetch(`${API_URL}/api/auth/refresh`, {
    method: 'POST',
    credentials: 'include', // sends HttpOnly cookie automatically
  })
    .then(async (res) => {
      if (!res.ok) {
        accessToken = null
        return null
      }
      const data = await res.json()
      accessToken = data.access_token
      return data.access_token as string
    })
    .catch(() => {
      accessToken = null
      return null
    })
    .finally(() => {
      refreshPromise = null
    })

  return refreshPromise
}

async function request<T = unknown>(method: string, path: string, body: unknown = null): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null,
    credentials: 'include',
  })

  if (res.status === 401) {
    const newToken = await tryRefresh()
    if (!newToken) {
      window.location.href = '/login'
      throw new Error('Unauthorized')
    }
    // Retry original request with new token
    const retry = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${newToken}` },
      body: body ? JSON.stringify(body) : null,
      credentials: 'include',
    })
    if (retry.status === 204) return null as T
    if (!retry.ok) {
      const error = await retry.json().catch(() => ({ detail: 'Request failed' }))
      throw { status: retry.status, ...error }
    }
    return retry.json()
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ status: res.status, detail: 'Request failed' }))
    throw { status: res.status, ...error }
  }

  if (res.status === 204) return null as T
  return res.json()
}

async function uploadFile<T = unknown>(path: string, file: File): Promise<T> {
  const headers: Record<string, string> = {}
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`

  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: formData,
    credentials: 'include',
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ status: res.status, detail: 'Upload failed' }))
    throw { status: res.status, ...error }
  }
  return res.json()
}

export { request, uploadFile }
