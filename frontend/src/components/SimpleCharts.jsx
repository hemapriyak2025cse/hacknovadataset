import { useMemo } from 'react'

const ROUTE_COLORS = {
  R01: '#2563EB',
  R02: '#059669',
  R03: '#D97706',
  R04: '#7C3AED',
  R05: '#DC2626',
}

export function SimpleBarChart({ data, labelKey = 'label', valueKey = 'value', color = '#2563EB', unit = '' }) {
  if (!data || data.length === 0) {
    return <div className="text-sm text-slate-400 py-8 text-center">No data available</div>
  }
  const max = Math.max(...data.map((d) => Number(d[valueKey]) || 0), 1)
  return (
    <div className="space-y-2.5">
      {data.map((item, idx) => {
        const val = Number(item[valueKey]) || 0
        const pct = Math.max(2, (val / max) * 100)
        return (
          <div key={idx} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700 truncate pr-2">{item[labelKey]}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {val}{unit}
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: item.color || color }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function SimpleLineChart({ data, labelKey = 'label', valueKey = 'value', color = '#2563EB' }) {
  if (!data || data.length < 2) {
    return <div className="text-sm text-slate-400 py-8 text-center">Not enough data points</div>
  }
  const width = 560
  const height = 180
  const padX = 24
  const padY = 20
  const values = data.map((d) => Number(d[valueKey]) || 0)
  const minV = Math.min(...values) * 0.9
  const maxV = Math.max(...values, minV + 1)

  const points = data.map((d, i) => {
    const x = padX + (i / (data.length - 1)) * (width - padX * 2)
    const y = height - padY - (((Number(d[valueKey]) || 0) - minV) / (maxV - minV)) * (height - padY * 2)
    return { x, y, val: d[valueKey], label: d[labelKey] }
  })

  const poly = points.map((p) => `${p.x},${p.y}`).join(' ')
  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48">
        {[0, 0.5, 1].map((t) => {
          const y = padY + t * (height - padY * 2)
          return <line key={t} x1={padX} x2={width - padX} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
        })}
        <polyline fill="none" stroke={color} strokeWidth="2.5" points={poly} strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke={color} strokeWidth="2" />
            {(i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 5) === 0) && (
              <text x={p.x} y={height - 4} textAnchor="middle" fontSize="9" fill="#64748B">
                {String(p.label).slice(5)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function ChennaiNetworkMap({
  stops = [],
  routeLines = {},
  buses = [],
  selectedBusId = null,
  highlightRoute = null,
  onSelectBus = null,
  heightClass = 'h-80',
}) {
  const { project } = useMemo(() => {
    const lats = [...stops.map((s) => s.latitude), ...buses.map((b) => b.latitude)].filter(Boolean)
    const lons = [...stops.map((s) => s.longitude), ...buses.map((b) => b.longitude)].filter(Boolean)
    const minLat = lats.length ? Math.min(...lats) - 0.015 : 12.84
    const maxLat = lats.length ? Math.max(...lats) + 0.015 : 13.13
    const minLon = lons.length ? Math.min(...lons) - 0.015 : 80.07
    const maxLon = lons.length ? Math.max(...lons) + 0.015 : 80.30

    const W = 720
    const H = 380
    return {
      project: (lat, lon) => ({
        x: ((lon - minLon) / Math.max(maxLon - minLon, 0.01)) * (W - 60) + 30,
        y: H - (((lat - minLat) / Math.max(maxLat - minLat, 0.01)) * (H - 50) + 25),
      }),
    }
  }, [stops, buses])

  const statusColor = (status) => {
    if (status === 'STOPPED') return '#DC2626'
    if (status === 'SLOW') return '#D97706'
    return '#16A34A'
  }

  return (
    <div className={`relative w-full ${heightClass} bg-slate-50 border border-slate-200 rounded-xl overflow-hidden`}>
      <svg viewBox="0 0 720 380" className="w-full h-full">
        {/* Route lines */}
        {Object.entries(routeLines).map(([rid, rStops]) => {
          const valid = (rStops || []).filter((s) => s.latitude && s.longitude)
          if (valid.length < 2) return null
          const pts = valid.map((s) => {
            const p = project(s.latitude, s.longitude)
            return `${p.x},${p.y}`
          }).join(' ')
          const dimmed = highlightRoute && highlightRoute !== rid
          return (
            <polyline
              key={rid}
              points={pts}
              fill="none"
              stroke={ROUTE_COLORS[rid] || '#64748B'}
              strokeWidth={highlightRoute === rid ? 4 : 2.5}
              strokeOpacity={dimmed ? 0.15 : 0.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )
        })}

        {/* Stops */}
        {stops.filter((s) => s.latitude && s.longitude).map((s) => {
          const p = project(s.latitude, s.longitude)
          return (
            <g key={s.stop_id}>
              <circle cx={p.x} cy={p.y} r="3" fill="#fff" stroke="#94A3B8" strokeWidth="1.5" />
              <text x={p.x + 5} y={p.y - 4} fontSize="8" fill="#475569">
                {s.stop_name}
              </text>
            </g>
          )
        })}

        {/* Live Bus markers */}
        {buses.filter((b) => b.latitude && b.longitude).map((b) => {
          const p = project(b.latitude, b.longitude)
          const selected = selectedBusId === b.bus_id
          const col = statusColor(b.status)
          return (
            <g
              key={b.bus_id}
              onClick={() => onSelectBus && onSelectBus(b)}
              style={{ cursor: onSelectBus ? 'pointer' : 'default' }}
            >
              {selected && <circle cx={p.x} cy={p.y} r="14" fill={col} fillOpacity="0.2" />}
              <circle cx={p.x} cy={p.y} r={selected ? 9 : 7} fill={col} stroke="#fff" strokeWidth="2" />
              <text
                x={p.x}
                y={p.y + 18}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#0F172A"
              >
                {b.bus_id}
              </text>
            </g>
          )
        })}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center gap-3 text-[10px] font-medium text-slate-600 shadow-sm">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-600" /> On time</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-600" /> Delayed</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-600" /> Stopped</span>
        <span className="text-slate-400">Simulated GPS</span>
      </div>
    </div>
  )
}
