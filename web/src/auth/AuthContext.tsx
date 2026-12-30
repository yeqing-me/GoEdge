import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Admin } from '../api/types'

interface AuthContextValue {
  admin: Admin | null
  loading: boolean
  setAdmin: (admin: Admin | null) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    api
      .get<Admin>('/auth/me')
      .then((result) => {
        if (!cancelled) {
          setAdmin(result)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdmin(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function logout() {
    try {
      await api.post('/auth/logout')
    } finally {
      setAdmin(null)
    }
  }

  return <AuthContext.Provider value={{ admin, loading, setAdmin, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
