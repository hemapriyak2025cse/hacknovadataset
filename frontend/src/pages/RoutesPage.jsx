import { useEffect, useState } from 'react'
import { Route as RouteIcon } from 'lucide-react'
import { fetchLiveBuses, fetchRoutes, fetchRouteStops, fetchStops } from '../api'
import { ChennaiNetworkMap } from '../components/SimpleCharts'

export default function RoutesPage() {
  const [routes, setRoutes] = useState([])
  const [selected, setSelected] = useState('R01')
  const [routeLines, setRouteLines] = useState({})
  const [stops, setStops] = useState([])
  const [buses, setBuses] = useState([])

  useEffect(() => {
    Promise.all([fetchRoutes(), fetchStops(), fetchLiveBuses()]).then(async ([rRes, sRes, bRes]) => {
      const rids = rRes.data?.routes || []
      setRoutes(rids)
      setStops(sRes.data?.stops || [])
      setBuses(bRes.data || [])
      const lines = {}
      await Promise.all(rids.map((rid) => fetchRouteStops(rid).then((r) => { lines[rid] = r.data?.stops || [] }).catch(() => {})))
      setRouteLines(lines)
      if (rids.length) setSelected(rids[0])
    })
  }, [])

  const activeStops = routeLines[selected] || []
  const routeBuses = buses.filter((b) => b.route_id === selected)

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <RouteIcon size={20} className="text-blue-600" /> Routes
        </h2>
        <p className="text-sm text-slate-500">Explore stop sequences and assigned buses across all Chennai demo routes.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {routes.map((r) => (
          <button
            key={r}
            onClick={() => setSelected(r)}
            className={`px-4 py-2 rounded-lg text-xs font-bold border transition ${
              selected === r ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <ChennaiNetworkMap stops={stops} routeLines={routeLines} buses={routeBuses} highlightRoute={selected} heightClass="h-80" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Route {selected} Stop Sequence</h3>
            <p className="text-xs text-slate-500">{activeStops.length} stops · {routeBuses.length} assigned buses</p>
          </div>
          <ol className="space-y-2 max-h-64 overflow-y-auto">
            {activeStops.map((s) => (
              <li key={s.stop_id} className="flex items-center gap-2.5 text-xs">
                <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center shrink-0">
                  {s.stop_sequence}
                </span>
                <span className="font-medium text-slate-800">{s.stop_name}</span>
                <span className="text-slate-400 ml-auto font-mono">{s.stop_id}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}
