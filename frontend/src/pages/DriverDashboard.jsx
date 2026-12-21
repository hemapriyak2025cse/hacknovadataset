import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bus, CheckCircle2, LogOut, Shield } from 'lucide-react'
import { ackInstruction, createIncident, fetchDriverDashboard, updateDriverTripStatus } from '../api'
import { useAuth } from '../context/AuthContext'

export default function DriverDashboard() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [reportText, setReportText] = useState('')
  const [msg, setMsg] = useState('')

  const load = () => fetchDriverDashboard().then((r) => setData(r.data)).catch(() => {})
  useEffect(() => { load() }, [])

  const setStatus = async (s) => {
    await updateDriverTripStatus(s)
    setMsg(`Trip status updated to ${s.replace('_', ' ')}.`)
    load()
  }

  const handleAck = async (id) => {
    await ackInstruction(id, 'Acknowledged by driver')
    setMsg(`Instruction #${id} acknowledged.`)
    load()
  }

  const handleReport = async (e) => {
    e.preventDefault()
    if (!reportText.trim()) return
    await createIncident({
      bus_id: data?.bus?.bus_id || 'B101',
      route_id: data?.bus?.route_id || 'R01',
      severity: 'HIGH',
      incident_type: 'DRIVER_REPORT',
      title: reportText.trim(),
      description: 'Reported directly from driver mobile console.',
    })
    setReportText('')
    setMsg('Incident reported to operations center.')
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      <div className="max-w-lg mx-auto space-y-4">
        <header className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center"><Shield size={18} /></div>
            <div>
              <div className="font-bold text-slate-900 text-sm">Driver Console</div>
              <div className="text-xs text-slate-500">{data?.driver?.full_name || 'Loading…'}</div>
            </div>
          </div>
          <button onClick={async () => { await logout(); navigate('/login') }} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100">
            <LogOut size={16} />
          </button>
        </header>

        {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-xs text-green-800 font-medium">{msg}</div>}

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><Bus size={20} /></div>
            <div>
              <div className="text-lg font-bold text-slate-900">Bus {data?.bus?.bus_id || '—'}</div>
              <div className="text-xs text-slate-500">{data?.route?.route_name || `Route ${data?.bus?.route_id || '—'}`}</div>
            </div>
          </div>
          <div className="text-xs text-slate-600">Current Trip Status: <strong className="text-slate-900">{data?.bus?.trip_status || '—'}</strong></div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {['ON_ROUTE', 'DELAYED', 'STOPPED', 'COMPLETED'].map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                  data?.bus?.trip_status === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Operational Instructions</h2>
          {(data?.instructions || []).length === 0 ? (
            <p className="text-xs text-slate-400">No new instructions assigned.</p>
          ) : (
            data.instructions.map((inst) => (
              <div key={inst.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-900">
                  <span>Dispatch #{inst.id} · Route {inst.route_id}</span>
                  <span className="text-blue-600">{inst.status}</span>
                </div>
                <p className="text-xs text-slate-700">{inst.instruction}</p>
                {inst.status !== 'ACKNOWLEDGED' && inst.status !== 'COMPLETED' && (
                  <button
                    onClick={() => handleAck(inst.id)}
                    className="w-full py-2 rounded-lg bg-green-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 size={14} /> Acknowledge Instruction
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleReport} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <AlertTriangle size={15} className="text-amber-600" /> Report an Issue
          </h2>
          <textarea
            rows={2}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            placeholder="e.g., Heavy traffic blockage near Guindy junction"
            className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600">
            Send Report to Operations
          </button>
        </form>
      </div>
    </div>
  )
}
