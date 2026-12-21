"""Authentication & RBAC security helpers (zero external deps)."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Callable

from fastapi import Depends, HTTPException, Request, status
from app.db.database import get_connection, utc_now

SECRET_KEY = os.getenv("SECRET_KEY", "rippleguard-dev-secret-change-in-production-9f8e7d6c")
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "86400"))  # 24h

ROLE_PERMISSIONS = {
    "admin": [
        "system:manage", "users:manage", "routes:manage", "buses:manage",
        "settings:manage", "health:view", "ml:view", "incidents:view",
        "incidents:create", "incidents:update", "interventions:decide",
        "dispatch:view", "dispatch:manage", "analytics:view", "passenger:view",
        "driver:operate",
    ],
    "operator": [
        "incidents:view", "incidents:create", "incidents:update",
        "interventions:decide", "dispatch:view", "analytics:view",
        "ml:view", "passenger:view",
    ],
    "dispatcher": [
        "incidents:view", "incidents:create", "incidents:update",
        "dispatch:view", "dispatch:manage", "passenger:view",
    ],
    "driver": [
        "driver:operate", "incidents:create", "passenger:view",
    ],
    "passenger": [
        "passenger:view",
    ],
}


def _b64encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + pad)


def create_session_token(user_id: int, role: str, email: str) -> tuple[str, int]:
    token_id = secrets.token_urlsafe(24)
    exp = int(time.time()) + TOKEN_TTL_SECONDS
    payload = {"jti": token_id, "sub": user_id, "role": role, "email": email, "exp": exp}
    payload_b64 = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
    token = f"{payload_b64}.{_b64encode(sig)}"

    with get_connection() as conn:
        conn.execute(
            "INSERT INTO sessions (token_id, user_id, expires_at, revoked, created_at) VALUES (?,?,?,0,?)",
            (token_id, user_id, exp, utc_now()),
        )
        conn.commit()
    return token, exp


def revoke_token(token: str) -> None:
    try:
        payload_b64 = token.split(".", 1)[0]
        payload = json.loads(_b64decode(payload_b64).decode("utf-8"))
        jti = payload.get("jti")
        if jti:
            with get_connection() as conn:
                conn.execute("UPDATE sessions SET revoked = 1 WHERE token_id = ?", (jti,))
                conn.commit()
    except Exception:
        pass


def decode_and_verify_token(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 2:
            raise ValueError("Invalid format")
        payload_b64, sig_b64 = parts
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64encode(expected_sig), sig_b64):
            raise ValueError("Invalid signature")
        payload = json.loads(_b64decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token")

    if payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.")

    with get_connection() as conn:
        sess = conn.execute(
            "SELECT revoked, expires_at FROM sessions WHERE token_id = ?", (payload.get("jti"),)
        ).fetchone()
        if not sess or sess["revoked"] or sess["expires_at"] < int(time.time()):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked or expired.")

        user = conn.execute(
            "SELECT id, email, full_name, role, is_active, assigned_bus_id FROM users WHERE id = ?",
            (payload["sub"],),
        ).fetchone()
        if not user or not user["is_active"]:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account inactive or not found.")

    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user["full_name"],
        "role": user["role"],
        "is_active": bool(user["is_active"]),
        "assigned_bus_id": user["assigned_bus_id"],
        "permissions": ROLE_PERMISSIONS.get(user["role"], []),
    }


def _extract_token(request: Request) -> str:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required. Please log in.",
    )


def get_current_user(request: Request) -> dict:
    return decode_and_verify_token(_extract_token(request))


def require_roles(*allowed_roles: str) -> Callable:
    def dependency(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access forbidden. Required role: {', '.join(allowed_roles)}. Your role: {user['role']}.",
            )
        return user
    return dependency
