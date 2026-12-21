import { useEffect, useState } from 'react'
import { CheckCircle2, HelpCircle, Zap } from 'lucide-react'
import { fetchAlerts, fetchRecommendation, postIntervention } from '../api'

export default function WhatShouldWeDo() {
  const [alerts, setAlerts] = useState([])
  const [selectedBus, setSelectedBus] = useState(null)
  const [rec, setRec] = useState(null)
  const [loading, setLoading] = useState(true)
  const [simLoading, setSimLoading] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    fetchAlerts('2026-09-10')
      .then((res) => {
        const list = res.data?.alerts || []
        setAlerts(list)
        if (list.length > 0) loadSimulation(list[0].bus_id)
        else setLoading(false)
      })
      .catch((e) => { setError(e.message); setLoading(false) })
  }, [])

  const loadSimulation = (busId) => {
    setSelectedBus(busId)
    setSimLoading(true)
    setFeedback('')
    setError('')
    fetchRecommendation(busId, '2026-09-10')
      .then((res) => setRec(res.data))
      .catch((e) => setError(e.response?.data?.detail || e.message))
      .finally(() => { setLoading(false); setSimLoading(false) })
  }

  const handleApprove = async (opt) => {
    setError('')
    setFeedback('')
    try {
      await postIntervention({
        bus_id: rec.bus_id,
        route_id: rec.route_id,
        option_label: opt.option,
        recommended_bus_id: opt.bus_id,
        action_summary: opt.action_title,
        reason: opt.explanation,
        delay_before_min: opt.delay_before_min,
        delay_after_min: opt.delay_after_min,
        pax_before: opt.pax_before,
        pax_after: opt.pax_after,
        downstream_impact: opt.other_routes_impact.map((r) => `${r.route_id}: ${r.status}`).join(' · '),
        decision: 'APPROVED',
      })
      setFeedback(`Approved "${opt.action_title}". Dispatch instruction created, driver notified, and passenger service update published.`)
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not save approval.')
    }
  }

  if (loading) return <div className="text-sm text-slate-500 py-8">Loading disruption scenarios…</div>

  const options = rec?.intervention_options || []
  const bestId = rec?.recommended_option?.bus_id

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <HelpCircle size={20} className="text-blue-600" /> Compare Possible Solutions
        </h2>
        <p className="text-sm text-slate-500">
          Every option is simulated by the Ripple Impact Engine to compare delay reduction, passenger relief, and effects on neighboring routes.
        </p>
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">{error}</div>}
      {feedback && (
        <div className="p-3.5 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800 font-medium flex items-center gap-2">
          <CheckCircle2 size={16} /> {feedback}
        </div>
      )}

      {alerts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm">
          No active disruptions require intervention right now.
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-2">Select predicted problem:</span>
            {alerts.map((a) => (
              <button
                key={a.bus_id}
                onClick={() => loadSimulation(a.bus_id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  selectedBus === a.bus_id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                }`}
              >
                Bus {a.bus_id} ({a.route_id}) · {a.risk_level}
              </button>
            ))}
          </div>

          {simLoading ? (
            <div className="text-sm text-slate-500 py-6">Running Ripple Impact simulation…</div>
          ) : rec && (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                <div className="text-sm font-bold text-slate-900">
                  Problem: Bus {rec.bus_id} may be delayed near {rec.current_stop || 'stop'} on Route {rec.route_id}
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  Expected delay: <strong>{rec.delay_before_min} min</strong> · Passengers affected: <strong>{rec.affected_passengers}</strong> · {rec.problem}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {options.map((opt) => {
                  const isBest = opt.bus_id === bestId
                  return (
                    <div
                      key={opt.option}
                      className={`bg-white rounded-xl p-5 shadow-sm flex flex-col border-2 ${
                        isBest ? 'border-blue-600' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-500 uppercase">{opt.option}</span>
                        {isBest && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                            <Zap size={10} /> Best Option
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{opt.action_title}</h3>
                      <p className="text-xs text-slate-600 mt-1.5 mb-4">{opt.explanation}</p>

                      <dl className="space-y-2 text-xs bg-slate-50 rounded-lg p-3 mb-4">
                        <div className="flex justify-between"><dt className="text-slate-500">Delay after action</dt><dd className="font-bold text-green-700">{opt.delay_after_min} min (saved {opt.delay_reduction_min} min)</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Passengers still affected</dt><dd className="font-bold text-slate-900">{opt.pax_after} (was {opt.pax_before})</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Additional crowding risk</dt><dd className="font-semibold text-slate-900">{opt.crowding_risk}</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Resource available</dt><dd className="font-semibold text-green-700">{opt.resource_available ? 'Yes' : 'No'}</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Response ETA</dt><dd className="font-semibold text-slate-900">{opt.eta_minutes} min</dd></div>
                      </dl>

                      <div className="mb-4">
                        <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Other routes affected:</div>
                        <div className="space-y-1">
                          {(opt.other_routes_impact || []).map((ri) => (
                            <div key={ri.route_id} className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-700">{ri.route_id}</span>
                              <span className={
                                ri.status === 'IMPROVED' ? 'text-green-700 font-medium'
                                : ri.status === 'NORMAL' ? 'text-slate-500'
                                : 'text-amber-700 font-medium'
                              }>
                                {ri.note}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={() => handleApprove(opt)}
                        className={`mt-auto w-full py-2 rounded-lg text-xs font-semibold transition ${
                          isBest
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        Approve This Action
                      </button>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
