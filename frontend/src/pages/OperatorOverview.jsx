import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, Bus, CheckCircle2, Clock, RefreshCw,
  ShieldCheck, Users, Zap,
} from 'lucide-react'
import {
  fetchAlerts, fetchIncidents, fetchLiveBuses, fetchRecommendation,
  fetchRoutes, fetchRouteStops, fetchStops,
} from '../api'
import { ChennaiNetworkMap } from '../components/SimpleCharts'

function KpiCard({ icon: Icon, label, value, sub, tone = 'blue' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
  }
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tones[tone]}`}>
          <Icon size={18} />
        </div>
      </div>
      <div className="text-2xl font-bold text-slate-900 tabular-nums">{value}</div>
      <div className="text-xs font-medium text-slate-600 mt-0.5">{label}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-1">{sub}</div>}
    </div>
  )
}

export default function OperatorOverview() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [buses, setBuses] = useState([])
  const [incidents, setIncidents] = useState([])
  const [alerts, setAlerts] = useState([])
  const [topRec, setTopRec] = useState(null)
  const [stops, setStops] = useState([])
  const [routeLines, setRouteLines] = useState({})

  const loadAll = async () => {
    setError('')
    setLoading(true)
    try {
      const [bRes, incRes, alRes, sRes, rRes] = await Promise.all([
        fetchLiveBuses(),
        fetchIncidents(),
        fetchAlerts('2026-09-10'),
        fetchStops(),
        fetchRoutes(),
      ])
      const liveBuses = bRes.data || []
      const alertList = alRes.data?.alerts || []
      setBuses(liveBuses)
      setIncidents(incRes.data?.incidents || [])
      setAlerts(alertList)
      setStops(sRes.data?.stops || [])

      const rids = rRes.data?.routes || []
      const lines = {}
      await Promise.all(
        rids.map((rid) =>
          fetchRouteStops(rid).then((res) => { lines[rid] = res.data?.stops || [] }).catch(() => {})
        )
      )
      setRouteLines(lines)

      if (alertList.length > 0) {
        const recRes = await fetchRecommendation(alertList[0].bus_id, '2026-09-10')
        setTopRec(recRes.data)
      } else {
        setTopRec(null)
      }
    } catch (e) {
      setError(e.response?.data?.detail || e.message || 'Failed to load live dashboard data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const totalBuses = buses.length
  const normalBuses = buses.filter((b) => b.status === 'ON_TIME').length
  const delayedBuses = buses.filter((b) => b.status !== 'ON_TIME').length
  const totalAffectedPax = alerts.reduce((s, a) => s + (a.affected_passengers || 0), 0)
  const openIncidents = incidents.filter((i) => i.status !== 'RESOLVED').length

  const networkStatus =
    delayedBuses >= 5 || alerts.some((a) => a.risk_level === 'CRITICAL')
      ? { label: 'Major Disruptions', cls: 'bg-red-50 border-red-200 text-red-700', dot: 'bg-red-600' }
      : delayedBuses >= 2
      ? { label: 'Minor Disruptions', cls: 'bg-amber-50 border-amber-200 text-amber-800', dot: 'bg-amber-500' }
      : { label: 'Healthy', cls: 'bg-green-50 border-green-200 text-green-700', dot: 'bg-green-600' }

  const bestOpt = topRec?.recommended_option

  return (
    <div className="space-y-6">
      {/* Header + Network Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Network Overview</h2>
          <p className="text-sm text-slate-500">Live operational snapshot connected to RippleGuard backend APIs.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${networkStatus.cls}`}>
            <span className={`w-2 h-2 rounded-full ${networkStatus.dot}`} />
            Network Status: {networkStatus.label}
          </span>
          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <KpiCard icon={Bus} label="Active Buses" value={loading ? '…' : totalBuses} sub="Simulated fleet" tone="blue" />
        <KpiCard icon={CheckCircle2} label="Operating Normally" value={loading ? '…' : normalBuses} sub="≥ 15 km/h" tone="green" />
        <KpiCard icon={Clock} label="Delayed / Slow" value={loading ? '…' : delayedBuses} sub="Below target speed" tone="amber" />
        <KpiCard icon={AlertTriangle} label="Problems Predicted" value={loading ? '…' : alerts.length} sub="High/Critical risk" tone="red" />
        <KpiCard icon={Users} label="Passengers Impacted" value={loading ? '…' : totalAffectedPax} sub="Across affected trips" tone="amber" />
        <KpiCard icon={ShieldCheck} label="Active Incidents" value={loading ? '…' : openIncidents} sub="Saved in database" tone="blue" />
      </div>

      {/* Main Decision Row: Problem Predicted + AI Recommended Action */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-600">
              <AlertTriangle size={14} /> Problem Predicted
            </span>
            <Link to="/operator/risks" className="text-xs font-semibold text-blue-600 hover:underline">
              View all risks
            </Link>
          </div>
          {topRec ? (
            <div className="space-y-3 flex-1">
              <h3 className="text-base font-bold text-slate-900">
                Bus {topRec.bus_id} may experience a disruption near {topRec.current_stop || 'corridor stop'}
              </h3>
              <p className="text-sm text-slate-600">{topRec.problem}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Route</div>
                  <div className="text-sm font-bold text-slate-900">{topRec.route_id}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Expected Delay</div>
                  <div className="text-sm font-bold text-red-600">{topRec.delay_before_min ?? '—'} min</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Passengers</div>
                  <div className="text-sm font-bold text-slate-900">{topRec.affected_passengers}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Risk Score</div>
                  <div className="text-sm font-bold text-amber-600">{topRec.risk_score}/100</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500 py-6">No high-risk disruptions detected right now.</div>
          )}
        </div>

        <div className="bg-white border border-blue-200 rounded-xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-600">
              <Zap size={14} /> AI Recommended Action
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
              Ripple Engine
            </span>
          </div>
          {bestOpt ? (
            <div className="space-y-3 flex-1 flex flex-col">
              <h3 className="text-base font-bold text-slate-900">{bestOpt.action_title}</h3>
              <p className="text-sm text-slate-600">{bestOpt.explanation}</p>
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="bg-green-50 border border-green-100 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-green-700 font-semibold">Delay</div>
                  <div className="text-sm font-bold text-green-800">
                    {bestOpt.delay_before_min} → {bestOpt.delay_after_min} min
                  </div>
                </div>
                <div className="bg-green-50 border border-green-100 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-green-700 font-semibold">Passengers</div>
                  <div className="text-sm font-bold text-green-800">
                    {bestOpt.pax_before} → {bestOpt.pax_after}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Crowding Risk</div>
                  <div className="text-sm font-bold text-slate-900">{bestOpt.crowding_risk}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-auto pt-3">
                <Link
                  to="/operator/recommend"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  Review &amp; Approve <ArrowRight size={13} />
                </Link>
                <Link
                  to="/operator/solutions"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                >
                  Compare Possible Solutions
                </Link>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500 py-6">No intervention needed currently.</div>
          )}
        </div>
      </div>

      {/* Live Map + Recent Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Live Bus Network</h3>
            <Link to="/operator/live" className="text-xs font-semibold text-blue-600 hover:underline">
              Open interactive map →
            </Link>
          </div>
          <ChennaiNetworkMap stops={stops} routeLines={routeLines} buses={buses} heightClass="h-72" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Incidents</h3>
            <Link to="/operator/dispatch" className="text-xs font-semibold text-blue-600 hover:underline">
              Dispatch →
            </Link>
          </div>
          <div className="space-y-3 flex-1 overflow-y-auto max-h-72">
            {incidents.length === 0 ? (
              <div className="text-sm text-slate-400 py-6 text-center">No incidents recorded</div>
            ) : (
              incidents.slice(0, 6).map((inc) => (
                <div key={inc.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{inc.bus_id} · {inc.route_id}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      inc.status === 'RESOLVED'
                        ? 'bg-green-100 text-green-700'
                        : inc.status === 'DISPATCHED'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {inc.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-snug">{inc.title}</p>
                  <div className="text-[10px] text-slate-400">
                    Delay ~{inc.expected_delay_min} min · {inc.affected_passengers} pax
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
