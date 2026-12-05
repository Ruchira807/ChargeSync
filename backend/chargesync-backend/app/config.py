"""Centralized configuration and tunable policy constants for ChargeSync."""

from __future__ import annotations

import os
from dataclasses import dataclass


def _normalize_db_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://") :]
    return url


@dataclass(frozen=True)
class Settings:
    """Application and scheduling policy constants."""

    # Runtime / Persistence
    env: str = os.getenv("CHARGESYNC_ENV", "development")
    database_url: str = _normalize_db_url(
        os.getenv("CHARGESYNC_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or "sqlite:///./chargesync.db"
    )
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "CHARGESYNC_CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
        ).split(",")
        if origin.strip()
    )
    cors_origin_regex: str | None = os.getenv("CHARGESYNC_CORS_ORIGIN_REGEX") or None

    # Site Defaults
    site_name: str = os.getenv("CHARGESYNC_SITE_NAME", "Bhubaneswar IT Park Cluster A")
    feeder_limit_kw: float = float(os.getenv("CHARGESYNC_FEEDER_LIMIT_KW", "100.0"))
    safety_margin_kw: float = float(os.getenv("CHARGESYNC_SAFETY_MARGIN_KW", "0.0"))
    default_building_load_kw: float = float(
        os.getenv("CHARGESYNC_DEFAULT_BUILDING_LOAD_KW", "45.0")
    )
    tick_interval_minutes: int = int(os.getenv("CHARGESYNC_TICK_INTERVAL_MINUTES", "15"))
    default_strategy: str = os.getenv("CHARGESYNC_DEFAULT_STRATEGY", "proposed")

    # Energy & Charging Constants
    charging_efficiency: float = 1.0
    energy_epsilon_kwh: float = 1e-4
    power_epsilon_kw: float = 1e-4
    min_meaningful_power_kw: float = 0.5

    # Trust Score Constants (starts at 0.50; -0.10 per verified late departure > 15 min)
    trust_new_user_score: float = 0.50
    trust_late_penalty: float = 0.10
    trust_min_score: float = 0.00
    trust_max_score: float = 1.00
    departure_grace_minutes: int = 15

    # Urgency, Fairness & Deadline Enforcement Constants
    trust_weight_beta: float = 0.30
    fairness_weight_alpha: float = 1.00
    expired_priority_factor: float = 0.05
    expired_urgency_floor_hours: float = 0.25


settings = Settings()
