import { useEffect, useState } from 'react'
import { Brain, CheckCircle2, XCircle } from 'lucide-react'
import { fetchAlerts, fetchInterventions, fetchRecommendation, postIntervention } from '../api'

export default function AIRecommendations() {
  const [bestRecs, setBestRecs] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [aRes, hRes] = await Promise.all([fetchAlerts('2026-09-10'), fetchInterventions()])
      setHistory(hRes.data?.interventions || [])
      const alerts = (aRes.data?.alerts || []).slice(0, 4)
      const recs = await Promise.all(
        alerts.map((a) => fetchRecommendation(a.bus_id, '2026-09-10').then((r) => r.data).catch(() => null))
      )
      setBestRecs(recs.filter((r) => r && r.recommended_option))
    } catch (e) {
      setErr(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const approve = async (rec) => {
    const opt = rec.recommended_option
    setErr(''); setMsg('')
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
      setMsg(`Action approved for ${rec.bus_id}. Saved to database and queued for dispatch.`)
      load()
    } catch (e) {
      setErr(e.response?.data?.detail || 'Failed to approve action.')
    }
  }

  const submitReject = async () => {
    if (!rejectReason.trim()) return
    const opt = rejectTarget.recommended_option
    setErr(''); setMsg('')
    try {
      await postIntervention({
        bus_id: rejectTarget.bus_id,
        route_id: rejectTarget.route_id,
        option_label: opt.option,
        recommended_bus_id: opt.bus_id,
        action_summary: opt.action_title,
        reason: opt.explanation,
        delay_before_min: opt.delay_before_min,
        delay_after_min: opt.delay_after_min,
        pax_before: opt.pax_before,
        pax_after: opt.pax_after,
        decision: 'REJECTED',
        rejection_reason: rejectReason.trim(),
      })
      setMsg(`Action rejected for ${rejectTarget.bus_id}. Reason saved.`)
      setRejectTarget(null)
      setRejectReason('')
      load()
    } catch (e) {
      setErr(e.response?.data?.detail || 'Failed to record rejection.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Brain size={20} className="text-blue-600" /> AI Recommendations
        </h2>
        <p className="text-sm text-slate-500">Approve or reject the best intervention calculated by the Ripple Impact Engine.</p>
      </div>

      {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>}
      {msg && <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800 font-medium">{msg}</div>}

      {loading ? (
        <div className="text-sm text-slate-500">Loading recommendations…</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bestRecs.map((rec) => {
            const opt = rec.recommended_option
            return (
              <div key={rec.bus_id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-600 uppercase">Bus {rec.bus_id} · Route {rec.route_id}</div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{opt.action_title}</h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                    {opt.crowding_risk} risk
                  </span>
                </div>
                <p className="text-xs text-slate-600">{opt.explanation}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-green-50 p-2.5 rounded-lg">
                    <span className="text-green-700 block text-[10px] font-semibold uppercase">Delay Reduction</span>
                    <span className="font-bold text-green-900">{opt.delay_before_min} → {opt.delay_after_min} min</span>
                  </div>
                  <div className="bg-green-50 p-2.5 rounded-lg">
                    <span className="text-green-700 block text-[10px] font-semibold uppercase">Passenger Relief</span>
                    <span className="font-bold text-green-900">{opt.pax_before} → {opt.pax_after} affected</span>
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => approve(rec)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                  >
                    <CheckCircle2 size={14} /> Approve Action
                  </button>
                  <button
                    onClick={() => { setRejectTarget(rec); setRejectReason('') }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                  >
                    <XCircle size={14} /> Reject Action
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Reject modal */}
      {rejectTarget && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Reject Recommendation ({rejectTarget.bus_id})</h3>
            <p className="text-xs text-slate-500">Please provide a brief operational reason for audit history.</p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Standby bus already assigned to another corridor"
              className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">Cancel</button>
              <button onClick={submitReject} disabled={!rejectReason.trim()} className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-50">Confirm Reject</button>
            </div>
          </div>
        </div>
      )}

      {/* History */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">Decision History (Persistent)</div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase">
            <tr>
              <th className="text-left py-2.5 px-4">Bus / Route</th>
              <th className="text-left py-2.5 px-4">Action</th>
              <th className="text-left py-2.5 px-4">Impact</th>
              <th className="text-left py-2.5 px-4">Decision</th>
              <th className="text-left py-2.5 px-4">By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-slate-400">No decisions recorded yet.</td></tr>
            ) : (
              history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2.5 px-4 font-bold text-slate-900">{h.bus_id} · {h.route_id}</td>
                  <td className="py-2.5 px-4 text-slate-700">{h.action_summary}</td>
                  <td className="py-2.5 px-4 text-slate-600">{h.delay_before_min}→{h.delay_after_min}m · {h.pax_before}→{h.pax_after} pax</td>
                  <td className="py-2.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${h.decision === 'APPROVED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {h.decision}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">{h.decided_by_name || 'Operator'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
