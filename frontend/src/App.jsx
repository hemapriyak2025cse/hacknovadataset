import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, roleHomePath, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AppShell from './components/AppShell'
import LoginPage from './pages/LoginPage'
import OperatorOverview from './pages/OperatorOverview'
import LiveBusNetwork from './pages/LiveBusNetwork'
import PredictedRisks from './pages/PredictedRisks'
import WhatShouldWeDo from './pages/WhatShouldWeDo'
import AIRecommendations from './pages/AIRecommendations'
import PassengersAffected from './pages/PassengersAffected'
import DispatchPage from './pages/DispatchPage'
import RoutesPage from './pages/RoutesPage'
import TrafficDelays from './pages/TrafficDelays'
import AnalyticsPage from './pages/AnalyticsPage'
import SettingsPage from './pages/SettingsPage'
import DriverDashboard from './pages/DriverDashboard'
import PassengerDashboard from './pages/PassengerDashboard'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={roleHomePath(user.role)} replace />
}

function OperatorRoute({ title, allowed = ['admin', 'operator'], children }) {
  return (
    <ProtectedRoute allowedRoles={allowed}>
      <AppShell title={title}>{children}</AppShell>
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />

        {/* Operator & Admin routes */}
        <Route path="/operator" element={<OperatorRoute title="Network Overview"><OperatorOverview /></OperatorRoute>} />
        <Route path="/operator/live" element={<OperatorRoute title="Live Bus Network"><LiveBusNetwork /></OperatorRoute>} />
        <Route path="/operator/risks" element={<OperatorRoute title="Problems Predicted"><PredictedRisks /></OperatorRoute>} />
        <Route path="/operator/solutions" element={<OperatorRoute title="Compare Possible Solutions"><WhatShouldWeDo /></OperatorRoute>} />
        <Route path="/operator/recommend" element={<OperatorRoute title="AI Recommendations"><AIRecommendations /></OperatorRoute>} />
        <Route path="/operator/passengers" element={<OperatorRoute title="Passengers Impacted"><PassengersAffected /></OperatorRoute>} />
        <Route path="/operator/dispatch" element={<OperatorRoute title="Bus Dispatch" allowed={['admin', 'operator', 'dispatcher']}><DispatchPage /></OperatorRoute>} />
        <Route path="/operator/routes" element={<OperatorRoute title="Routes" allowed={['admin', 'operator', 'dispatcher']}><RoutesPage /></OperatorRoute>} />
        <Route path="/operator/traffic" element={<OperatorRoute title="Traffic & Delays"><TrafficDelays /></OperatorRoute>} />
        <Route path="/operator/analytics" element={<OperatorRoute title="Analytics"><AnalyticsPage /></OperatorRoute>} />
        <Route path="/operator/settings" element={<OperatorRoute title="Admin Settings" allowed={['admin']}><SettingsPage /></OperatorRoute>} />

        {/* Dispatcher dedicated console */}
        <Route path="/dispatch" element={<OperatorRoute title="Dispatcher Console" allowed={['admin', 'dispatcher']}><DispatchPage /></OperatorRoute>} />
        <Route path="/dispatch/live" element={<OperatorRoute title="Live Bus Network" allowed={['admin', 'dispatcher']}><LiveBusNetwork /></OperatorRoute>} />
        <Route path="/dispatch/routes" element={<OperatorRoute title="Routes" allowed={['admin', 'dispatcher']}><RoutesPage /></OperatorRoute>} />

        {/* Driver mobile-friendly console */}
        <Route path="/driver" element={<ProtectedRoute allowedRoles={['admin', 'driver']}><DriverDashboard /></ProtectedRoute>} />

        {/* Separate Passenger portal */}
        <Route path="/passenger" element={<ProtectedRoute allowedRoles={['admin', 'operator', 'dispatcher', 'driver', 'passenger']}><PassengerDashboard /></ProtectedRoute>} />

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </AuthProvider>
  )
}
