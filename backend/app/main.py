"""FastAPI application entry point."""
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from app.db.database import init_db
from app.api import buses, routes, traffic, risk, recommendations, ml_risk, auth, admin, operations, analytics

init_db()

app = FastAPI(
    title="RippleGuard — Predictive Public Transport Management API",
    description="AI-Powered Predictive Public Transport Management & Ripple Impact Analysis System",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(operations.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(buses.router, prefix="/api")
app.include_router(routes.router, prefix="/api")
app.include_router(traffic.router, prefix="/api")
app.include_router(risk.router, prefix="/api")
app.include_router(recommendations.router, prefix="/api")
app.include_router(ml_risk.router, prefix="/api")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "RippleGuard API",
        "version": "2.0.0",
        "database": "sqlite",
        "google_routes_configured": bool(os.getenv("GOOGLE_MAPS_API_KEY")),
    }
