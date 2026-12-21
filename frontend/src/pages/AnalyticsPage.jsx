import { useEffect, useState } from 'react'
import { BarChart2 } from 'lucide-react'
import { fetchAnalytics } from '../api'
import { SimpleBarChart, SimpleLineChart } from '../components/SimpleCharts'

export default function AnalyticsPage() {
  const [routeFilter, setRouteFilter] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchAnalytics(routeFilter ? { route_id: routeFilter } : {})
      .then((res) => setData(res.data))
      .catch((e) => setError(e.response?.data?.detail || e.message))
  }, [routeFilter])

  const s = data?.summary || {}

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart2 size={20} className="text-blue-600" /> Analytics
          </h2>
          <p className="text-sm text-slate-500">{data?.data_note || 'Computed directly from backend datasets and database records.'}</p>
        </div>
        <select
          value={routeFilter}
          onChange={(e) => setRouteFilter(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium"
        >
          <option value="">All Routes</option>
          {['R01', 'R02', 'R03', 'R04', 'R05'].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-xs text-slate-500">On-Time Performance</div>
          <div className="text-2xl font-bold text-green-700 mt-1">{s.on_time_performance_pct ?? '—'}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-xs text-slate-500">Avg Estimated Delay</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{s.avg_delay_min ?? '—'} min</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-xs text-slate-500">Approved Interventions</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{s.approved_interventions ?? 0}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-xs text-slate-500">Passengers Helped</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{s.total_passengers_helped ?? 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Daily Passenger Demand (2026-09-01 to 2026-09-14)</h3>
          <SimpleLineChart data={data?.daily_demand || []} labelKey="date" valueKey="passengers" color="#2563EB" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Route Reliability (On-Time %)</h3>
          <SimpleBarChart data={data?.route_reliability || []} labelKey="route_id" valueKey="on_time_pct" color="#16A34A" unit="%" />
        </div>
      </div>
    </div>
  )
}
