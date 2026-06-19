const BASE = '/api/v1'

function getToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('token')
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken()
  const isFormData = init?.body instanceof FormData
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    const detail = err.detail
    const msg = typeof detail === 'string'
      ? detail
      : detail?.message ?? JSON.stringify(detail) ?? '요청 실패'
    throw new Error(msg)
  }
  const json = await res.json()
  return json.data
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    register: (body: {
      company_name: string
      business_number: string
      admin_name: string
      email: string
      password: string
    }) =>
      request<{ access_token: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    me: () => request<{ id: string; name: string; email: string; company_id: string }>('/auth/me'),
  },

  dispatch: {
    list: (date?: string) =>
      request<any[]>(`/dispatch${date ? `?dispatch_date=${date}` : ''}`),
    get: (id: string) => request<any>(`/dispatch/${id}`),
    generate: (body: any) =>
      request<any[]>('/dispatch/generate', { method: 'POST', body: JSON.stringify(body) }),
    select: (id: string) =>
      request<any>(`/dispatch/${id}/select`, { method: 'POST' }),
    send: (id: string) =>
      request<any>(`/dispatch/${id}/send`, { method: 'POST' }),
  },

  waypoints: {
    list: () => request<any[]>('/waypoints'),
    create: (body: any) =>
      request<any>('/waypoints', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: string) =>
      fetch(`${BASE}/waypoints/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken() ?? ''}` },
      }),
    uploadTemplate: () => fetch('/api/v1/waypoints/upload/template'),
    upload: (file: File, overwrite = false) => {
      const form = new FormData()
      form.append('file', file)
      return request<any>(`/waypoints/upload?overwrite_existing=${overwrite}`, {
        method: 'POST',
        body: form,
        headers: {},
      })
    },
  },

  vehicles: {
    list: () => request<any[]>('/vehicles'),
    create: (body: any) =>
      request<any>('/vehicles', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: string) =>
      fetch(`${BASE}/vehicles/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken() ?? ''}` },
      }),
    upload: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<any>('/vehicles/upload', { method: 'POST', body: form, headers: {} })
    },
  },

  drivers: {
    list: () => request<any[]>('/drivers'),
    create: (body: any) =>
      request<any>('/drivers', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: string) =>
      fetch(`${BASE}/drivers/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getToken() ?? ''}` },
      }),
    upload: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<any>('/drivers/upload', { method: 'POST', body: form, headers: {} })
    },
  },
}
