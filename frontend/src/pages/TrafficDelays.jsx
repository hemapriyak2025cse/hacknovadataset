import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { fetchLiveBuses, fetchTraffic } from '../api'
import { SimpleBarChart } from '../components/SimpleCharts'

export default function TrafficDelays() {
  const [buses, setBuses] = useState([])
  const [selectedBus, setSelectedBus] = useState('B103')
  const [traffic, setTraffic] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchLiveBuses()
      .then((res) => {
        const list = res.data || []
        setBuses(list)
        if (list.length) loadTraffic(list[0].bus_id)
      })
      .catch((e) => setError(e.message))
  }, [])

  const loadTraffic = (id) => {
    setSelectedBus(id)
    fetchTraffic(id)
      .then((res) => setTraffic(res.data))
      .catch(() => setTraffic(null))
  }

  const byRoute = {}
  buses.forEach((b) => {
    if (!byRoute[b.route_id]) byRoute[b.route_id] = []
    byRoute[b.route_id].push(Math.max(0, 26 - b.speed_kmph) * 0.75)
  })
  const chartData = Object.entries(byRoute).map(([rid, vals]) => ({
    route_id: rid,
    delay: Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)),
  }))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Activity size={20} className="text-blue-600" /> Traffic &amp; Delays
        </h2>
        <p className="text-sm text-slate-500">
          Compare route-wise estimated delays with traffic-aware ETA (uses Google Routes API when configured, otherwise Haversine fallback).
        </p>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Estimated Delay by Route</h3>
          <SimpleBarChart data={chartData} labelKey="route_id" valueKey="delay" color="#D97706" unit=" min" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Segment ETA Check</h3>
            <select
              value={selectedBus}
              onChange={(e) => loadTraffic(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white"
            >
              {buses.map((b) => <option key={b.bus_id} value={b.bus_id}>Bus {b.bus_id} ({b.route_id})</option>)}
            </select>
          </div>
          {traffic ? (
            <dl className="space-y-2.5 text-xs bg-slate-50 rounded-lg p-4">
              <div className="flex justify-between"><dt className="text-slate-500">Segment</dt><dd className="font-semibold text-slate-900">{traffic.from_stop || '—'} → {traffic.to_stop || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Normal duration</dt><dd className="font-semibold text-slate-900">{traffic.static_duration_min ?? '—'} min</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Traffic-aware ETA</dt><dd className="font-bold text-blue-700">{traffic.eta_minutes ?? '—'} min</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Traffic delay</dt><dd className="font-bold text-amber-700">{traffic.traffic_delay_min ?? 0} min</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Source</dt><dd className="font-semibold uppercase text-slate-600">{traffic.source === 'google' ? 'Google Routes API (live traffic)' : 'Fallback estimate (25 km/h urban avg)'}</dd></div>
            </dl>
          ) : (
            <div className="text-xs text-slate-400">Select a bus to check segment ETA.</div>
          )}
        </div>
      </div>
    </div>
  )
}
