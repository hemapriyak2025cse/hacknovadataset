"""Authentication API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.auth.security import (
    ROLE_PERMISSIONS,
    create_session_token,
    get_current_user,
    revoke_token,
)
from app.db.database import get_connection, hash_password, utc_now, verify_password

router = APIRouter(prefix="/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    full_name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=6, max_length=128)


@router.post("/login")
def login(req: LoginRequest):
    email = req.email.strip().lower()
    with get_connection() as conn:
        user = conn.execute(
            "SELECT id, email, full_name, password_hash, role, is_active, assigned_bus_id FROM users WHERE email = ?",
            (email,),
        ).fetchone()
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user["is_active"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has been deactivated. Contact an administrator.")

    token, exp = create_session_token(user["id"], user["role"], user["email"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "user": {
            "id": user["id"],
            "email": user["email"],
            "full_name": user["full_name"],
            "role": user["role"],
            "assigned_bus_id": user["assigned_bus_id"],
            "permissions": ROLE_PERMISSIONS.get(user["role"], []),
        },
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_passenger(req: RegisterRequest):
    email = req.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    with get_connection() as conn:
        exists = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        cur = conn.execute(
            "INSERT INTO users (email, full_name, password_hash, role, is_active, created_at) VALUES (?,?,?, 'passenger', 1, ?)",
            (email, req.full_name.strip(), hash_password(req.password), utc_now()),
        )
        conn.commit()
        user_id = cur.lastrowid

    token, exp = create_session_token(user_id, "passenger", email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "user": {
            "id": user_id,
            "email": email,
            "full_name": req.full_name.strip(),
            "role": "passenger",
            "assigned_bus_id": None,
            "permissions": ROLE_PERMISSIONS["passenger"],
        },
    }


@router.post("/logout")
def logout(request: Request):
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        revoke_token(auth_header[7:].strip())
    return {"message": "Signed out successfully."}


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return user


@router.get("/role-matrix")
def role_matrix(user: dict = Depends(get_current_user)):
    if user["role"] not in ("admin", "operator"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return {"roles": ROLE_PERMISSIONS}
