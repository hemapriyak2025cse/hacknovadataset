"""Alternate bus finder and deterministic Ripple Impact Engine."""
from app.services.gps_service import get_all_buses, get_bus
from app.services.google_routes_service import get_traffic
from app.services.gtfs_service import _haversine
from app.services.passenger_service import get_affected_passengers
from app.utils.data_loader import route_stops_df


def _estimate_base_delay_min(speed_kmph: float, traffic_delay_min: float = 0.0) -> float:
    speed_penalty = max(0.0, 26.0 - speed_kmph) * 0.75
    return round(max(4.0, speed_penalty + traffic_delay_min), 1)


def find_alternate_buses(broken_bus_id: str, breakdown_stop_seq: int, service_date: str = "2026-09-10") -> list[dict]:
    broken = get_bus(broken_bus_id)
    if not broken:
        return []

    broken_route = broken["route_id"]
    broken_lat = broken["latitude"]
    broken_lon = broken["longitude"]

    downstream_stops = route_stops_df[
        (route_stops_df["route_id"] == broken_route) &
        (route_stops_df["stop_sequence"] > breakdown_stop_seq)
    ]["stop_id"].tolist()

    candidates = []
    for bus in get_all_buses():
        if bus["bus_id"] == broken_bus_id:
            continue
        bus_route = bus["route_id"]
        overlap = route_stops_df[
            (route_stops_df["route_id"] == bus_route) &
            (route_stops_df["stop_id"].isin(downstream_stops))
        ]
        dist_km = _haversine(bus["latitude"], bus["longitude"], broken_lat, broken_lon)
        if overlap.empty and dist_km > 8.0:
            continue

        speed = max(bus["speed_kmph"], 12.0)
        eta_min = round(dist_km / speed * 60, 1)

        traffic = get_traffic(bus["latitude"], bus["longitude"], broken_lat, broken_lon)
        if traffic["traffic_available"]:
            eta_min = traffic["eta_minutes"]

        coverage = len(overlap) / max(len(downstream_stops), 1)
        is_standby = bus["bus_id"] in ("B202", "B302", "B503")
        score = round((coverage * 45) - (eta_min * 0.6) + (35 - min(dist_km * 3, 35)) + (12 if is_standby else 0), 1)

        candidates.append({
            "bus_id": bus["bus_id"],
            "route_id": bus_route,
            "current_lat": bus["latitude"],
            "current_lon": bus["longitude"],
            "current_speed_kmph": bus["speed_kmph"],
            "distance_to_incident_km": round(dist_km, 2),
            "eta_minutes": eta_min,
            "downstream_stops_covered": int(len(overlap)),
            "coverage_ratio": round(coverage, 2),
            "traffic_source": traffic["source"],
            "is_standby": is_standby,
            "score": score,
        })

    candidates.sort(key=lambda x: -x["score"])
    return candidates[:6]


def compute_ripple_impact(
    broken_bus_id: str,
    breakdown_stop_seq: int,
    service_date: str = "2026-09-10",
    traffic_delay_min: float = 0.0,
) -> dict:
    broken = get_bus(broken_bus_id)
    if not broken:
        return {}

    route_id = broken["route_id"]
    impact = get_affected_passengers(broken_bus_id, route_id, breakdown_stop_seq, service_date)
    affected_pax = max(impact["affected_passenger_count"], 12 if broken["speed_kmph"] < 15 else 0)
    delay_before = _estimate_base_delay_min(broken["speed_kmph"], traffic_delay_min)

    candidates = find_alternate_buses(broken_bus_id, breakdown_stop_seq, service_date)
    all_routes = sorted(route_stops_df["route_id"].unique().tolist())

    options = []
    for i, cand in enumerate(candidates[:3]):
        cand_pax_data = get_affected_passengers(cand["bus_id"], cand["route_id"], 1, service_date)
        secondary_pax = 0 if cand["is_standby"] else cand_pax_data["affected_passenger_count"]

        reduction_factor = min(0.75, 0.35 + cand["coverage_ratio"] * 0.35 + (0.10 if cand["is_standby"] else 0.0))
        delay_after = round(max(2.0, min(delay_before * (1 - reduction_factor), delay_before - 2.0)), 1)
        pax_after = int(round(affected_pax * max(0.15, 1 - reduction_factor)))

        crowding_risk = "LOW" if cand["is_standby"] else ("MEDIUM" if secondary_pax < 25 else "HIGH")
        action_type = "DEPLOY_STANDBY" if cand["is_standby"] else ("REROUTE_SHARED_CORRIDOR" if cand["coverage_ratio"] > 0.25 else "REASSIGN_BUS")
        action_title = (
            f"Deploy standby Bus {cand['bus_id']}"
            if cand["is_standby"]
            else f"Reassign Bus {cand['bus_id']} from {cand['route_id']}"
        )

        # Build deterministic per-route ripple summary
        other_routes_impact = []
        for r in all_routes:
            if r == route_id:
                other_routes_impact.append({
                    "route_id": r,
                    "status": "IMPROVED",
                    "note": f"Delay reduced from {delay_before:.0f} to {delay_after:.0f} min",
                })
            elif r == cand["route_id"] and not cand["is_standby"]:
                other_routes_impact.append({
                    "route_id": r,
                    "status": "MINOR_IMPACT" if secondary_pax < 25 else "CROWDING_RISK",
                    "note": f"~{secondary_pax} riders may experience minor headway gap",
                })
            else:
                other_routes_impact.append({
                    "route_id": r,
                    "status": "NORMAL",
                    "note": "No significant impact",
                })

        score = round(
            (delay_before - delay_after) * 3.0
            + (affected_pax - pax_after) * 1.1
            + cand["coverage_ratio"] * 20
            - cand["eta_minutes"] * 0.6
            - (secondary_pax * 0.4),
            1,
        )

        options.append({
            "option": f"Option {chr(65 + i)}",
            "action_type": action_type,
            "action_title": action_title,
            "bus_id": cand["bus_id"],
            "route_id": cand["route_id"],
            "resource_available": True,
            "is_standby": cand["is_standby"],
            "eta_minutes": cand["eta_minutes"],
            "distance_km": cand["distance_to_incident_km"],
            "downstream_stops_covered": cand["downstream_stops_covered"],
            "coverage_ratio": cand["coverage_ratio"],
            "delay_before_min": delay_before,
            "delay_after_min": delay_after,
            "delay_reduction_min": round(delay_before - delay_after, 1),
            "pax_before": affected_pax,
            "pax_after": pax_after,
            "pax_saved": max(0, affected_pax - pax_after),
            "secondary_pax_impact": secondary_pax,
            "crowding_risk": crowding_risk,
            "other_routes_impact": other_routes_impact,
            "overall_score": score,
            "explanation": (
                f"{action_title}: reduces delay from {delay_before:.0f} to {delay_after:.0f} min, "
                f"cuts affected passengers from {affected_pax} to {pax_after}, "
                f"and keeps {len([x for x in other_routes_impact if x['status']=='NORMAL'])} other routes normal."
            ),
        })

    options.sort(key=lambda x: -x["overall_score"])
    best = options[0] if options else None

    return {
        "broken_bus": broken_bus_id,
        "route_id": route_id,
        "breakdown_stop_seq": breakdown_stop_seq,
        "delay_before_min": delay_before,
        "direct_passenger_impact": affected_pax,
        "downstream_stops": impact["downstream_stops"],
        "intervention_options": options,
        "recommended_option": best,
        "ripple_note": (
            "Ripple Impact Engine evaluates delay reduction, passenger relief, route coverage, "
            "and secondary impact on neighboring routes for every candidate action."
        ),
    }
