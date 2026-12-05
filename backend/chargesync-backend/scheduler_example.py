
import json
import sys
from pathlib import Path
from datetime import datetime, timedelta

from app.engine.models import EVSnapshot, TickInput
from app.engine.strategies import ProposedTrustFairnessScheduler


def load_scenario(file_path):
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"Input file not found: {path}")

    with path.open("r", encoding="utf-8-sig") as file:
        data = json.load(file)

    return data


def run_scenario(file_path):
    data = load_scenario(file_path)

    scenario_name = data.get("scenario_name", Path(file_path).stem)
    site = data["site"]
    now = datetime.now().astimezone()

    print("\n" + "=" * 75)
    print(f"CHARGESYNC - {scenario_name}")
    print("=" * 75)
    print(f"Input file: {file_path}")
    print(f"Simulation time: {now.strftime('%Y-%m-%d %H:%M:%S %Z')}")

    evs = []

    for item in data["evs"]:
        battery = float(item["battery_capacity_kwh"])
        current_soc = float(item["current_soc"])
        target_soc = float(item["target_soc"])

        if battery <= 0:
            raise ValueError(f"{item['ev_id']}: Battery capacity must be positive.")
        if not 0 <= current_soc <= 100 or not 0 <= target_soc <= 100:
            raise ValueError(f"{item['ev_id']}: SOC must be between 0 and 100.")
        if target_soc < current_soc:
            raise ValueError(f"{item['ev_id']}: Target SOC cannot be below current SOC.")

        required_energy = battery * (target_soc - current_soc) / 100
        waiting_hours = float(item.get("waiting_hours", 0))
        departure_hours = float(item["departure_after_hours"])

        if waiting_hours < 0 or departure_hours <= 0:
            raise ValueError(f"{item['ev_id']}: Invalid waiting or departure time.")

        evs.append(
            EVSnapshot(
                ev_id=item["ev_id"],
                user_id=item["user_id"],
                charger_id=item["charger_id"],
                battery_capacity_kwh=battery,
                current_soc=current_soc,
                target_soc=target_soc,
                required_energy_kwh=required_energy,
                max_power_kw=float(item["max_power_kw"]),
                arrival_at=now - timedelta(hours=waiting_hours),
                deadline_at=now + timedelta(hours=departure_hours),
                trust_score=float(item.get("trust_score", 0.5)),
                waiting_hours=waiting_hours,
                waiting_intervals=int(
                    waiting_hours * 60 / int(site["interval_minutes"])
                ),
            )
        )

    tick = TickInput(
        now=now,
        dt_minutes=int(site["interval_minutes"]),
        site_feeder_limit_kw=float(site["feeder_limit_kw"]),
        building_load_kw=float(site["building_load_kw"]),
        safety_margin_kw=float(site.get("safety_reserve_kw", 0)),
        charging_efficiency=float(site.get("charging_efficiency", 1.0)),
        evs=tuple(evs),
    )

    output = ProposedTrustFairnessScheduler().schedule(tick)

    print("\n--- SITE CALCULATIONS ---")
    print(f"Feeder limit:             {output.site_feeder_limit_kw:.2f} kW")
    print(f"Building load:            {output.building_load_kw:.2f} kW")
    print(f"Effective feeder limit:   {output.effective_feeder_limit_kw:.2f} kW")
    print(f"Available EV power:       {output.available_ev_power_kw:.2f} kW")
    print(f"Number of EVs:            {len(evs)}")

    results = sorted(
        output.ev_results,
        key=lambda r: (
            getattr(r, "tier", 0),
            -r.priority_score,
            -r.trust_score,
            -r.urgency,
            r.ev_id,
        ),
    )

    print("\n--- SCHEDULING RESULTS ---")
    print(
        f"{'EV':<10} {'Energy':>9} {'Urgency':>9} "
        f"{'Trust':>7} {'Fairness':>9} {'Priority':>10} {'Allocated':>11}"
    )
    print("-" * 78)

    for result in results:
        original = next(e for e in evs if e.ev_id == result.ev_id)

        print(
            f"{result.ev_id:<10} "
            f"{original.required_energy_kwh:>8.2f} "
            f"{result.urgency:>9.2f} "
            f"{result.trust_score:>7.2f} "
            f"{result.fairness_bonus:>9.2f} "
            f"{result.priority_score:>10.2f} "
            f"{result.allocated_power_kw:>8.2f} kW"
        )
        print(f"  Reason: {result.reason or 'Scheduled'}")

    print("\n--- FEEDER SAFETY ---")
    print(f"Total EV load:       {output.total_ev_load_kw:.2f} kW")
    print(f"Total site load:     {output.total_site_load_kw:.2f} kW")
    print(f"Overload:            {output.overload_kw:.2f} kW")
    print(f"Feeder breach:       {'YES' if output.feeder_breach else 'NO'}")

    print("\n--- ENERGY DELIVERY AND SOC ---")
    for result in results:
        print(
            f"{result.ev_id}: "
            f"Delivered={result.delivered_energy_kwh:.3f} kWh | "
            f"Remaining={result.remaining_energy_kwh:.3f} kWh | "
            f"New SOC={result.new_soc:.2f}%"
        )

    print("\n" + "=" * 75)
    print("SCENARIO COMPLETED")
    print("=" * 75)


if __name__ == "__main__":
    try:
        selected_file = sys.argv[1] if len(sys.argv) > 1 else "scenario_1.json"
        run_scenario(selected_file)
    except (ValueError, KeyError, TypeError, FileNotFoundError, json.JSONDecodeError) as error:
        print(f"\nERROR: {error}")
        sys.exit(1)
