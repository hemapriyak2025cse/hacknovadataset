"""Real backend-computed analytics API (no fabricated historical trends)."""
from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.auth.security import require_roles
from app.db.database import get_connection
from app.services.gps_service import get_all_buses
from app.utils.data_loader import tickets_df

router = APIRouter(prefix="/analytics", tags=["Analytics"])
analytics_access = require_roles("admin", "operator")


@router.get("/overview")
def analytics_overview(
    route_id: Optional[str] = Query(default=None),
    date: Optional[str] = Query(default=None),
    user: dict = Depends(analytics_access),
):
    buses = get_all_buses()
    if route_id:
        buses = [b for b in buses if b["route_id"] == route_id]

    total_buses = len(buses)
    on_time = sum(1 for b in buses if b["speed_kmph"] >= 15)
    delayed = sum(1 for b in buses if 5 <= b["speed_kmph"] < 15)
    stopped = sum(1 for b in buses if b["speed_kmph"] < 5)
    on_time_pct = round((on_time / total_buses) * 100, 1) if total_buses else 0.0
    avg_delay = round(
        sum(max(0.0, 26.0 - b["speed_kmph"]) * 0.75 for b in buses) / total_buses, 1
    ) if total_buses else 0.0

    # Real ticket demand from passenger_tickets.csv
    df = tickets_df.copy()
    if route_id:
        df = df[df["route_id"] == route_id]
    if date:
        df = df[df["boarding_date"] == date]

    route_demand = (
        df.groupby("route_id", as_index=False)["passenger_count"].sum()
        .sort_values("route_id")
        .rename(columns={"passenger_count": "passengers"})
        .to_dict("records")
    )
    daily_demand = (
        df.groupby("boarding_date", as_index=False)["passenger_count"].sum()
        .sort_values("boarding_date")
        .rename(columns={"boarding_date": "date", "passenger_count": "passengers"})
        .to_dict("records")
    )
    stop_demand = (
        df.groupby("source_stop", as_index=False)["passenger_count"].sum()
        .sort_values("passenger_count", ascending=False)
        .head(10)
        .rename(columns={"source_stop": "stop_id", "passenger_count": "passengers"})
        .to_dict("records")
    )

    with get_connection() as conn:
        inc_rows = conn.execute("SELECT status, severity, route_id FROM incidents").fetchall()
        int_rows = conn.execute(
            "SELECT decision, delay_before_min, delay_after_min, pax_before, pax_after, route_id FROM interventions"
        ).fetchall()

    if route_id:
        inc_rows = [r for r in inc_rows if r["route_id"] == route_id]
        int_rows = [r for r in int_rows if r["route_id"] == route_id]

    approved = [r for r in int_rows if r["decision"] == "APPROVED"]
    avg_delay_saved = round(
        sum(max(0.0, (r["delay_before_min"] or 0) - (r["delay_after_min"] or 0)) for r in approved) / len(approved), 1
    ) if approved else 0.0
    total_pax_helped = int(
        sum(max(0, (r["pax_before"] or 0) - (r["pax_after"] or 0)) for r in approved)
    )

    route_reliability = []
    for rid in sorted({b["route_id"] for b in buses}):
        rb = [b for b in buses if b["route_id"] == rid]
        ok = sum(1 for b in rb if b["speed_kmph"] >= 15)
        avg_spd = sum(b["speed_kmph"] for b in rb) / len(rb)
        route_reliability.append({
            "route_id": rid,
            "buses": len(rb),
            "on_time_pct": round((ok / len(rb)) * 100, 1),
            "avg_speed_kmph": round(avg_spd, 1),
            "avg_delay_min": round(max(0.0, 26.0 - avg_spd) * 0.75, 1),
        })

    return {
        "summary": {
            "total_buses": total_buses,
            "on_time_buses": on_time,
            "delayed_buses": delayed,
            "stopped_buses": stopped,
            "on_time_performance_pct": on_time_pct,
            "avg_delay_min": avg_delay,
            "total_incidents": len(inc_rows),
            "approved_interventions": len(approved),
            "avg_delay_saved_min": avg_delay_saved,
            "total_passengers_helped": total_pax_helped,
            "bus_utilization_pct": round((total_buses / max(16, total_buses)) * 100, 1),
        },
        "route_demand": route_demand,
        "daily_demand": daily_demand,
        "stop_demand": stop_demand,
        "route_reliability": route_reliability,
        "interventions_comparison": [
            {
                "route_id": r["route_id"],
                "delay_before": r["delay_before_min"],
                "delay_after": r["delay_after_min"],
                "pax_before": r["pax_before"],
                "pax_after": r["pax_after"],
            }
            for r in approved
        ],
        "data_note": "Computed directly from passenger_tickets.csv (2026-09-01 to 2026-09-14), current simulated bus telemetry, and persistent SQLite operational records.",
    }
