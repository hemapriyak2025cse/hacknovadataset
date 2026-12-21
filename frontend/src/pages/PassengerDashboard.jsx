import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Bus, Clock, LogOut, Search, Shield } from 'lucide-react'
import { fetchLiveBuses, fetchPassengerUpdates } from '../api'
import { useAuth } from '../context/AuthContext'

export default function PassengerDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [updates, setUpdates] = useState({ alerts: [], routes: [] })
  const [buses, setBuses] = useState([])

  useEffect(() => {
    Promise.all([fetchPassengerUpdates(), fetchLiveBuses()])
      .then(([uRes, bRes]) => {
        setUpdates(uRes.data || { alerts: [], routes: [] })
        setBuses(bRes.data || [])
      })
      .catch(() => {})
  }, [])

  const q = query.trim().toLowerCase()
  const filteredBuses = buses.filter((b) =>
    !q ||
    b.bus_id.toLowerCase().includes(q) ||
    b.route_id.toLowerCase().includes(q) ||
    (b.current_stop || '').toLowerCase().includes(q) ||
    (b.next_stop || '').toLowerCase().includes(q)
  )

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <Shield size={17} />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900">RippleGuard Journey Guide</div>
              <div className="text-[11px] text-slate-500">Live bus updates &amp; travel alerts</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-600 font-medium">{user?.full_name}</span>
            <button
              onClick={async () => { await logout(); navigate('/login') }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Search Hero */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Where is my bus?</h1>
          <p className="text-sm text-slate-500">Search by route number (e.g., R01), stop name (e.g., Guindy), or bus ID.</p>
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search route, stop, or bus…"
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </section>

        {/* Service Alerts */}
        {updates.alerts.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Service Updates &amp; Delay Alerts</h2>
            {updates.alerts.map((al) => (
              <div key={al.id} className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
                <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-slate-900">{al.headline}</div>
                  <p className="text-slate-700 text-xs leading-relaxed">{al.message}</p>
                  {al.alternative_route && (
                    <div className="text-xs font-semibold text-blue-700">Suggested alternative: Route {al.alternative_route}</div>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Bus List */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Buses on Route (Simulated Demo Tracking)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredBuses.slice(0, 8).map((b) => {
              const delayed = b.status !== 'ON_TIME'
              return (
                <div key={b.bus_id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bus size={16} className="text-blue-600" />
                      <span className="font-bold text-slate-900">Bus {b.bus_id}</span>
                      <span className="text-xs text-slate-500">· {b.route_id}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${delayed ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-700'}`}>
                      {delayed ? 'Delayed' : 'On time'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Near <strong>{b.current_stop || 'stop'}</strong> → Next: <strong>{b.next_stop || 'Terminal'}</strong>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock size={12} /> {delayed ? 'Expect ~10–18 min delay' : 'Estimated arrival: 5–8 min'}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </main>
    </div>
  )
}
