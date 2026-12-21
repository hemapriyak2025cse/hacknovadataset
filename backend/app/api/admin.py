"""Admin-only management API endpoints."""
import os
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth.security import require_roles
from app.db.database import get_connection, hash_password, utc_now

router = APIRouter(prefix="/admin", tags=["Admin"])
admin_only = require_roles("admin")


class CreateUserRequest(BaseModel):
    email: str
    full_name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(pattern="^(admin|operator|dispatcher|driver|passenger)$")
    assigned_bus_id: Optional[str] = None


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = Field(default=None, pattern="^(admin|operator|dispatcher|driver|passenger)$")
    is_active: Optional[bool] = None
    assigned_bus_id: Optional[str] = None


class RouteRequest(BaseModel):
    route_id: str
    route_name: str
    origin: str
    destination: str
    distance_km: float = Field(gt=0)
    scheduled_time_min: int = Field(gt=0)
    status: str = "ACTIVE"


class BusRequest(BaseModel):
    bus_id: str
    route_id: str
    capacity: int = Field(default=50, gt=0)
    availability: str = "IN_SERVICE"
    status: str = "ACTIVE"
    driver_user_id: Optional[int] = None


class SettingUpdateRequest(BaseModel):
    value: str


@router.get("/users")
def list_users(user: dict = Depends(admin_only)):
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, email, full_name, role, is_active, assigned_bus_id, created_at FROM users ORDER BY id"
        ).fetchall()
    return {"users": [{**dict(r), "is_active": bool(r["is_active"])} for r in rows]}


@router.post("/users", status_code=201)
def create_user(req: CreateUserRequest, user: dict = Depends(admin_only)):
    email = req.email.strip().lower()
    with get_connection() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(409, "A user with this email already exists.")
        cur = conn.execute(
            "INSERT INTO users (email, full_name, password_hash, role, is_active, assigned_bus_id, created_at) VALUES (?,?,?,?,1,?,?)",
            (email, req.full_name.strip(), hash_password(req.password), req.role, req.assigned_bus_id, utc_now()),
        )
        conn.commit()
        new_id = cur.lastrowid
    return {"id": new_id, "email": email, "full_name": req.full_name, "role": req.role, "is_active": True, "assigned_bus_id": req.assigned_bus_id}


@router.patch("/users/{user_id}")
def update_user(user_id: int, req: UpdateUserRequest, user: dict = Depends(admin_only)):
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(404, "User not found.")
        full_name = req.full_name if req.full_name is not None else existing["full_name"]
        role = req.role if req.role is not None else existing["role"]
        is_active = int(req.is_active) if req.is_active is not None else existing["is_active"]
        assigned_bus = req.assigned_bus_id if req.assigned_bus_id is not None else existing["assigned_bus_id"]
        conn.execute(
            "UPDATE users SET full_name=?, role=?, is_active=?, assigned_bus_id=? WHERE id=?",
            (full_name, role, is_active, assigned_bus, user_id),
        )
        conn.commit()
    return {"id": user_id, "full_name": full_name, "role": role, "is_active": bool(is_active), "assigned_bus_id": assigned_bus}


@router.get("/routes")
def list_managed_routes(user: dict = Depends(admin_only)):
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM managed_routes ORDER BY route_id").fetchall()
    return {"routes": [dict(r) for r in rows]}


@router.post("/routes", status_code=201)
def upsert_route(req: RouteRequest, user: dict = Depends(admin_only)):
    now = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO managed_routes (route_id, route_name, origin, destination, distance_km, scheduled_time_min, status, updated_at)
            VALUES (?,?,?,?,?,?,?,?)
            ON CONFLICT(route_id) DO UPDATE SET
                route_name=excluded.route_name, origin=excluded.origin, destination=excluded.destination,
                distance_km=excluded.distance_km, scheduled_time_min=excluded.scheduled_time_min,
                status=excluded.status, updated_at=excluded.updated_at
            """,
            (req.route_id, req.route_name, req.origin, req.destination, req.distance_km, req.scheduled_time_min, req.status, now),
        )
        conn.commit()
    return {"route_id": req.route_id, "status": req.status, "updated_at": now}


@router.get("/buses")
def list_managed_buses(user: dict = Depends(admin_only)):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT b.*, u.full_name AS driver_name
            FROM managed_buses b
            LEFT JOIN users u ON u.id = b.driver_user_id
            ORDER BY b.bus_id
            """
        ).fetchall()
    return {"buses": [dict(r) for r in rows]}


@router.post("/buses", status_code=201)
def upsert_bus(req: BusRequest, user: dict = Depends(admin_only)):
    now = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO managed_buses (bus_id, route_id, driver_user_id, capacity, status, availability, trip_status, updated_at)
            VALUES (?,?,?,?,?,?, 'ON_ROUTE', ?)
            ON CONFLICT(bus_id) DO UPDATE SET
                route_id=excluded.route_id, driver_user_id=excluded.driver_user_id,
                capacity=excluded.capacity, status=excluded.status,
                availability=excluded.availability, updated_at=excluded.updated_at
            """,
            (req.bus_id, req.route_id, req.driver_user_id, req.capacity, req.status, req.availability, now),
        )
        conn.commit()
    return {"bus_id": req.bus_id, "status": req.status, "updated_at": now}


@router.get("/settings")
def get_settings(user: dict = Depends(admin_only)):
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM system_settings ORDER BY key").fetchall()
    return {
        "settings": [dict(r) for r in rows],
        "api_config": {
            "google_routes_configured": bool(os.getenv("GOOGLE_MAPS_API_KEY")),
            "database": "SQLite (persistent)",
            "environment": os.getenv("ENVIRONMENT", "development"),
        },
    }


@router.patch("/settings/{key}")
def update_setting(key: str, req: SettingUpdateRequest, user: dict = Depends(admin_only)):
    now = utc_now()
    with get_connection() as conn:
        cur = conn.execute("UPDATE system_settings SET value=?, updated_at=? WHERE key=?", (req.value, now, key))
        if cur.rowcount == 0:
            raise HTTPException(404, f"Setting '{key}' not found.")
        conn.commit()
    return {"key": key, "value": req.value, "updated_at": now}


@router.get("/health")
def admin_health(user: dict = Depends(admin_only)):
    with get_connection() as conn:
        user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        incident_count = conn.execute("SELECT COUNT(*) FROM incidents").fetchone()[0]
        dispatch_count = conn.execute("SELECT COUNT(*) FROM dispatch_instructions").fetchone()[0]
        intervention_count = conn.execute("SELECT COUNT(*) FROM interventions").fetchone()[0]
    return {
        "status": "ok",
        "database": "connected",
        "google_routes_configured": bool(os.getenv("GOOGLE_MAPS_API_KEY")),
        "counts": {
            "users": user_count,
            "incidents": incident_count,
            "dispatches": dispatch_count,
            "interventions": intervention_count,
        },
    }
