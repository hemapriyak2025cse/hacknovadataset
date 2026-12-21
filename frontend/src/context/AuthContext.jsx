import { createContext, useContext, useEffect, useState } from 'react'
import { fetchMe, getToken, loginApi, logoutApi, registerApi, setToken } from '../api'

const AuthContext = createContext(null)

export function roleHomePath(role) {
  switch (role) {
    case 'admin':
    case 'operator':
      return '/operator'
    case 'dispatcher':
      return '/dispatch'
    case 'driver':
      return '/driver'
    case 'passenger':
    default:
      return '/passenger'
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = getToken()
    if (!token) {
      setLoading(false)
      return
    }
    fetchMe()
      .then((res) => setUser(res.data))
      .catch(() => {
        setToken(null)
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const res = await loginApi(email, password)
    setToken(res.data.access_token)
    setUser(res.data.user)
    return res.data.user
  }

  const register = async (fullName, email, password) => {
    const res = await registerApi(fullName, email, password)
    setToken(res.data.access_token)
    setUser(res.data.user)
    return res.data.user
  }

  const logout = async () => {
    try {
      if (getToken()) await logoutApi()
    } catch {
      // ignore network errors during logout
    }
    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
