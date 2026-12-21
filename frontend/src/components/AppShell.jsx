import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, BarChart2, Brain, HelpCircle, LayoutDashboard,
  LogOut, Menu, Radio, Route as RouteIcon, Send, Settings, Shield,
  Users, Wifi, WifiOff, X,
} from 'lucide-react'
import { fetchHealth } from '../api'
import { useAuth } from '../context/AuthContext'

const OPERATOR_NAV = [
  { group: 'Network Status', items: [
    { to: '/operator', icon: LayoutDashboard, label: 'Overview', end: true },
    { to: '/operator/live', icon: Radio, label: 'Live Bus Network' },
    { to: '/operator/risks', icon: AlertTriangle, label: 'Problems Predicted' },
  ]},
  { group: 'Decision Support', items: [
    { to: '/operator/solutions', icon: HelpCircle, label: 'Compare Solutions' },
    { to: '/operator/recommend', icon: Brain, label: 'AI Recommendations' },
  ]},
  { group: 'Operations', items: [
    { to: '/operator/passengers', icon: Users, label: 'Passengers Impacted' },
    { to: '/operator/dispatch', icon: Send, label: 'Bus Dispatch' },
    { to: '/operator/routes', icon: RouteIcon, label: 'Routes' },
    { to: '/operator/traffic', icon: Activity, label: 'Traffic & Delays' },
  ]},
  { group: 'System', items: [
    { to: '/operator/analytics', icon: BarChart2, label: 'Analytics' },
    { to: '/operator/settings', icon: Settings, label: 'Settings', roles: ['admin'] },
  ]},
]

const DISPATCHER_NAV = [
  { group: 'Dispatch Console', items: [
    { to: '/dispatch', icon: Send, label: 'Bus Dispatch', end: true },
    { to: '/dispatch/live', icon: Radio, label: 'Live Bus Network' },
    { to: '/dispatch/routes', icon: RouteIcon, label: 'Routes' },
  ]},
]

export default function AppShell({ children, title = 'RippleGuard Control Center' }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [apiOnline, setApiOnline] = useState(true)

  useEffect(() => {
    const check = () => fetchHealth().then(() => setApiOnline(true)).catch(() => setApiOnline(false))
    check()
    const id = setInterval(check, 30000)
    return () => clearInterval(id)
  }, [])

  const navGroups = user?.role === 'dispatcher' ? DISPATCHER_NAV : OPERATOR_NAV

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (clean light SaaS style) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-60 bg-white border-r border-slate-200 flex flex-col transition-transform ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Shield size={17} strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-slate-900 leading-none">RippleGuard</div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5">Transit Intelligence</div>
            </div>
          </div>
          <button className="lg:hidden p-1 text-slate-400" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((g) => {
            const visibleItems = g.items.filter((i) => !i.roles || i.roles.includes(user?.role))
            if (visibleItems.length === 0) return null
            return (
              <div key={g.group}>
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {g.group}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map(({ to, icon: Icon, label, end }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition ${
                          isActive
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`
                      }
                    >
                      <Icon size={16} strokeWidth={1.9} />
                      <span className="truncate">{label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-slate-50">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(user?.full_name || 'U').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{user?.full_name}</div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">{user?.role}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 transition"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                apiOnline
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {apiOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span className="hidden sm:inline">{apiOnline ? 'API Connected' : 'API Offline'}</span>
            </span>
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
              Demo Data · 2026-09-10
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
