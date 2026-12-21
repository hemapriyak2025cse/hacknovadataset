import { useEffect, useState } from 'react'
import { CheckCircle2, Settings, ShieldCheck } from 'lucide-react'
import {
  createAdminUser, fetchAdminHealth, fetchAdminSettings, fetchAdminUsers,
  fetchMLSuiteStatus, updateAdminSetting, updateAdminUser,
} from '../api'

export default function SettingsPage() {
  const [users, setUsers] = useState([])
  const [settings, setSettings] = useState([])
  const [apiCfg, setApiCfg] = useState(null)
  const [health, setHealth] = useState(null)
  const [mlStatus, setMlStatus] = useState(null)
  const [newUser, setNewUser] = useState({ full_name: '', email: '', password: '', role: 'operator' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const load = async () => {
    try {
      const [uRes, sRes, hRes, mRes] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminSettings(),
        fetchAdminHealth(),
        fetchMLSuiteStatus(),
      ])
      setUsers(uRes.data?.users || [])
      setSettings(sRes.data?.settings || [])
      setApiCfg(sRes.data?.api_config)
      setHealth(hRes.data)
      setMlStatus(mRes.data)
    } catch (e) {
      setErr(e.response?.data?.detail || e.message)
    }
  }

  useEffect(() => { load() }, [])

  const handleCreateUser = async (e) => {
    e.preventDefault()
    setErr(''); setMsg('')
    try {
      await createAdminUser(newUser)
      setNewUser({ full_name: '', email: '', password: '', role: 'operator' })
      setMsg('User created successfully.')
      load()
    } catch (e2) {
      setErr(e2.response?.data?.detail || 'Could not create user.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Settings size={20} className="text-blue-600" /> Admin Settings &amp; System Health
        </h2>
        <p className="text-sm text-slate-500">Manage users, roles, system configuration, API status, and ML model metrics.</p>
      </div>

      {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>}
      {msg && <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-800 flex items-center gap-1.5"><CheckCircle2 size={14} />{msg}</div>}

      {/* System Health & ML Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck size={16} className="text-green-600" /> Backend &amp; API Health
          </h3>
          <dl className="text-xs space-y-2">
            <div className="flex justify-between"><dt className="text-slate-500">Backend status</dt><dd className="font-bold text-green-700 uppercase">{health?.status || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Database</dt><dd className="font-semibold text-slate-900">{apiCfg?.database || 'SQLite'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Google Routes API Key</dt><dd className="font-semibold text-slate-900">{apiCfg?.google_routes_configured ? 'Configured' : 'Not set (using fallback)'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Records</dt><dd className="font-semibold text-slate-900">{health?.counts ? `${health.counts.users} users · ${health.counts.incidents} incidents · ${health.counts.dispatches} dispatches` : '—'}</dd></div>
          </dl>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">ML Model Suite Metrics (Honest Evaluation)</h3>
          {mlStatus?.metrics ? (
            <dl className="text-xs space-y-2">
              <div className="flex justify-between"><dt className="text-slate-500">Delay Regressor (XGB)</dt><dd className="font-semibold">MAE {mlStatus.metrics.delay_regressor.mae} · RMSE {mlStatus.metrics.delay_regressor.rmse} · R² {mlStatus.metrics.delay_regressor.r2}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Crowding Regressor (XGB)</dt><dd className="font-semibold">MAE {mlStatus.metrics.crowding_regressor.mae} · R² {mlStatus.metrics.crowding_regressor.r2}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Disruption Classifier (XGB)</dt><dd className="font-semibold">Acc {mlStatus.metrics.disruption_classifier.accuracy} · F1 {mlStatus.metrics.disruption_classifier.f1}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Anomaly Detector (IF)</dt><dd className="font-semibold">Flagged {Math.round(mlStatus.metrics.anomaly_detector.flagged_rate_test * 100)}% (unsupervised)</dd></div>
            </dl>
          ) : (
            <div className="text-xs text-slate-400">Loading model metrics…</div>
          )}
        </div>
      </div>

      {/* User Management */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900">User Management</h3>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input required placeholder="Full name" value={newUser.full_name} onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required type="email" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required type="password" placeholder="Password (min 6)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white">
            {['admin', 'operator', 'dispatcher', 'driver', 'passenger'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button type="submit" className="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">Add User</button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="text-left py-2.5 px-3">Name</th>
                <th className="text-left py-2.5 px-3">Email</th>
                <th className="text-left py-2.5 px-3">Role</th>
                <th className="text-left py-2.5 px-3">Status</th>
                <th className="text-left py-2.5 px-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{u.full_name}</td>
                  <td className="py-2.5 px-3 text-slate-600">{u.email}</td>
                  <td className="py-2.5 px-3">
                    <select
                      value={u.role}
                      onChange={async (e) => { await updateAdminUser(u.id, { role: e.target.value }); load() }}
                      className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
                    >
                      {['admin', 'operator', 'dispatcher', 'driver', 'passenger'].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      onClick={async () => { await updateAdminUser(u.id, { is_active: !u.is_active }); load() }}
                      className="text-blue-600 hover:underline font-semibold"
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* System Settings */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Platform Configuration</h3>
        <div className="divide-y divide-slate-100">
          {settings.map((st) => (
            <div key={st.key} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{st.key}</div>
                <div className="text-slate-500">{st.description}</div>
              </div>
              <button
                onClick={async () => {
                  const next = st.value === 'true' ? 'false' : st.value === 'false' ? 'true' : st.value
                  await updateAdminSetting(st.key, next)
                  load()
                }}
                className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold hover:bg-slate-200"
              >
                {st.value}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
