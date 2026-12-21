import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { fetchMLRisk, fetchMLSuitePredict } from '../api'

export default function PredictedRisks() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(null)
  const [suiteDetails, setSuiteDetails] = useState({})

  useEffect(() => {
    fetchMLRisk('2026-09-10', 9)
      .then((res) => setItems(res.data?.predictions || []))
      .catch((e) => setError(e.response?.data?.detail || e.message))
      .finally(() => setLoading(false))
  }, [])

  const toggleDetails = async (busId) => {
    if (expanded === busId) {
      setExpanded(null)
      return
    }
    setExpanded(busId)
    if (!suiteDetails[busId]) {
      try {
        const res = await fetchMLSuitePredict(busId, '2026-09-10', 9)
        setSuiteDetails((prev) => ({ ...prev, [busId]: res.data }))
      } catch {
        // leave empty if unavailable
      }
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Problems Predicted</h2>
        <p className="text-sm text-slate-500">Upcoming operational delays, crowding, and unusual bus behavior identified by our ML models.</p>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
      {loading && <div className="text-sm text-slate-500 py-8">Loading predictions…</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.slice(0, 10).map((item) => {
          const isOpen = expanded === item.bus_id
          const det = suiteDetails[item.bus_id]
          const badgeCls =
            item.risk_level === 'CRITICAL' ? 'bg-red-100 text-red-700'
            : item.risk_level === 'HIGH' ? 'bg-orange-100 text-orange-700'
            : item.risk_level === 'MEDIUM' ? 'bg-amber-100 text-amber-800'
            : 'bg-green-100 text-green-700'

          return (
            <div key={item.bus_id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">Bus {item.bus_id} · Route {item.route_id}</div>
                    <div className="text-xs text-slate-500">Near {item.current_stop || 'corridor'} · Speed {item.speed_kmph} km/h</div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}>{item.risk_level}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-3">
                <div><span className="text-slate-400">What may happen:</span> <span className="font-medium text-slate-800">{item.top_reasons?.[0] || 'Possible delay'}</span></div>
                <div><span className="text-slate-400">Where:</span> <span className="font-medium text-slate-800">{item.current_stop || item.route_id}</span></div>
                <div><span className="text-slate-400">When:</span> <span className="font-medium text-slate-800">Next 10–20 min</span></div>
                <div><span className="text-slate-400">Risk score:</span> <span className="font-bold text-slate-900">{item.risk_score}/100</span></div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={() => toggleDetails(item.bus_id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  {isOpen ? 'Hide Prediction Details' : 'View Prediction Details'}
                  {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                <Link to="/operator/solutions" className="text-xs font-semibold text-slate-600 hover:text-slate-900">
                  Compare solutions →
                </Link>
              </div>

              {isOpen && (
                <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
                  {det ? (
                    <>
                      <div><strong className="text-slate-800">XGBoost Delay Prediction:</strong> {det.predicted_delay_min} min</div>
                      <div><strong className="text-slate-800">XGBoost Crowding Estimate:</strong> {det.predicted_crowding_pct}% capacity</div>
                      <div><strong className="text-slate-800">Disruption Probability:</strong> {Math.round(det.disruption_probability * 100)}% ({det.disruption_risk_label})</div>
                      <div><strong className="text-slate-800">Isolation Forest Anomaly:</strong> {det.anomaly_detected ? 'Unusual behavior flagged' : 'Normal pattern'}</div>
                    </>
                  ) : (
                    <div>Loading model details…</div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
