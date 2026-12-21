import { useEffect, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { fetchCommunications, fetchDispatch, postCommunication, updateDispatch } from '../api'

export default function DispatchPage() {
  const [dispatches, setDispatches] = useState([])
  const [buses, setBuses] = useState([])
  const [drivers, setDrivers] = useState([])
  const [messages, setMessages] = useState([])
  const [newMsg, setNewMsg] = useState('')
  const [recipient, setRecipient] = useState('driver')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const [dRes, cRes] = await Promise.all([fetchDispatch(), fetchCommunications()])
      setDispatches(dRes.data?.dispatches || [])
      setBuses(dRes.data?.buses || [])
      setDrivers(dRes.data?.drivers || [])
      setMessages(cRes.data?.messages || [])
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    }
  }

  useEffect(() => { load() }, [])

  const handleUpdate = async (id, patch) => {
    setError(''); setFeedback('')
    try {
      await updateDispatch(id, patch)
      setFeedback(`Dispatch #${id} updated.`)
      load()
    } catch (e) {
      setError(e.response?.data?.detail || 'Update failed.')
    }
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!newMsg.trim()) return
    try {
      await postCommunication({ recipient_role: recipient, message: newMsg.trim() })
      setNewMsg('')
      load()
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not send message.')
    }
  }

  const availableBuses = buses.filter((b) => b.availability === 'AVAILABLE')

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Send size={20} className="text-blue-600" /> Bus Dispatch &amp; Communications
        </h2>
        <p className="text-sm text-slate-500">Assign available buses and drivers to operator-approved actions and track acknowledgements.</p>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
      {feedback && <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800 font-medium">{feedback}</div>}

      {/* Available Standby Buses */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {availableBuses.map((b) => (
          <div key={b.bus_id} className="bg-white border border-green-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-900">Bus {b.bus_id}</div>
              <div className="text-xs text-slate-500">Route {b.route_id} · Capacity {b.capacity}</div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold">STANDBY</span>
          </div>
        ))}
      </div>

      {/* Dispatch Queue */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">Approved Dispatch Queue</div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase">
            <tr>
              <th className="text-left py-2.5 px-4">ID</th>
              <th className="text-left py-2.5 px-4">Instruction</th>
              <th className="text-left py-2.5 px-4">Bus</th>
              <th className="text-left py-2.5 px-4">Assign Driver</th>
              <th className="text-left py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dispatches.map((d) => (
              <tr key={d.id}>
                <td className="py-3 px-4 font-bold text-slate-900">#{d.id}</td>
                <td className="py-3 px-4 text-slate-700 max-w-xs">{d.instruction}</td>
                <td className="py-3 px-4 font-semibold">{d.assigned_bus_id} ({d.route_id})</td>
                <td className="py-3 px-4">
                  <select
                    value={d.driver_user_id || ''}
                    onChange={(e) => handleUpdate(d.id, { driver_user_id: Number(e.target.value), status: 'ASSIGNED' })}
                    className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((dr) => <option key={dr.id} value={dr.id}>{dr.full_name}</option>)}
                  </select>
                </td>
                <td className="py-3 px-4">
                  <select
                    value={d.status}
                    onChange={(e) => handleUpdate(d.id, { status: e.target.value })}
                    className="px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold"
                  >
                    {['PENDING', 'ASSIGNED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Communication Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <MessageSquare size={16} className="text-blue-600" /> Communication Timeline
        </h3>
        <form onSubmit={sendMessage} className="flex flex-col sm:flex-row gap-2">
          <select
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="driver">To Drivers</option>
            <option value="dispatcher">To Dispatchers</option>
            <option value="operator">To Operators</option>
          </select>
          <input
            value={newMsg}
            onChange={(e) => setNewMsg(e.target.value)}
            placeholder="Write an operational message…"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">
            Send
          </button>
        </form>
        <div className="space-y-2.5 max-h-64 overflow-y-auto">
          {messages.map((m) => (
            <div key={m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs">
              <div className="flex justify-between text-slate-500 mb-1">
                <span><strong className="text-slate-900">{m.sender_name}</strong> ({m.sender_role}) → {m.recipient_role}</span>
                <span>{m.created_at?.replace('T', ' ').slice(0, 19)}</span>
              </div>
              <p className="text-slate-700">{m.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
