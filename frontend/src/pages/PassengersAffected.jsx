import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { fetchAlerts, fetchAnalytics } from '../api'
import { SimpleBarChart } from '../components/SimpleCharts'

export default function PassengersAffected() {
  const [data, setData] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([fetchAnalytics(), fetchAlerts('2026-09-10')])
      .then(([aRes, alRes]) => {
        setData(aRes.data)
        setAlerts(alRes.data?.alerts || [])
      })
      .catch((e) => setError(e.response?.data?.detail || e.message))
  }, [])

  const totalImpacted = alerts.reduce((s, a) => s + (a.affected_passengers || 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Users size={20} className="text-blue-600" /> Passengers Impacted
        </h2>
        <p className="text-sm text-slate-500">Aggregated demand and disruption exposure from passenger_tickets.csv (no personal passenger data shown).</p>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Currently Potentially Impacted</div>
          <div className="text-3xl font-bold text-amber-600 mt-1">{totalImpacted}</div>
          <div className="text-xs text-slate-400 mt-1">Across {alerts.length} at-risk buses</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Passengers Helped (Approved Actions)</div>
          <div className="text-3xl font-bold text-green-600 mt-1">{data?.summary?.total_passengers_helped ?? 0}</div>
          <div className="text-xs text-slate-400 mt-1">From saved operator approvals</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Avg Delay Saved</div>
          <div className="text-3xl font-bold text-blue-600 mt-1">{data?.summary?.avg_delay_saved_min ?? 0} min</div>
          <div className="text-xs text-slate-400 mt-1">Per approved intervention</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Route-wise Passenger Demand</h3>
          <SimpleBarChart data={data?.route_demand || []} labelKey="route_id" valueKey="passengers" color="#2563EB" unit=" pax" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Top Stops by Boarding Demand</h3>
          <SimpleBarChart data={data?.stop_demand || []} labelKey="stop_id" valueKey="passengers" color="#059669" unit=" pax" />
        </div>
      </div>
    </div>
  )
}
