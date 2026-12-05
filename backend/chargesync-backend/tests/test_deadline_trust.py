"""Tests for deadline expiry, revised deadlines, and trust departure outcomes."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import service
from app.db import Base
from app.engine.policies import (
    classify_departure_outcome,
    compute_trust_score,
    is_deadline_expired,
)
from app.schemas import ScheduleTickRequest, SessionCreate


@pytest.fixture()
def db_session(tmp_path):
    db_file = tmp_path / "test_trust.db"
    engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}, future=True
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def test_trust_score_formula_properties() -> None:
    new_user_trust = compute_trust_score(0, 0, 0)
    assert new_user_trust == pytest.approx(0.50)

    # On-time (reliable) and unverified departures do NOT change trust
    reliable_trust = compute_trust_score(5, 0, 0)
    assert reliable_trust == pytest.approx(0.50)

    mild_unverified = compute_trust_score(0, 0, 3)
    assert mild_unverified == pytest.approx(0.50)

    # Verified late departures deduct 0.10 per late departure
    one_late = compute_trust_score(0, 1, 0)
    assert one_late == pytest.approx(0.40)

    three_late = compute_trust_score(0, 3, 0)
    assert three_late == pytest.approx(0.20)
    assert compute_trust_score(2, 3, 4) == pytest.approx(0.20)

    # Lower bound clamp check
    assert compute_trust_score(0, 100, 0) == pytest.approx(0.00)


def test_departure_classification() -> None:
    deadline = datetime(2026, 12, 3, 20, 0, tzinfo=timezone.utc)
    # Within 15-min grace window => reliable
    assert (
        classify_departure_outcome(
            deadline + timedelta(minutes=15), deadline, verified=True
        )
        == "reliable"
    )
    # More than 15 min past deadline => late
    assert (
        classify_departure_outcome(
            deadline + timedelta(minutes=16), deadline, verified=True
        )
        == "late"
    )
    # Unverified unplug => unverified regardless of time
    assert (
        classify_departure_outcome(
            deadline + timedelta(minutes=45), deadline, verified=False
        )
        == "unverified"
    )


def test_deadline_expiry_and_revision_lifecycle(db_session) -> None:
    arrival = datetime(2026, 12, 3, 18, 0, tzinfo=timezone.utc)
    deadline = datetime(2026, 12, 3, 19, 0, tzinfo=timezone.utc)

    assert is_deadline_expired(deadline, deadline, required_energy_kwh=5.0) is True
    assert is_deadline_expired(deadline, deadline, required_energy_kwh=0.0) is False

    sess = service.create_session(
        db_session,
        SessionCreate(
            user_code="DRV-EXP",
            charger_id="CH-01",
            battery_capacity_kwh=50.0,
            current_soc=20.0,
            target_soc=80.0,
            max_power_kw=7.4,
            arrival_at=arrival,
            deadline_at=deadline,
        ),
    )
    assert sess.deadline_expired is False

    # Run a tick at deadline => session still needs energy, so it becomes expired
    tick_res = service.run_schedule_tick(
        db_session,
        ScheduleTickRequest(strategy_name="proposed", now=deadline, dt_minutes=15),
    )
    assert tick_res.ev_results[0].deadline_expired is True

    updated = service.get_session(db_session, sess.id)
    assert updated.deadline_expired is True

    # Revising deadline past current time clears deadline_expired
    new_deadline = deadline + timedelta(hours=2)
    revised = service.revise_deadline(
        db_session, sess.id, new_deadline_at=new_deadline, now=deadline + timedelta(minutes=5)
    )
    assert revised.deadline_expired is False
    assert revised.deadline_revisions == 1
    assert revised.deadline_at == new_deadline


def test_reliable_late_and_unverified_departures_update_user_trust(db_session) -> None:
    arrival = datetime(2026, 12, 3, 18, 0, tzinfo=timezone.utc)
    deadline = datetime(2026, 12, 3, 20, 0, tzinfo=timezone.utc)

    # 1. On-time / within 15-min grace verified departure leaves trust at 0.50
    s1 = service.create_session(
        db_session,
        SessionCreate(
            user_code="DRV-TEST",
            charger_id="CH-01",
            battery_capacity_kwh=40.0,
            current_soc=40.0,
            target_soc=80.0,
            max_power_kw=7.4,
            arrival_at=arrival,
            deadline_at=deadline,
        ),
    )
    d1 = service.depart_session(
        db_session, s1.id, departed_at=deadline + timedelta(minutes=10), verified=True
    )
    assert d1.departure_outcome == "reliable"
    u = service.get_user_by_code(db_session, "DRV-TEST")
    assert u.reliable_departures == 1
    assert u.trust_score == pytest.approx(0.50)

    # 2. Verified departure > 15 min late deducts 0.10 (0.50 -> 0.40)
    s2 = service.create_session(
        db_session,
        SessionCreate(
            user_code="DRV-TEST",
            charger_id="CH-01",
            battery_capacity_kwh=40.0,
            current_soc=40.0,
            target_soc=80.0,
            max_power_kw=7.4,
            arrival_at=arrival + timedelta(days=1),
            deadline_at=deadline + timedelta(days=1),
        ),
    )
    d2 = service.depart_session(
        db_session,
        s2.id,
        departed_at=deadline + timedelta(days=1, minutes=45),
        verified=True,
    )
    assert d2.departure_outcome == "late"
    u = service.get_user_by_code(db_session, "DRV-TEST")
    assert u.late_departures == 1
    assert u.trust_score == pytest.approx(0.40)

    # 3. Unverified departure increments unverified counter and does NOT change trust
    prev_trust_2 = u.trust_score
    s3 = service.create_session(
        db_session,
        SessionCreate(
            user_code="DRV-TEST",
            charger_id="CH-01",
            battery_capacity_kwh=40.0,
            current_soc=40.0,
            target_soc=80.0,
            max_power_kw=7.4,
            arrival_at=arrival + timedelta(days=2),
            deadline_at=deadline + timedelta(days=2),
        ),
    )
    d3 = service.depart_session(
        db_session,
        s3.id,
        departed_at=deadline + timedelta(days=2, minutes=45),
        verified=False,
    )
    assert d3.departure_outcome == "unverified"
    u = service.get_user_by_code(db_session, "DRV-TEST")
    assert u.unverified_departures == 1
    assert u.trust_score == pytest.approx(prev_trust_2)
