import axios from 'axios'

const TOKEN_KEY = 'rg_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

const api = axios.create({
  baseURL: '',
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Auth
export const loginApi = (email, password) => api.post('/api/auth/login', { email, password })
export const registerApi = (full_name, email, password) => api.post('/api/auth/register', { full_name, email, password })
export const logoutApi = () => api.post('/api/auth/logout')
export const fetchMe = () => api.get('/api/auth/me')

// Public / Shared transit data
export const fetchHealth = () => api.get('/api/health')
export const fetchBuses = () => api.get('/api/buses')
export const fetchLiveBuses = () => api.get('/api/live-buses')
export const fetchBus = (id) => api.get(`/api/buses/${id}`)
export const fetchRoutes = () => api.get('/api/routes')
export const fetchRouteStops = (id) => api.get(`/api/routes/${id}/stops`)
export const fetchStops = () => api.get('/api/stops')
export const fetchRisk = () => api.get('/api/risk')
export const fetchBusRisk = (id, date = '2026-09-10') => api.get(`/api/risk/${id}`, { params: { date } })
export const fetchTraffic = (id) => api.get(`/api/traffic/${id}`)
export const fetchAltRoutes = (id) => api.get(`/api/alternate-routes/${id}`)
export const fetchAltBuses = (id, date = '2026-09-10') => api.get(`/api/alternate-buses/${id}`, { params: { date } })
export const fetchRecommendation = (id, date = '2026-09-10') => api.get(`/api/recommendation/${id}`, { params: { date } })
export const fetchAlerts = (date = '2026-09-10') => api.get('/api/alerts', { params: { date } })
export const fetchPassengerUpdates = () => api.get('/api/passenger/updates')

// ML (admin & operator only)
export const fetchMLRisk = (date = '2026-09-10', hour = 9) => api.get('/api/ml/risk', { params: { date, hour } })
export const fetchMLSuiteStatus = () => api.get('/api/ml/suite/status')
export const fetchMLSuitePredict = (id, date = '2026-09-10', hour = 9) => api.get(`/api/ml/suite/predict/${id}`, { params: { date, hour } })

// Operations
export const fetchIncidents = () => api.get('/api/incidents')
export const createIncident = (body) => api.post('/api/incidents', body)
export const updateIncident = (id, status) => api.patch(`/api/incidents/${id}`, { status })

export const fetchInterventions = () => api.get('/api/interventions')
export const postIntervention = (body) => api.post('/api/interventions', body)

export const fetchDispatch = () => api.get('/api/dispatch')
export const updateDispatch = (id, body) => api.patch(`/api/dispatch/${id}`, body)
export const fetchCommunications = () => api.get('/api/communications')
export const postCommunication = (body) => api.post('/api/communications', body)

// Driver
export const fetchDriverDashboard = () => api.get('/api/driver/dashboard')
export const ackInstruction = (id, note) => api.post(`/api/driver/instructions/${id}/ack`, { note })
export const updateDriverTripStatus = (trip_status) => api.patch('/api/driver/trip-status', { trip_status })

// Analytics
export const fetchAnalytics = (params) => api.get('/api/analytics/overview', { params })

// Admin
export const fetchAdminUsers = () => api.get('/api/admin/users')
export const createAdminUser = (body) => api.post('/api/admin/users', body)
export const updateAdminUser = (id, body) => api.patch(`/api/admin/users/${id}`, body)
export const fetchAdminRoutes = () => api.get('/api/admin/routes')
export const fetchAdminBuses = () => api.get('/api/admin/buses')
export const fetchAdminSettings = () => api.get('/api/admin/settings')
export const updateAdminSetting = (key, value) => api.patch(`/api/admin/settings/${key}`, { value })
export const fetchAdminHealth = () => api.get('/api/admin/health')

export default api
