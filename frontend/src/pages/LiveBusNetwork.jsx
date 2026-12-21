import { useEffect, useState } from 'react'
import { MapPin, RefreshCw } from 'lucide-react'
import { fetchLiveBuses, fetchRoutes, fetchRouteStops, fetchStops } from '../api'
import { ChennaiNetworkMap } from '../components/SimpleCharts'

export default function LiveBusNetwork() {
  const [buses, setBuses] = useState([])
  const [stops, setStops] = useState([])
  const [routes, setRoutes] = useState([])
  const [routeLines, setRouteLines] = useState({})
  const [filterRoute, setFilterRoute] = useState('ALL')
  const [filterStatus, setFilterStatus] = useState('ALL')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [bRes, sRes, rRes] = await Promise.all([fetchLiveBuses(), fetchStops(), fetchRoutes()])
      const bl = bRes.data || []
      setBuses(bl)
      setStops(sRes.data?.stops || [])
      const rids = rRes.data?.routes || []
      setRoutes(rids)
      const lines = {}
      await Promise.all(rids.map((rid) => fetchRouteStops(rid).then((r) => { lines[rid] = r.data?.stops || [] }).catch(() => {})))
      setRouteLines(lines)
      if (!selected && bl.length) setSelected(bl[0])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = buses.filter((b) =>
    (filterRoute === 'ALL' || b.route_id === filterRoute) &&
    (filterStatus === 'ALL' || b.status === filterStatus)
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Live Bus Network</h2>
          <p className="text-sm text-slate-500">Click any bus marker or row to inspect status. Data source: simulated/replayed demo telemetry.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterRoute}
            onChange={(e) => setFilterRoute(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium"
          >
            <option value="ALL">All Routes</option>
            {routes.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="ON_TIME">On Time</option>
            <option value="SLOW">Delayed / Slow</option>
            <option value="STOPPED">Stopped</option>
          </select>
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <ChennaiNetworkMap
            stops={stops}
            routeLines={routeLines}
            buses={filtered}
            selectedBusId={selected?.bus_id}
            highlightRoute={filterRoute === 'ALL' ? null : filterRoute}
            onSelectBus={setSelected}
            heightClass="h-96"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
            <MapPin size={15} className="text-blue-600" /> Bus Details
          </h3>
          {selected ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <div className="text-lg font-bold text-slate-900">{selected.bus_id}</div>
                  <div className="text-xs text-slate-500">Route {selected.route_id}</div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                  selected.status === 'STOPPED' ? 'bg-red-100 text-red-700'
                  : selected.status === 'SLOW' ? 'bg-amber-100 text-amber-800'
                  : 'bg-green-100 text-green-700'
                }`}>
                  {selected.status.replace('_', ' ')}
                </span>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between"><dt className="text-slate-500">Current stop</dt><dd className="font-semibold text-slate-900">{selected.current_stop || '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Next stop</dt><dd className="font-semibold text-slate-900">{selected.next_stop || 'Terminal'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Current speed</dt><dd className="font-semibold text-slate-900">{selected.speed_kmph} km/h</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Risk level</dt><dd className="font-semibold text-slate-900">{selected.risk_level}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Coordinates</dt><dd className="font-mono text-slate-700">{selected.latitude?.toFixed(4)}, {selected.longitude?.toFixed(4)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Data source</dt><dd className="text-slate-500">{selected.data_source}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="text-sm text-slate-400">Select a bus on the map.</div>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left py-3 px-4">Bus ID</th>
              <th className="text-left py-3 px-4">Route</th>
              <th className="text-left py-3 px-4">Current Stop</th>
              <th className="text-left py-3 px-4">Next Stop</th>
              <th className="text-left py-3 px-4">Speed</th>
              <th className="text-left py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((b) => (
              <tr
                key={b.bus_id}
                onClick={() => setSelected(b)}
                className={`cursor-pointer transition ${selected?.bus_id === b.bus_id ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
              >
                <td className="py-2.5 px-4 font-bold text-slate-900">{b.bus_id}</td>
                <td className="py-2.5 px-4 text-slate-600">{b.route_id}</td>
                <td className="py-2.5 px-4 text-slate-700">{b.current_stop || '—'}</td>
                <td className="py-2.5 px-4 text-slate-500">{b.next_stop || 'Terminal'}</td>
                <td className="py-2.5 px-4 tabular-nums">{b.speed_kmph} km/h</td>
                <td className="py-2.5 px-4">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    b.status === 'STOPPED' ? 'bg-red-100 text-red-700'
                    : b.status === 'SLOW' ? 'bg-amber-100 text-amber-800'
                    : 'bg-green-100 text-green-700'
                  }`}>
                    {b.status.replace('_', ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
