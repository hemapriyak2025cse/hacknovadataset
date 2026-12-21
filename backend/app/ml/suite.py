"""ML Suite: XGBoost Delay Regressor, Crowding Regressor, Disruption Classifier & Isolation Forest."""
from functools import lru_cache
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier, XGBRegressor

from app.utils.data_loader import tickets_df, weather_df

MODELS_DIR = Path(__file__).resolve().parents[2] / "models"
SUITE_PATH = MODELS_DIR / "rippleguard_suite.joblib"

_DEMO_SPEEDS = {
    "B101": 12.0, "B102": 28.0, "B103": 5.0,
    "B201": 22.0, "B202": 18.0, "B203": 31.0,
    "B301": 8.0,  "B302": 25.0, "B303": 19.0,
    "B401": 14.0, "B402": 27.0, "B403": 6.0,
    "B501": 20.0, "B502": 11.0, "B503": 33.0,
}

_ROUTE_MAP = {"R01": 1, "R02": 2, "R03": 3, "R04": 4, "R05": 5}
FEATURES = ["route_num", "hour", "day_of_week", "speed_kmph", "ticket_count", "avg_trip_len", "temperature_c", "precipitation_mm", "wind_speed_kmh"]


def _build_training_frame() -> pd.DataFrame:
    df = tickets_df.copy()
    if "boarding_time" in df.columns:
        df["hour"] = pd.to_datetime(df["boarding_time"], errors="coerce").dt.hour.fillna(9).astype(int)
    else:
        df["hour"] = 9
    df["day_of_week"] = pd.to_datetime(df["boarding_date"], errors="coerce").dt.dayofweek.fillna(2).astype(int)
    df["trip_len"] = (df["dest_seq"].fillna(5) - df["source_seq"].fillna(1)).clip(lower=1)

    agg = df.groupby(["bus_id", "route_id", "boarding_date", "hour", "day_of_week"], as_index=False).agg(
        total_passengers=("passenger_count", "sum"),
        ticket_count=("passenger_count", "count"),
        avg_trip_len=("trip_len", "mean"),
    )

    w_hourly = weather_df.groupby("hour", as_index=False).agg(
        temperature_c=("temperature_c", "mean"),
        precipitation_mm=("precipitation_mm", "mean"),
        wind_speed_kmh=("wind_speed_kmh", "mean"),
    )
    agg = agg.merge(w_hourly, on="hour", how="left")
    agg["temperature_c"] = agg["temperature_c"].fillna(28.0)
    agg["precipitation_mm"] = agg["precipitation_mm"].fillna(0.0)
    agg["wind_speed_kmh"] = agg["wind_speed_kmh"].fillna(10.0)

    agg["speed_kmph"] = agg["bus_id"].map(_DEMO_SPEEDS).fillna(20.0)
    agg["route_num"] = agg["route_id"].map(_ROUTE_MAP).fillna(0).astype(int)

    # Derived operational targets from speed, demand & weather (clearly documented as derived proxy targets)
    agg["delay_min"] = (
        np.clip(28.0 - agg["speed_kmph"], 0, 25) * 0.65
        + agg["total_passengers"] * 0.12
        + agg["precipitation_mm"] * 0.8
    ).round(2)
    agg["crowding_pct"] = np.clip((agg["total_passengers"] / 50.0) * 100.0, 0, 140).round(1)
    agg["disruption_risk"] = ((agg["speed_kmph"] < 15) | (agg["delay_min"] >= 12) | (agg["crowding_pct"] >= 80)).astype(int)
    return agg


def train_and_save_suite() -> dict:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    data = _build_training_frame()
    X = data[FEATURES]

    y_delay = data["delay_min"]
    y_crowd = data["crowding_pct"]
    y_risk = data["disruption_risk"]

    X_train, X_test, yd_tr, yd_te, yc_tr, yc_te, yr_tr, yr_te = train_test_split(
        X, y_delay, y_crowd, y_risk, test_size=0.25, random_state=42
    )

    delay_model = XGBRegressor(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=42, verbosity=0)
    delay_model.fit(X_train, yd_tr)
    delay_pred = delay_model.predict(X_test)

    crowd_model = XGBRegressor(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=42, verbosity=0)
    crowd_model.fit(X_train, yc_tr)
    crowd_pred = crowd_model.predict(X_test)

    clf_model = XGBClassifier(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=42, eval_metric="logloss", verbosity=0)
    clf_model.fit(X_train, yr_tr)
    risk_pred = clf_model.predict(X_test)

    iso_model = IsolationForest(n_estimators=100, contamination=0.1, random_state=42)
    iso_model.fit(X_train)
    iso_preds = iso_model.predict(X_test)
    anomaly_rate = float(np.mean(iso_preds == -1))

    metrics = {
        "training_rows": int(len(data)),
        "test_rows": int(len(X_test)),
        "delay_regressor": {
            "model": "XGBRegressor",
            "target_note": "Derived operational delay proxy (no ground-truth GPS delay logs in CSV)",
            "mae": round(float(mean_absolute_error(yd_te, delay_pred)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(yd_te, delay_pred))), 3),
            "r2": round(float(r2_score(yd_te, delay_pred)), 3),
        },
        "crowding_regressor": {
            "model": "XGBRegressor",
            "target_note": "Passenger count / 50-seat capacity ratio from passenger_tickets.csv",
            "mae": round(float(mean_absolute_error(yc_te, crowd_pred)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(yc_te, crowd_pred))), 3),
            "r2": round(float(r2_score(yc_te, crowd_pred)), 3),
        },
        "disruption_classifier": {
            "model": "XGBClassifier",
            "target_note": "Binary disruption flag from speed/delay/crowding thresholds",
            "accuracy": round(float(accuracy_score(yr_te, risk_pred)), 3),
            "precision": round(float(precision_score(yr_te, risk_pred, zero_division=0)), 3),
            "recall": round(float(recall_score(yr_te, risk_pred, zero_division=0)), 3),
            "f1": round(float(f1_score(yr_te, risk_pred, zero_division=0)), 3),
        },
        "anomaly_detector": {
            "model": "IsolationForest",
            "flagged_rate_test": round(anomaly_rate, 3),
            "note": "Unsupervised — precision/recall/F1 require labelled anomaly ground truth.",
        },
    }

    bundle = {
        "delay_model": delay_model,
        "crowd_model": crowd_model,
        "clf_model": clf_model,
        "iso_model": iso_model,
        "metrics": metrics,
        "features": FEATURES,
    }
    joblib.dump(bundle, SUITE_PATH)
    return bundle


@lru_cache(maxsize=1)
def get_suite() -> dict:
    if SUITE_PATH.exists():
        return joblib.load(SUITE_PATH)
    return train_and_save_suite()


def predict_suite(
    route_id: str,
    speed_kmph: float,
    hour: int = 9,
    day_of_week: int = 2,
    ticket_count: int = 10,
    avg_trip_len: float = 3.0,
    temperature_c: float = 28.0,
    precipitation_mm: float = 0.0,
    wind_speed_kmh: float = 10.0,
) -> dict:
    bundle = get_suite()
    row = pd.DataFrame([{
        "route_num": _ROUTE_MAP.get(route_id, 0),
        "hour": hour,
        "day_of_week": day_of_week,
        "speed_kmph": speed_kmph,
        "ticket_count": ticket_count,
        "avg_trip_len": avg_trip_len,
        "temperature_c": temperature_c,
        "precipitation_mm": precipitation_mm,
        "wind_speed_kmh": wind_speed_kmh,
    }])

    pred_delay = max(0.0, float(bundle["delay_model"].predict(row)[0]))
    pred_crowd = max(0.0, float(bundle["crowd_model"].predict(row)[0]))
    risk_proba = float(bundle["clf_model"].predict_proba(row)[0][1])
    is_anomaly = bool(bundle["iso_model"].predict(row)[0] == -1)

    return {
        "predicted_delay_min": round(pred_delay, 1),
        "predicted_crowding_pct": round(pred_crowd, 1),
        "disruption_probability": round(risk_proba, 3),
        "disruption_risk_label": "HIGH" if risk_proba >= 0.7 else ("MEDIUM" if risk_proba >= 0.4 else "LOW"),
        "anomaly_detected": is_anomaly,
    }
