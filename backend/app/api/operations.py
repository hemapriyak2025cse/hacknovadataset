"""Persistent operational workflows: incidents, approvals, dispatch, driver, passenger alerts."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth.security import require_roles
from app.db.database import get_connection, utc_now

router = APIRouter(tags=["Operations"])

ops_view = require_roles("admin", "operator", "dispatcher")
operator_or_admin = require_roles("admin", "operator")
dispatch_manage = require_roles("admin", "dispatcher", "operator")
driver_only = require_roles("admin", "driver")


class IncidentCreateRequest(BaseModel):
    bus_id: str
    route_id: str
    stop_name: Optional[str] = None
    severity: str = Field(default="HIGH", pattern="^(LOW|MEDIUM|HIGH|CRITICAL)$")
    incident_type: str = "DELAY"
    title: str
    description: Optional[str] = None
    expected_delay_min: float = 0
    affected_passengers: int = 0


class IncidentUpdateRequest(BaseModel):
    status: str = Field(pattern="^(OPEN|ACKNOWLEDGED|DISPATCHED|IN_PROGRESS|RESOLVED)$")


class InterventionDecisionRequest(BaseModel):
    incident_id: Optional[int] = None
    bus_id: str
    route_id: str
    option_label: Optional[str] = None
    recommended_bus_id: Optional[str] = None
    action_summary: str
    reason: Optional[str] = None
    delay_before_min: float = 0
    delay_after_min: float = 0
    pax_before: int = 0
    pax_after: int = 0
    downstream_impact: Optional[str] = None
    decision: str = Field(pattern="^(APPROVED|REJECTED)$")
    rejection_reason: Optional[str] = None


class DispatchAssignRequest(BaseModel):
    assigned_bus_id: Optional[str] = None
    driver_user_id: Optional[int] = None
    instruction: Optional[str] = None
    status: Optional[str] = Field(default=None, pattern="^(PENDING|ASSIGNED|ACKNOWLEDGED|IN_PROGRESS|COMPLETED|CANCELLED)$")


class CommMessageRequest(BaseModel):
    dispatch_id: Optional[int] = None
    recipient_role: str = "driver"
    message: str = Field(min_length=1, max_length=500)


class DriverAckRequest(BaseModel):
    note: Optional[str] = None


class DriverTripStatusRequest(BaseModel):
    trip_status: str = Field(pattern="^(ON_ROUTE|DELAYED|STOPPED|COMPLETED|STANDBY)$")


# ── Incidents ────────────────────────────────────────────────────────────────
@router.get("/incidents")
def list_incidents(user: dict = Depends(ops_view)):
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM incidents ORDER BY id DESC LIMIT 100").fetchall()
    return {"incidents": [dict(r) for r in rows]}


@router.post("/incidents", status_code=201)
def create_incident(req: IncidentCreateRequest, user: dict = Depends(require_roles("admin", "operator", "dispatcher", "driver"))):
    now = utc_now()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO incidents (bus_id, route_id, stop_name, severity, incident_type, title, description,
                                   expected_delay_min, affected_passengers, status, reported_by_user_id, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?, 'OPEN', ?,?,?)
            """,
            (
                req.bus_id, req.route_id, req.stop_name, req.severity, req.incident_type,
                req.title, req.description, req.expected_delay_min, req.affected_passengers,
                user["id"], now, now,
            ),
        )
        incident_id = cur.lastrowid
        conn.execute(
            "INSERT INTO communications (sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?)",
            (user["id"], user["role"], user["full_name"], "operator", f"Incident reported on {req.bus_id} ({req.route_id}): {req.title}", now),
        )
        conn.commit()
    return {"id": incident_id, "status": "OPEN", "created_at": now}


@router.patch("/incidents/{incident_id}")
def update_incident(incident_id: int, req: IncidentUpdateRequest, user: dict = Depends(ops_view)):
    now = utc_now()
    with get_connection() as conn:
        cur = conn.execute("UPDATE incidents SET status=?, updated_at=? WHERE id=?", (req.status, now, incident_id))
        if cur.rowcount == 0:
            raise HTTPException(404, "Incident not found.")
        conn.commit()
    return {"id": incident_id, "status": req.status, "updated_at": now}


# ── Operator Approvals / Interventions ───────────────────────────────────────
@router.get("/interventions")
def list_interventions(user: dict = Depends(ops_view)):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT i.*, u.full_name AS decided_by_name
            FROM interventions i
            LEFT JOIN users u ON u.id = i.decided_by_user_id
            ORDER BY i.id DESC LIMIT 100
            """
        ).fetchall()
    return {"interventions": [dict(r) for r in rows]}


@router.post("/interventions", status_code=201)
def record_intervention(req: InterventionDecisionRequest, user: dict = Depends(operator_or_admin)):
    if req.decision == "REJECTED" and not (req.rejection_reason or "").strip():
        raise HTTPException(400, "Please provide a reason when rejecting a recommendation.")

    now = utc_now()
    with get_connection() as conn:
        # Ensure we have an incident record linked
        incident_id = req.incident_id
        if incident_id is None:
            cur_inc = conn.execute(
                """
                INSERT INTO incidents (bus_id, route_id, severity, incident_type, title, description,
                                       expected_delay_min, affected_passengers, status, reported_by_user_id, created_at, updated_at)
                VALUES (?,?, 'HIGH', 'PREDICTED_DISRUPTION', ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    req.bus_id, req.route_id,
                    f"Predicted disruption on {req.bus_id} ({req.route_id})",
                    req.reason or req.action_summary,
                    req.delay_before_min, req.pax_before,
                    "DISPATCHED" if req.decision == "APPROVED" else "OPEN",
                    user["id"], now, now,
                ),
            )
            incident_id = cur_inc.lastrowid
        elif req.decision == "APPROVED":
            conn.execute("UPDATE incidents SET status='DISPATCHED', updated_at=? WHERE id=?", (now, incident_id))

        cur = conn.execute(
            """
            INSERT INTO interventions (incident_id, bus_id, route_id, option_label, recommended_bus_id,
                                       action_summary, reason, delay_before_min, delay_after_min,
                                       pax_before, pax_after, downstream_impact, decision,
                                       rejection_reason, decided_by_user_id, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                incident_id, req.bus_id, req.route_id, req.option_label, req.recommended_bus_id,
                req.action_summary, req.reason, req.delay_before_min, req.delay_after_min,
                req.pax_before, req.pax_after, req.downstream_impact, req.decision,
                req.rejection_reason, user["id"], now, now,
            ),
        )
        intervention_id = cur.lastrowid

        dispatch_id = None
        if req.decision == "APPROVED":
            assigned_bus = req.recommended_bus_id or req.bus_id
            driver_row = conn.execute(
                "SELECT driver_user_id FROM managed_buses WHERE bus_id = ?", (assigned_bus,)
            ).fetchone()
            driver_user_id = driver_row["driver_user_id"] if driver_row else None

            cur_disp = conn.execute(
                """
                INSERT INTO dispatch_instructions (intervention_id, incident_id, assigned_bus_id, target_bus_id,
                                                   route_id, driver_user_id, instruction, status,
                                                   created_by_user_id, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?, 'PENDING', ?,?,?)
                """,
                (
                    intervention_id, incident_id, assigned_bus, req.bus_id,
                    req.route_id, driver_user_id, req.action_summary,
                    user["id"], now, now,
                ),
            )
            dispatch_id = cur_disp.lastrowid

            # Notify dispatcher & driver
            conn.execute(
                "INSERT INTO communications (dispatch_id, sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?,?)",
                (dispatch_id, user["id"], user["role"], user["full_name"], "dispatcher",
                 f"Approved action: {req.action_summary} (Route {req.route_id}). Please assign bus and driver.", now),
            )
            conn.execute(
                "INSERT INTO communications (dispatch_id, sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?,?)",
                (dispatch_id, user["id"], user["role"], user["full_name"], "driver",
                 f"Operational update for {assigned_bus} on {req.route_id}: {req.action_summary}", now),
            )

            # Publish passenger-safe service update (NO internal ML telemetry!)
            conn.execute(
                """
                INSERT INTO passenger_alerts (route_id, severity, headline, message, expected_delay_min, alternative_route, status, created_at, updated_at)
                VALUES (?, 'ADVISORY', ?, ?, ?, ?, 'ACTIVE', ?, ?)
                """,
                (
                    req.route_id,
                    f"Service adjustment in progress on {req.route_id}",
                    f"An extra bus is being dispatched to keep {req.route_id} moving. Expected delay reduced from {req.delay_before_min:.0f} min to about {req.delay_after_min:.0f} min.",
                    req.delay_after_min,
                    "Check alternate buses below",
                    now, now,
                ),
            )
        else:
            conn.execute(
                "INSERT INTO communications (sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?)",
                (user["id"], user["role"], user["full_name"], "operator",
                 f"Recommendation rejected for {req.bus_id} ({req.route_id}). Reason: {req.rejection_reason}", now),
            )

        conn.commit()

    return {
        "id": intervention_id,
        "incident_id": incident_id,
        "dispatch_id": dispatch_id,
        "decision": req.decision,
        "created_at": now,
    }


# ── Dispatch & Communications ────────────────────────────────────────────────
@router.get("/dispatch")
def list_dispatch(user: dict = Depends(ops_view)):
    with get_connection() as conn:
        items = conn.execute(
            """
            SELECT d.*, u.full_name AS driver_name, c.full_name AS created_by_name
            FROM dispatch_instructions d
            LEFT JOIN users u ON u.id = d.driver_user_id
            LEFT JOIN users c ON c.id = d.created_by_user_id
            ORDER BY d.id DESC LIMIT 100
            """
        ).fetchall()
        buses = conn.execute(
            """
            SELECT b.*, u.full_name AS driver_name
            FROM managed_buses b
            LEFT JOIN users u ON u.id = b.driver_user_id
            ORDER BY b.bus_id
            """
        ).fetchall()
        drivers = conn.execute(
            "SELECT id, full_name, email, assigned_bus_id FROM users WHERE role='driver' AND is_active=1 ORDER BY full_name"
        ).fetchall()
    return {
        "dispatches": [dict(r) for r in items],
        "buses": [dict(b) for b in buses],
        "drivers": [dict(d) for d in drivers],
    }


@router.patch("/dispatch/{dispatch_id}")
def update_dispatch(dispatch_id: int, req: DispatchAssignRequest, user: dict = Depends(dispatch_manage)):
    now = utc_now()
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM dispatch_instructions WHERE id = ?", (dispatch_id,)).fetchone()
        if not existing:
            raise HTTPException(404, "Dispatch instruction not found.")

        assigned_bus = req.assigned_bus_id or existing["assigned_bus_id"]
        driver_id = req.driver_user_id if req.driver_user_id is not None else existing["driver_user_id"]
        instruction = req.instruction or existing["instruction"]
        new_status = req.status or ("ASSIGNED" if driver_id else existing["status"])

        conn.execute(
            """
            UPDATE dispatch_instructions
            SET assigned_bus_id=?, driver_user_id=?, instruction=?, status=?, updated_at=?
            WHERE id=?
            """,
            (assigned_bus, driver_id, instruction, new_status, now, dispatch_id),
        )
        conn.execute(
            "INSERT INTO communications (dispatch_id, sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?,?)",
            (dispatch_id, user["id"], user["role"], user["full_name"], "driver",
             f"Dispatch #{dispatch_id} updated ({new_status}): Bus {assigned_bus} — {instruction}", now),
        )
        if new_status == "COMPLETED" and existing["incident_id"]:
            conn.execute("UPDATE incidents SET status='RESOLVED', updated_at=? WHERE id=?", (now, existing["incident_id"]))
        conn.commit()
    return {"id": dispatch_id, "assigned_bus_id": assigned_bus, "driver_user_id": driver_id, "status": new_status, "updated_at": now}


@router.get("/communications")
def list_communications(user: dict = Depends(require_roles("admin", "operator", "dispatcher", "driver"))):
    with get_connection() as conn:
        if user["role"] == "driver":
            rows = conn.execute(
                "SELECT * FROM communications WHERE recipient_role='driver' OR sender_user_id=? ORDER BY id DESC LIMIT 50",
                (user["id"],),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM communications ORDER BY id DESC LIMIT 100").fetchall()
    return {"messages": [dict(r) for r in rows]}


@router.post("/communications", status_code=201)
def send_communication(req: CommMessageRequest, user: dict = Depends(require_roles("admin", "operator", "dispatcher", "driver"))):
    now = utc_now()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO communications (dispatch_id, sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?,?)",
            (req.dispatch_id, user["id"], user["role"], user["full_name"], req.recipient_role, req.message, now),
        )
        conn.commit()
        msg_id = cur.lastrowid
    return {"id": msg_id, "created_at": now}


# ── Driver Portal ────────────────────────────────────────────────────────────
@router.get("/driver/dashboard")
def driver_dashboard(user: dict = Depends(driver_only)):
    bus_id = user.get("assigned_bus_id") or "B101"
    with get_connection() as conn:
        bus = conn.execute("SELECT * FROM managed_buses WHERE bus_id = ?", (bus_id,)).fetchone()
        route = conn.execute("SELECT * FROM managed_routes WHERE route_id = ?", (bus["route_id"],)).fetchone() if bus else None
        instructions = conn.execute(
            """
            SELECT * FROM dispatch_instructions
            WHERE driver_user_id = ? OR assigned_bus_id = ?
            ORDER BY id DESC LIMIT 20
            """,
            (user["id"], bus_id),
        ).fetchall()
    return {
        "driver": {"id": user["id"], "full_name": user["full_name"], "assigned_bus_id": bus_id},
        "bus": dict(bus) if bus else None,
        "route": dict(route) if route else None,
        "instructions": [dict(i) for i in instructions],
    }


@router.post("/driver/instructions/{dispatch_id}/ack")
def acknowledge_instruction(dispatch_id: int, req: DriverAckRequest, user: dict = Depends(driver_only)):
    now = utc_now()
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM dispatch_instructions WHERE id = ?", (dispatch_id,)).fetchone()
        if not existing:
            raise HTTPException(404, "Instruction not found.")
        conn.execute(
            "UPDATE dispatch_instructions SET status='ACKNOWLEDGED', driver_note=?, acknowledged_at=?, updated_at=? WHERE id=?",
            (req.note or "Acknowledged by driver", now, now, dispatch_id),
        )
        conn.execute(
            "INSERT INTO communications (dispatch_id, sender_user_id, sender_role, sender_name, recipient_role, message, created_at) VALUES (?,?,?,?,?,?,?)",
            (dispatch_id, user["id"], "driver", user["full_name"], "dispatcher",
             f"Driver acknowledged dispatch #{dispatch_id}: {req.note or 'On it.'}", now),
        )
        conn.commit()
    return {"id": dispatch_id, "status": "ACKNOWLEDGED", "acknowledged_at": now}


@router.patch("/driver/trip-status")
def update_trip_status(req: DriverTripStatusRequest, user: dict = Depends(driver_only)):
    bus_id = user.get("assigned_bus_id") or "B101"
    now = utc_now()
    with get_connection() as conn:
        conn.execute("UPDATE managed_buses SET trip_status=?, updated_at=? WHERE bus_id=?", (req.trip_status, now, bus_id))
        conn.commit()
    return {"bus_id": bus_id, "trip_status": req.trip_status, "updated_at": now}


# ── Passenger-Safe Service Updates (NO ML telemetry, NO personal data) ───────
@router.get("/passenger/updates")
def passenger_updates():
    with get_connection() as conn:
        alerts = conn.execute(
            "SELECT id, route_id, stop_name, severity, headline, message, expected_delay_min, alternative_route, updated_at FROM passenger_alerts WHERE status='ACTIVE' ORDER BY id DESC LIMIT 20"
        ).fetchall()
        routes = conn.execute(
            "SELECT route_id, route_name, origin, destination, distance_km, scheduled_time_min, status FROM managed_routes ORDER BY route_id"
        ).fetchall()
    return {
        "alerts": [dict(a) for a in alerts],
        "routes": [dict(r) for r in routes],
    }
