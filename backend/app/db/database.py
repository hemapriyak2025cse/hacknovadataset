"""SQLite persistence layer for RippleGuard."""
import hashlib
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(os.getenv("RIPPLEGUARD_DB_PATH", str(Path(__file__).resolve().parents[2] / "rippleguard.db")))


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def hash_password(password: str) -> str:
    """Hash password with stdlib scrypt and per-user random salt."""
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1)
    return f"scrypt${salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    import hmac
    try:
        algo, salt, hex_digest = stored_hash.split("$", 2)
        if algo != "scrypt":
            return False
        candidate = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1).hex()
        return hmac.compare_digest(candidate, hex_digest)
    except Exception:
        return False


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    """Create tables if missing and seed initial demo records idempotently."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin','operator','dispatcher','driver','passenger')),
                is_active INTEGER NOT NULL DEFAULT 1,
                assigned_bus_id TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS managed_routes (
                route_id TEXT PRIMARY KEY,
                route_name TEXT NOT NULL,
                origin TEXT NOT NULL,
                destination TEXT NOT NULL,
                distance_km REAL NOT NULL,
                scheduled_time_min INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS managed_buses (
                bus_id TEXT PRIMARY KEY,
                route_id TEXT NOT NULL,
                driver_user_id INTEGER,
                capacity INTEGER NOT NULL DEFAULT 50,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                availability TEXT NOT NULL DEFAULT 'IN_SERVICE',
                trip_status TEXT NOT NULL DEFAULT 'ON_ROUTE',
                updated_at TEXT NOT NULL,
                FOREIGN KEY(driver_user_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                bus_id TEXT NOT NULL,
                route_id TEXT NOT NULL,
                stop_name TEXT,
                severity TEXT NOT NULL,
                incident_type TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                expected_delay_min REAL NOT NULL DEFAULT 0,
                affected_passengers INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'OPEN',
                reported_by_user_id INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS interventions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                incident_id INTEGER,
                bus_id TEXT NOT NULL,
                route_id TEXT NOT NULL,
                option_label TEXT,
                recommended_bus_id TEXT,
                action_summary TEXT NOT NULL,
                reason TEXT,
                delay_before_min REAL DEFAULT 0,
                delay_after_min REAL DEFAULT 0,
                pax_before INTEGER DEFAULT 0,
                pax_after INTEGER DEFAULT 0,
                downstream_impact TEXT,
                decision TEXT NOT NULL CHECK(decision IN ('APPROVED','REJECTED','PENDING')),
                rejection_reason TEXT,
                decided_by_user_id INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(incident_id) REFERENCES incidents(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS dispatch_instructions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                intervention_id INTEGER,
                incident_id INTEGER,
                assigned_bus_id TEXT NOT NULL,
                target_bus_id TEXT,
                route_id TEXT NOT NULL,
                driver_user_id INTEGER,
                instruction TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ASSIGNED','ACKNOWLEDGED','IN_PROGRESS','COMPLETED','CANCELLED')),
                driver_note TEXT,
                acknowledged_at TEXT,
                created_by_user_id INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(intervention_id) REFERENCES interventions(id) ON DELETE SET NULL,
                FOREIGN KEY(incident_id) REFERENCES incidents(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS passenger_alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                route_id TEXT NOT NULL,
                stop_name TEXT,
                severity TEXT NOT NULL DEFAULT 'INFO',
                headline TEXT NOT NULL,
                message TEXT NOT NULL,
                expected_delay_min REAL DEFAULT 0,
                alternative_route TEXT,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS communications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dispatch_id INTEGER,
                sender_user_id INTEGER,
                sender_role TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                recipient_role TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS system_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                description TEXT,
                updated_at TEXT NOT NULL
            );
            """
        )
        _seed_defaults(conn)
        conn.commit()


def _seed_defaults(conn: sqlite3.Connection) -> None:
    now = utc_now()

    # Demo accounts (passwords hashed with scrypt; documented safely in RBAC_MATRIX.md)
    demo_users = [
        ("admin@rippleguard.local", "Ananya Rao", "Admin@123", "admin", None),
        ("operator@rippleguard.local", "Karthik Subramanian", "Operator@123", "operator", None),
        ("dispatcher@rippleguard.local", "Meena Krishnan", "Dispatch@123", "dispatcher", None),
        ("driver@rippleguard.local", "Suresh Kumar", "Driver@123", "driver", "B101"),
        ("passenger@rippleguard.local", "Priya Nair", "Passenger@123", "passenger", None),
    ]
    for email, name, pw, role, bus_id in demo_users:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if not existing:
            conn.execute(
                "INSERT INTO users (email, full_name, password_hash, role, is_active, assigned_bus_id, created_at) VALUES (?,?,?,?,1,?,?)",
                (email, name, hash_password(pw), role, bus_id, now),
            )

    driver_row = conn.execute("SELECT id FROM users WHERE email = 'driver@rippleguard.local'").fetchone()
    driver_id = driver_row["id"] if driver_row else None

    # Seed managed routes matching Datasets/route_stops.csv
    route_meta = [
        ("R01", "CMBT – Taramani Express", "CMBT", "Taramani", 18.4, 52),
        ("R02", "Ambattur – Marina Beach", "Ambattur", "Marina Beach", 22.1, 64),
        ("R03", "Central – OMR Corridor", "Central", "OMR", 24.5, 68),
        ("R04", "Tambaram – CMBT Connector", "Tambaram", "CMBT", 21.0, 60),
        ("R05", "Avadi – Velachery Cross-City", "Avadi", "Velachery", 25.8, 72),
    ]
    for rid, rname, orig, dest, dist, tmin in route_meta:
        conn.execute(
            "INSERT OR IGNORE INTO managed_routes (route_id, route_name, origin, destination, distance_km, scheduled_time_min, status, updated_at) VALUES (?,?,?,?,?,?, 'ACTIVE', ?)",
            (rid, rname, orig, dest, dist, tmin, now),
        )

    # Seed managed buses
    buses_meta = [
        ("B101", "R01", driver_id, "IN_SERVICE", "DELAYED"),
        ("B102", "R01", None, "IN_SERVICE", "ON_ROUTE"),
        ("B103", "R01", None, "IN_SERVICE", "STOPPED"),
        ("B201", "R02", None, "IN_SERVICE", "ON_ROUTE"),
        ("B202", "R02", None, "AVAILABLE", "STANDBY"),
        ("B203", "R02", None, "IN_SERVICE", "ON_ROUTE"),
        ("B301", "R03", None, "IN_SERVICE", "DELAYED"),
        ("B302", "R03", None, "AVAILABLE", "STANDBY"),
        ("B303", "R03", None, "IN_SERVICE", "ON_ROUTE"),
        ("B401", "R04", None, "IN_SERVICE", "DELAYED"),
        ("B402", "R04", None, "IN_SERVICE", "ON_ROUTE"),
        ("B403", "R04", None, "IN_SERVICE", "STOPPED"),
        ("B501", "R05", None, "IN_SERVICE", "ON_ROUTE"),
        ("B502", "R05", None, "IN_SERVICE", "DELAYED"),
        ("B503", "R05", None, "AVAILABLE", "STANDBY"),
        ("SYN_MTC_001", "R01", None, "IN_SERVICE", "ON_ROUTE"),
    ]
    for bid, rid, drv, avail, tstatus in buses_meta:
        conn.execute(
            "INSERT OR IGNORE INTO managed_buses (bus_id, route_id, driver_user_id, capacity, status, availability, trip_status, updated_at) VALUES (?,?,?,50,'ACTIVE',?,?,?)",
            (bid, rid, drv, avail, tstatus, now),
        )

    # Seed system settings
    settings = [
        ("notifications_email", "true", "Send email notifications for critical alerts"),
        ("notifications_passenger", "true", "Publish approved interventions to passenger dashboard"),
        ("auto_refresh_seconds", "15", "Frontend polling interval for live data"),
        ("demo_service_date", "2026-09-10", "Default dataset service date (2026-09-01 to 2026-09-14)"),
        ("google_routes_enabled", "false", "Automatically enabled when GOOGLE_MAPS_API_KEY is configured"),
    ]
    for k, v, desc in settings:
        conn.execute(
            "INSERT OR IGNORE INTO system_settings (key, value, description, updated_at) VALUES (?,?,?,?)",
            (k, v, desc, now),
        )
