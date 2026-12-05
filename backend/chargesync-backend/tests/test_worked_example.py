"""Golden 4-EV textbook verification test and pure-engine isolation check."""

from __future__ import annotations

import ast
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.engine import EVSnapshot, TickInput, get_strategy


def _image_4_ev_tick_input() -> TickInput:
    """Exact 4-EV worked example from ChargeSync Algorithm Specification (Images 1-3)."""
    now = datetime(2026, 12, 3, 14, 0, tzinfo=timezone.utc)
    # 100 kW transformer, 75 kW building load => 25 kW available EV capacity
    return TickInput(
        now=now,
        dt_minutes=60,
        site_feeder_limit_kw=100.0,
        building_load_kw=75.0,
        evs=(
            # EV1: 60 kWh, 30%->80% (30 kWh), 5h left, 7 kW charger, trust 0.90, wait 1h
            EVSnapshot(
                ev_id="EV1",
                user_id="DRV-1",
                charger_id="CH-01",
                battery_capacity_kwh=60.0,
                current_soc=30.0,
                target_soc=80.0,
                required_energy_kwh=30.0,
                max_power_kw=7.0,
                arrival_at=now - timedelta(hours=1),
                deadline_at=now + timedelta(hours=5),
                trust_score=0.90,
                waiting_intervals=1,
                waiting_hours=1.0,
                deadline_expired=False,
            ),
            # EV2: 60 kWh, 20%->80% (36 kWh), 3h left, 11 kW charger, trust 0.40, wait 0h
            EVSnapshot(
                ev_id="EV2",
                user_id="DRV-2",
                charger_id="CH-02",
                battery_capacity_kwh=60.0,
                current_soc=20.0,
                target_soc=80.0,
                required_energy_kwh=36.0,
                max_power_kw=11.0,
                arrival_at=now,
                deadline_at=now + timedelta(hours=3),
                trust_score=0.40,
                waiting_intervals=0,
                waiting_hours=0.0,
                deadline_expired=False,
            ),
            # EV3: 40 kWh, 50%->80% (12 kWh), 4h left, 7 kW charger, trust 1.00, wait 2h
            EVSnapshot(
                ev_id="EV3",
                user_id="DRV-3",
                charger_id="CH-03",
                battery_capacity_kwh=40.0,
                current_soc=50.0,
                target_soc=80.0,
                required_energy_kwh=12.0,
                max_power_kw=7.0,
                arrival_at=now - timedelta(hours=2),
                deadline_at=now + timedelta(hours=4),
                trust_score=1.00,
                waiting_intervals=2,
                waiting_hours=2.0,
                deadline_expired=False,
            ),
            # EV4: 50 kWh, 40%->80% (20 kWh), 5h left, 7 kW charger, trust 0.20, wait 1h
            EVSnapshot(
                ev_id="EV4",
                user_id="DRV-4",
                charger_id="CH-04",
                battery_capacity_kwh=50.0,
                current_soc=40.0,
                target_soc=80.0,
                required_energy_kwh=20.0,
                max_power_kw=7.0,
                arrival_at=now - timedelta(hours=1),
                deadline_at=now + timedelta(hours=5),
                trust_score=0.20,
                waiting_intervals=1,
                waiting_hours=1.0,
                deadline_expired=False,
            ),
        ),
    )


def test_engine_has_zero_fastapi_or_sqlalchemy_imports() -> None:
    engine_dir = Path(__file__).resolve().parent.parent / "app" / "engine"
    forbidden = {"fastapi", "sqlalchemy"}
    for py_file in engine_dir.glob("*.py"):
        tree = ast.parse(py_file.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root = alias.name.split(".")[0]
                    assert root not in forbidden, f"{py_file.name} imports {root}"
            elif isinstance(node, ast.ImportFrom) and node.module:
                root = node.module.split(".")[0]
                assert root not in forbidden, f"{py_file.name} imports {root}"


def test_image_4_ev_worked_example_proposed() -> None:
    tick_input = _image_4_ev_tick_input()
    out = get_strategy("proposed").schedule(tick_input)

    assert out.available_ev_power_kw == pytest.approx(25.0)
    assert out.total_ev_load_kw == pytest.approx(25.0)
    assert out.total_site_load_kw == pytest.approx(100.0)
    assert out.feeder_breach is False
    assert out.overload_kw == pytest.approx(0.0)

    by_id = {r.ev_id: r for r in out.ev_results}

    # Urgency in kW = E_i / T_i and feasibility flag (EV2: 12 kW > 11 kW => infeasible)
    assert by_id["EV1"].urgency == pytest.approx(6.0)
    assert by_id["EV1"].is_feasible is True
    assert by_id["EV2"].urgency == pytest.approx(12.0)
    assert by_id["EV2"].is_feasible is False
    assert by_id["EV3"].urgency == pytest.approx(3.0)
    assert by_id["EV3"].is_feasible is True
    assert by_id["EV4"].urgency == pytest.approx(4.0)
    assert by_id["EV4"].is_feasible is True

    # Exact priority = U * (0.7 + 0.3 * trust) + 1.0 * waiting_hours
    assert by_id["EV2"].priority_score == pytest.approx(9.84)   # 12 * (0.7 + 0.12) + 0
    assert by_id["EV1"].priority_score == pytest.approx(6.82)   # 6 * (0.7 + 0.27) + 1
    assert by_id["EV3"].priority_score == pytest.approx(5.00)   # 3 * (0.7 + 0.30) + 2
    assert by_id["EV4"].priority_score == pytest.approx(4.04)   # 4 * (0.7 + 0.06) + 1

    # Priority order: EV2 -> EV1 -> EV3 -> EV4; allocations: 11, 7, 7, 0 kW
    assert by_id["EV2"].allocated_power_kw == pytest.approx(11.0)
    assert by_id["EV1"].allocated_power_kw == pytest.approx(7.0)
    assert by_id["EV3"].allocated_power_kw == pytest.approx(7.0)
    assert by_id["EV4"].allocated_power_kw == pytest.approx(0.0)

    # Waiting state updates: charged EVs reset to 0, EV4 increases from 1h to 2h
    assert by_id["EV2"].new_waiting_hours == pytest.approx(0.0)
    assert by_id["EV1"].new_waiting_hours == pytest.approx(0.0)
    assert by_id["EV3"].new_waiting_hours == pytest.approx(0.0)
    assert by_id["EV4"].new_waiting_hours == pytest.approx(2.0)


def test_image_4_ev_baselines_contrast() -> None:
    tick_input = _image_4_ev_tick_input()

    # Basic urgency sorts strictly by U_i (kW): EV2 (12) -> EV1 (6) -> EV4 (4) -> EV3 (3)
    # So EV4 gets 7 kW and EV3 gets 0 kW (unlike proposed where EV3 beats EV4!)
    basic_out = get_strategy("basic_urgency").schedule(tick_input)
    basic_by_id = {r.ev_id: r for r in basic_out.ev_results}
    assert basic_out.feeder_breach is False
    assert basic_by_id["EV2"].allocated_power_kw == pytest.approx(11.0)
    assert basic_by_id["EV1"].allocated_power_kw == pytest.approx(7.0)
    assert basic_by_id["EV4"].allocated_power_kw == pytest.approx(7.0)
    assert basic_by_id["EV3"].allocated_power_kw == pytest.approx(0.0)

    # EDF picks earliest deadlines: EV2 (3h) -> EV3 (4h) -> EV1/EV4 tie-break (30 kWh > 20 kWh)
    edf_out = get_strategy("edf").schedule(tick_input)
    edf_by_id = {r.ev_id: r for r in edf_out.ev_results}
    assert edf_out.feeder_breach is False
    assert edf_by_id["EV2"].allocated_power_kw == pytest.approx(11.0)
    assert edf_by_id["EV3"].allocated_power_kw == pytest.approx(7.0)
    assert edf_by_id["EV1"].allocated_power_kw == pytest.approx(7.0)

    # Uncoordinated pulls 32 kW EV + 75 kW building = 107 kW => 7 kW overload!
    unc_out = get_strategy("uncoordinated").schedule(tick_input)
    assert unc_out.total_ev_load_kw == pytest.approx(32.0)
    assert unc_out.total_site_load_kw == pytest.approx(107.0)
    assert unc_out.feeder_breach is True
    assert unc_out.overload_kw == pytest.approx(7.0)


def test_tier1_expired_fallback_and_15min_tick() -> None:
    now = datetime(2026, 12, 3, 18, 0, tzinfo=timezone.utc)
    # 20 kW available EV budget; EV-A (Tier 0, 10 kW), EV-EXP (Tier 1 expired, 10 kW)
    tick_input = TickInput(
        now=now,
        dt_minutes=15,
        site_feeder_limit_kw=40.0,
        building_load_kw=20.0,
        evs=(
            EVSnapshot(
                ev_id="EV-EXP",
                user_id="DRV-EXP",
                charger_id="CH-01",
                battery_capacity_kwh=50.0,
                current_soc=60.0,
                target_soc=80.0,
                required_energy_kwh=10.0,
                max_power_kw=10.0,
                arrival_at=now - timedelta(hours=3),
                deadline_at=now,
                trust_score=0.90,
                waiting_intervals=0,
                waiting_hours=0.0,
                deadline_expired=True,
            ),
            EVSnapshot(
                ev_id="EV-A",
                user_id="DRV-A",
                charger_id="CH-02",
                battery_capacity_kwh=50.0,
                current_soc=50.0,
                target_soc=80.0,
                required_energy_kwh=15.0,
                max_power_kw=10.0,
                arrival_at=now - timedelta(hours=1),
                deadline_at=now + timedelta(hours=2),
                trust_score=0.50,
                waiting_intervals=0,
                waiting_hours=0.0,
                deadline_expired=False,
            ),
        ),
    )

    out = get_strategy("proposed").schedule(tick_input)
    by_id = {r.ev_id: r for r in out.ev_results}

    # Tier 0 EV-A gets priority first, Tier 1 EV-EXP gets leftover 10 kW fallback
    assert by_id["EV-A"].tier == 0
    assert by_id["EV-EXP"].tier == 1
    assert by_id["EV-A"].allocated_power_kw == pytest.approx(10.0)
    assert by_id["EV-A"].delivered_energy_kwh == pytest.approx(2.5)
    assert by_id["EV-A"].new_soc == pytest.approx(55.0)
    assert by_id["EV-EXP"].allocated_power_kw == pytest.approx(10.0)
